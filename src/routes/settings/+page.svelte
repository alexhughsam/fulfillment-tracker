<script lang="ts">
	import { onMount } from 'svelte';
	import type { Tracker } from '$lib/types';

	let trackers = $state<Tracker[]>([]);
	let name = $state('');
	let type = $state<'yesno' | 'scale' | 'number'>('yesno');
	let busy = $state(false);
	let renaming = $state<string | null>(null);
	let renameText = $state('');

	let active = $derived(trackers.filter((t) => !t.archivedAt));
	let archived = $derived(trackers.filter((t) => t.archivedAt));

	async function load() {
		const res = await fetch('/api/trackers?archived=1');
		if (res.ok) {
			trackers = (await res.json()).trackers;
			// keep the Today screen's offline copy fresh (active only)
			localStorage.setItem('ft:trackers', JSON.stringify(trackers.filter((t) => !t.archivedAt)));
		}
	}
	onMount(() => void load());

	async function add(e: SubmitEvent) {
		e.preventDefault();
		if (!name.trim()) return;
		busy = true;
		const res = await fetch('/api/trackers', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ name: name.trim(), type })
		});
		busy = false;
		if (res.ok) {
			name = '';
			await load();
		}
	}

	async function patch(id: string, body: Record<string, unknown>) {
		await fetch(`/api/trackers/${id}`, {
			method: 'PATCH',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
		await load();
	}

	async function move(id: string, dir: -1 | 1) {
		const ids = active.map((t) => t.id);
		const i = ids.indexOf(id);
		const j = i + dir;
		if (j < 0 || j >= ids.length) return;
		[ids[i], ids[j]] = [ids[j], ids[i]];
		// archived trackers keep their positions after the active ones
		await fetch('/api/trackers/reorder', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ ids: [...ids, ...archived.map((t) => t.id)] })
		});
		await load();
	}

	const typeLabels = { yesno: 'yes / no', scale: '1–5', number: 'number' };

	async function logout() {
		await fetch('/api/logout', { method: 'POST' });
		location.href = '/login';
	}
</script>

<svelte:head><title>Settings — Fulfillment</title></svelte:head>

<main>
	<h1>Settings</h1>

	<h2>Trackers</h2>
	<p class="hint">
		Fulfillment is permanent and always on the Today screen. These extra trackers are yours to
		manage — history is always kept.
	</p>

	{#each active as t, i (t.id)}
		<div class="row card" data-testid="settings-tracker-{t.name}">
			{#if renaming === t.id}
				<input
					bind:value={renameText}
					aria-label="New name"
					onkeydown={(e) => {
						if (e.key === 'Enter') {
							renaming = null;
							void patch(t.id, { name: renameText });
						}
					}}
				/>
				<button
					class="mini"
					onclick={() => {
						renaming = null;
						void patch(t.id, { name: renameText });
					}}>Save</button
				>
			{:else}
				<button
					class="namebtn"
					onclick={() => {
						renaming = t.id;
						renameText = t.name;
					}}
				>
					<span class="tname">{t.name}</span>
					<span class="ttype">{typeLabels[t.type]}</span>
				</button>
				<button class="mini" aria-label="Move {t.name} up" disabled={i === 0} onclick={() => move(t.id, -1)}>↑</button>
				<button
					class="mini"
					aria-label="Move {t.name} down"
					disabled={i === active.length - 1}
					onclick={() => move(t.id, 1)}>↓</button
				>
				<button
					class="mini arch"
					aria-label="Archive {t.name}"
					onclick={() => {
						if (confirm(`Archive “${t.name}”? Its history is kept and it can be restored.`))
							void patch(t.id, { archived: true });
					}}>✕</button
				>
			{/if}
		</div>
	{/each}

	<form class="add card" onsubmit={add}>
		<input placeholder="New tracker (e.g. gym)" bind:value={name} maxlength="60" aria-label="Tracker name" />
		<div class="addrow">
			<select bind:value={type} aria-label="Tracker type">
				<option value="yesno">yes / no</option>
				<option value="scale">scale 1–5</option>
				<option value="number">number</option>
			</select>
			<button class="btn" disabled={busy || !name.trim()}>Add</button>
		</div>
	</form>

	{#if archived.length}
		<h2>Archived</h2>
		{#each archived as t (t.id)}
			<div class="row card faded">
				<span class="tname" style="flex:1">{t.name}</span>
				<button class="mini" onclick={() => patch(t.id, { archived: false })}>Restore</button>
			</div>
		{/each}
	{/if}

	<h2>Your data</h2>
	<a class="card link" href="/export">
		<span>
			<strong>Export everything</strong><br />
			<small>Audio + notes + values over any date range, ready for any AI agent.</small>
		</span>
		<span aria-hidden="true">›</span>
	</a>

	<h2>Session</h2>
	<button class="btn ghost" style="width:100%" onclick={logout}>Log out</button>
</main>

<style>
	.hint {
		font-size: 0.85rem;
		color: var(--ink-3);
		margin-bottom: 10px;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 8px 10px;
		margin-bottom: 6px;
	}
	.namebtn {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 1px;
		text-align: left;
		padding: 4px 2px;
	}
	.tname {
		font-weight: 600;
	}
	.ttype {
		font-size: 0.7rem;
		color: var(--ink-3);
	}
	.mini {
		min-width: 40px;
		min-height: 40px;
		border-radius: 9px;
		background: var(--surface-2);
		font-weight: 700;
	}
	.mini:disabled {
		opacity: 0.3;
	}
	.arch {
		color: var(--danger);
	}
	.faded {
		opacity: 0.7;
	}
	.add {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-top: 10px;
	}
	.addrow {
		display: flex;
		gap: 8px;
	}
	.addrow select {
		flex: 1;
	}
	.link {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		text-decoration: none;
		color: inherit;
	}
	.link small {
		color: var(--ink-3);
	}
</style>
