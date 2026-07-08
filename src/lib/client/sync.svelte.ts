// Local-first sync engine. Every capture lands in IndexedDB first (survives
// anything), then drains to the server with retry + backoff. The UI reads and
// writes the local cache; the server is eventually consistent behind it.
import { upload } from '@vercel/blob/client';
import type { DayData, MemoInfo, Op } from '$lib/types';
import {
	idbGet,
	idbPut,
	idbDelete,
	idbGetAllWithKeys
} from './idb';

export const syncState = $state({
	pending: 0,
	syncing: false,
	offline: false,
	error: null as string | null
});

interface QueuedMemo {
	meta: Omit<MemoInfo, 'url' | 'transcript' | 'transcriptStatus' | 'local'>;
	blob: Blob;
	/** set once the audio bytes are in storage, so a failed registration
	 *  retry never re-uploads (and never orphans a second blob object) */
	uploaded?: { url: string; storageKey: string };
}

// ---------- day cache ----------

export function emptyDay(day: string): DayData {
	return { day, fulfillment: null, note: '', values: {}, memos: [] };
}

export async function getCachedDay(day: string): Promise<DayData> {
	return (await idbGet<DayData>('daycache', day)) ?? emptyDay(day);
}

async function putCachedDay(data: DayData): Promise<void> {
	await idbPut('daycache', data.day, data);
}

function applyOp(data: DayData, op: Op): DayData {
	if (op.type === 'fulfillment') return { ...data, fulfillment: op.value };
	if (op.type === 'note') return { ...data, note: op.text };
	if (op.type === 'tracker_value')
		return { ...data, values: { ...data.values, [op.trackerId]: op.value } };
	return data;
}

// Ops are keyed by target, not by id — a burst of taps on the same control
// coalesces to one pending op, so the queue stays tiny.
function opKey(op: Op): string {
	if (op.type === 'tracker_value') return `tv:${op.day}:${op.trackerId}`;
	return `${op.type}:${op.day}`;
}

async function pendingOps(): Promise<Array<{ key: IDBValidKey; value: Op }>> {
	return idbGetAllWithKeys<Op>('ops');
}

async function refreshPendingCount(): Promise<void> {
	const [ops, memos] = await Promise.all([
		idbGetAllWithKeys<Op>('ops'),
		idbGetAllWithKeys<QueuedMemo>('memoQueue')
	]);
	syncState.pending = ops.length + memos.length;
}

// ---------- capture entry points ----------

export async function enqueueOp(op: Op, opts: { flush?: boolean } = {}): Promise<void> {
	// Durable intent FIRST — if the app dies mid-chain, the op still syncs.
	await idbPut('ops', opKey(op), op);
	const cached = await getCachedDay(op.day);
	await putCachedDay(applyOp(cached, op));
	await refreshPendingCount();
	if (opts.flush !== false) void flush();
}

export async function enqueueMemo(meta: QueuedMemo['meta'], blob: Blob): Promise<void> {
	await idbPut('memoQueue', meta.id, { meta, blob } satisfies QueuedMemo);
	const cached = await getCachedDay(meta.day);
	const memo: MemoInfo = {
		...meta,
		url: '',
		transcript: null,
		transcriptStatus: 'pending',
		local: true
	};
	await putCachedDay({ ...cached, memos: [...cached.memos.filter((m) => m.id !== meta.id), memo] });
	await refreshPendingCount();
	void flush();
}

export async function getLocalMemoBlob(id: string): Promise<Blob | undefined> {
	const q = await idbGet<QueuedMemo>('memoQueue', id);
	return q?.blob;
}

// ---------- flush ----------

let flushing = false;
let rerunRequested = false;
let backoffMs = 0;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

export async function flush(): Promise<void> {
	if (flushing) {
		// Something new arrived mid-flush — pick it up before going idle.
		rerunRequested = true;
		return;
	}
	flushing = true;
	syncState.syncing = true;
	try {
		do {
			rerunRequested = false;
			await flushOps();
			await flushMemos();
		} while (rerunRequested);
		syncState.offline = false;
		syncState.error = null;
		backoffMs = 0;
	} catch (err) {
		// Stay calm: everything is still in IndexedDB. Try again with backoff.
		syncState.offline = !navigator.onLine;
		syncState.error = err instanceof Error ? err.message : String(err);
		backoffMs = Math.min(backoffMs ? backoffMs * 2 : 2000, 60_000);
		if (flushTimer) clearTimeout(flushTimer);
		flushTimer = setTimeout(() => void flush(), backoffMs);
	} finally {
		flushing = false;
		syncState.syncing = false;
		await refreshPendingCount();
	}
}

