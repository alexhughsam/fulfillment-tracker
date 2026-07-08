<script lang="ts">
	// The core capture surface, shared by Today and past-day views.
	// Reads the local cache instantly, refreshes from the server in the
	// background, and writes through the offline-first op queue.
	import { onMount } from 'svelte';
	import type { DayData, Tracker } from '$lib/types';
	import {
		getCachedDay,
		refreshDay,
		enqueueOp,
		emptyDay,
		onDayChanged,
		flush
	} from '$lib/client/sync.svelte';
	import FulfillmentPicker from './FulfillmentPicker.svelte';
	import TrackerRows from './TrackerRows.svelte';
	import RecordButton from './RecordButton.svelte';
	import MemoList from './MemoList.svelte';

	let { day }: { day: string } = $props();

	let data = $state<DayData>(emptyDay(day));
	let trackers = $state<Tracker[]>([]);
	let noteDraft = $state('');
	let loaded = $state(false);

	async function loadTrackers() {
		const cached = localStorage.getItem('ft:trackers');
		if (cached) trackers = JSON.parse(cached);
		try {
			const res = await fetch('/api/trackers');
			if (res.ok) {
				trackers = (await res.json()).trackers;
				localStorage.setItem('ft:trackers', JSON.stringify(trackers));
			}
		} catch {
			/* offline — cached list stands */
		}
	}

	async function load(d: string) {
		data = await getCachedDay(d);
		noteDraft = data.note;
		loaded = true;
		try {
			const fresh = await refreshDay(d);
			if (fresh.day === day) {
				data = fresh;
				// don't clobber what the user is typing right now
				if (document.activeElement?.id !== 'note') noteDraft = fresh.note;
			}
		} catch {
			/* offline — cache stands */
		}
	}

	onMount(() => {
		void loadTrackers();
		const off = onDayChanged((d) => {
			if (d === day) void getCachedDay(d).then((v) => (data = v));
		});
		// Backgrounding the app must never lose a note that's still inside the
		// debounce window — commit immediately when the page goes hidden.
		const commitOnHide = () => {
			if (document.visibilityState === 'hidden') commitNote();
		};
		document.addEventListener('visibilitychange', commitOnHide);
		window.addEventListener('pagehide', commitNote);
		return () => {
			off();
			document.removeEventListener('visibilitychange', commitOnHide);
			window.removeEventListener('pagehide', commitNote);
		};
	});
	// runs on mount and again if `day` ever changes in place
	$effect(() => {
		void load(day);
	});

	function now(): string {
		return new Date().toISOString();
	}

	function setFulfillment(v: number | null) {
		data = { ...data, fulfillment: v };
		void enqueueOp({ id: crypto.randomUUID(), type: 'fulfillment', day, value: v, updatedAt: now() });
	}

	function setTracker(trackerId: string, value: number | null) {
		data = { ...data, values: { ...data.values, [trackerId]: value } };
		void enqueueOp({
			id: crypto.randomUUID(),
			type: 'tracker_value',
			day,
			trackerId,
			value,
			updatedAt: now()
		});
	}

	// Note autosave: every keystroke lands durably in IndexedDB right away
	// (ops coalesce by target, so this stays one queue entry); only the
	// network flush is debounced. Blur or hiding the page flushes instantly.
	let noteTimer: ReturnType<typeof setTimeout> | null = null;
	function noteChanged() {
		data = { ...data, note: noteDraft };
		void enqueueOp(
			{ id: crypto.randomUUID(), type: 'note', day, text: noteDraft, updatedAt: now() },
			{ flush: false }
		);
		if (noteTimer) clearTimeout(noteTimer);
		noteTimer = setTimeout(commitNote, 500);
	}
	function commitNote() {
		if (noteTimer) clearTimeout(noteTimer);
		void flush();
	}

	async function deleteMemo(id: string) {
		const res = await fetch(`/api/memos/${id}`, { method: 'DELETE' });
		if (res.ok) data = { ...data, memos: data.memos.filter((m) => m.id !== id) };
	}
</script>

<h2>Fulfillment</h2>
<FulfillmentPicker value={data.fulfillment} onchange={setFulfillment} />

<h2>Voice memo</h2>
<RecordButton {day} />
{#if data.memos.length}
	<div style="margin-top: 8px">
		<MemoList memos={data.memos} ondelete={deleteMemo} />
	</div>
{/if}

{#if trackers.length}
	<h2>Trackers</h2>
	<TrackerRows {trackers} values={data.values} onchange={setTracker} />
{/if}

<h2>Journal</h2>
<textarea
	id="note"
	rows="5"
	placeholder="Write about your day…"
	bind:value={noteDraft}
	oninput={noteChanged}
	onblur={commitNote}
	disabled={!loaded}
	data-testid="note"
></textarea>