async function flushOps(): Promise<void> {
	const entries = await pendingOps();
	if (!entries.length) return;
	const res = await fetch('/api/ops', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ ops: entries.map((e) => e.value) })
	});
	if (res.status === 401) {
		location.href = '/login';
		return;
	}
	if (!res.ok) throw new Error(`sync failed (${res.status})`);
	for (const e of entries) await idbDelete('ops', e.key);
}

function storageDriver(): 'blob' | 'local' {
	return localStorage.getItem('ft:storage') === 'blob' ? 'blob' : 'local';
}

async function flushMemos(): Promise<void> {
	const entries = await idbGetAllWithKeys<QueuedMemo>('memoQueue');
	for (const { key, value } of entries) {
		const { meta, blob } = value;
		let url: string;
		let storageKey: string;
		const ext = meta.mime.includes('webm') ? 'webm' : meta.mime.includes('ogg') ? 'ogg' : 'm4a';
		const path = `memos/${meta.day}/${meta.id}.${ext}`;

		if (value.uploaded) {
			// audio already in storage from a previous attempt — just register
			({ url, storageKey } = value.uploaded);
		} else if (storageDriver() === 'blob') {
			const result = await upload(path, blob, {
				access: 'public',
				handleUploadUrl: '/api/blob-upload',
				contentType: meta.mime || 'audio/mp4'
			});
			url = result.url;
			storageKey = result.pathname;
		} else {
			const res = await fetch(`/api/upload-local?key=${encodeURIComponent(path)}`, {
				method: 'POST',
				headers: { 'content-type': meta.mime || 'audio/mp4' },
				body: blob
			});
			if (!res.ok) throw new Error(`audio upload failed (${res.status})`);
			({ url, storageKey } = await res.json());
		}
		if (!value.uploaded) {
			await idbPut('memoQueue', key, { ...value, uploaded: { url, storageKey } });
		}

		const res = await fetch('/api/memos', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				id: meta.id,
				day: meta.day,
				url,
				storageKey,
				mime: meta.mime,
				sizeBytes: blob.size,
				durationSeconds: meta.durationSeconds,
				recordedAt: meta.recordedAt
			})
		});
		if (!res.ok && res.status !== 409) throw new Error(`memo save failed (${res.status})`);

		const saved: MemoInfo = res.ok ? (await res.json()).memo : null;
		await idbDelete('memoQueue', key);
		const cached = await getCachedDay(meta.day);
		await putCachedDay({
			...cached,
			memos: cached.memos.map((m) =>
				m.id === meta.id ? (saved ?? { ...m, url, local: false }) : m
			)
		});
		notifyDayChanged(meta.day);
	}
}

// ---------- server refresh ----------

const transcribeKicked = new Set<string>();

/** Fetch a day from the server, overlay anything still pending locally, cache it. */
export async function refreshDay(day: string): Promise<DayData> {
	const res = await fetch(`/api/day/${day}`);
	if (res.status === 401) {
		location.href = '/login';
		throw new Error('unauthorized');
	}
	if (!res.ok) throw new Error(`day fetch failed (${res.status})`);
	const server: DayData = await res.json();

	const ops = (await pendingOps()).map((e) => e.value).filter((o) => o.day === day);
	let merged = ops.reduce(applyOp, server);

	const queued = await idbGetAllWithKeys<QueuedMemo>('memoQueue');
	for (const { value } of queued) {
		if (value.meta.day !== day) continue;
		if (!merged.memos.some((m) => m.id === value.meta.id)) {
			merged = {
				...merged,
				memos: [
					...merged.memos,
					{ ...value.meta, url: '', transcript: null, transcriptStatus: 'pending', local: true }
				]
			};
		}
	}
	merged.memos.sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
	await putCachedDay(merged);

	// Nudge transcription for anything the server hasn't finished.
	for (const m of merged.memos) {
		if (!m.local && (m.transcriptStatus === 'pending' || m.transcriptStatus === 'failed')) {
			if (!transcribeKicked.has(m.id)) {
				transcribeKicked.add(m.id);
				void fetch(`/api/memos/${m.id}/transcribe`, { method: 'POST' });
			}
		}
	}
	return merged;
}

// ---------- change notification (recorder finishing → page refresh) ----------

type DayListener = (day: string) => void;
const listeners = new Set<DayListener>();
export function onDayChanged(fn: DayListener): () => void {
	listeners.add(fn);
	return () => listeners.delete(fn);
}
export function notifyDayChanged(day: string): void {
	for (const fn of listeners) fn(day);
}

// ---------- lifecycle ----------

let started = false;
export function startSyncLoop(): void {
	if (started || typeof window === 'undefined') return;
	started = true;
	void refreshPendingCount();
	void flush();
	window.addEventListener('online', () => void flush());
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'visible') void flush();
	});
	setInterval(() => void flush(), 20_000);
}
