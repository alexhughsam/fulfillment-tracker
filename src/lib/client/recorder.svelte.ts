// Voice recording with crash insurance: while recording, audio chunks are
// flushed to IndexedDB every 3 seconds. Kill the tab, kill the phone — the
// audio recorded so far is still on disk and gets recovered on next launch.
import { enqueueMemo } from './sync.svelte';
import { idbPut, idbDelete, idbGetAllWithKeys } from './idb';

interface RecChunk {
	recId: string;
	day: string;
	mime: string;
	seq: number;
	startedAt: string;
	blob: Blob;
}

export const recState = $state({
	recording: false,
	elapsed: 0,
	error: null as string | null
});

let mediaRecorder: MediaRecorder | null = null;
let stream: MediaStream | null = null;
let recId = '';
let recDay = '';
let recMime = '';
let recStartedAt = '';
let seq = 0;
let startedMs = 0;
let tick: ReturnType<typeof setInterval> | null = null;
let discarding = false;

function pickMime(): string {
	const candidates = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
	for (const c of candidates) {
		if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c)) return c;
	}
	return '';
}

function chunkKey(id: string, n: number): string {
	return `${id}:${String(n).padStart(6, '0')}`;
}

export async function startRecording(day: string): Promise<void> {
	if (recState.recording) return;
	recState.error = null;
	try {
		stream = await navigator.mediaDevices.getUserMedia({ audio: true });
	} catch {
		recState.error = 'Microphone access denied. Allow the mic in Settings → Safari.';
		throw new Error('mic denied');
	}

	recId = crypto.randomUUID();
	recDay = day;
	recMime = pickMime();
	recStartedAt = new Date().toISOString();
	seq = 0;
	startedMs = Date.now();
	discarding = false;

	mediaRecorder = new MediaRecorder(stream, recMime ? { mimeType: recMime } : undefined);
	recMime = mediaRecorder.mimeType || recMime || 'audio/mp4';

	mediaRecorder.ondataavailable = (e) => {
		if (e.data && e.data.size > 0) {
			const chunk: RecChunk = {
				recId,
				day: recDay,
				mime: recMime,
				seq,
				startedAt: recStartedAt,
				blob: e.data
			};
			void idbPut('recChunks', chunkKey(recId, seq), chunk);
			seq++;
		}
	};

	mediaRecorder.onstop = () => void finalize();

	mediaRecorder.start(3000); // flush a chunk to IndexedDB every 3s
	recState.recording = true;
	recState.elapsed = 0;
	tick = setInterval(() => {
		recState.elapsed = Math.floor((Date.now() - startedMs) / 1000);
	}, 250);
}

export function stopRecording(): void {
	if (!mediaRecorder || mediaRecorder.state === 'inactive') return;
	mediaRecorder.stop(); // triggers final dataavailable, then onstop -> finalize
}

export function discardRecording(): void {
	if (!mediaRecorder || mediaRecorder.state === 'inactive') return;
	discarding = true;
	mediaRecorder.stop();
}

async function finalize(): Promise<void> {
	const id = recId;
	const day = recDay;
	const mime = recMime;
	const startedAt = recStartedAt;
	const duration = (Date.now() - startedMs) / 1000;

	cleanupUi();

	// Give the final ondataavailable's IndexedDB write a beat to land.
	await new Promise((r) => setTimeout(r, 150));

	const all = await idbGetAllWithKeys<RecChunk>('recChunks');
	const mine = all
		.filter((e) => e.value.recId === id)
		.sort((a, b) => a.value.seq - b.value.seq);

	if (!discarding && mine.length) {
		const blob = new Blob(
			mine.map((e) => e.value.blob),
			{ type: mime }
		);
		await enqueueMemo(
			{
				id,
				day,
				mime,
				sizeBytes: blob.size,
				durationSeconds: Math.round(duration * 10) / 10,
				recordedAt: startedAt
			},
			blob
		);
	}
	for (const e of mine) await idbDelete('recChunks', e.key);
	const { notifyDayChanged } = await import('./sync.svelte');
	notifyDayChanged(day);
}

function cleanupUi(): void {
	recState.recording = false;
	if (tick) clearInterval(tick);
	tick = null;
	stream?.getTracks().forEach((t) => t.stop());
	stream = null;
	mediaRecorder = null;
}

/**
 * Recover recordings that were interrupted (app killed mid-recording).
 * Whatever chunks made it to IndexedDB become a memo — partial beats lost.
 */
export async function recoverOrphanedRecordings(): Promise<number> {
	if (recState.recording) return 0;
	const all = await idbGetAllWithKeys<RecChunk>('recChunks');
	const groups = new Map<string, Array<{ key: IDBValidKey; value: RecChunk }>>();
	for (const e of all) {
		if (e.value.recId === recId) continue; // belongs to an active recording
		const list = groups.get(e.value.recId) ?? [];
		list.push(e);
		groups.set(e.value.recId, list);
	}
	let recovered = 0;
	for (const [id, entries] of groups) {
		entries.sort((a, b) => a.value.seq - b.value.seq);
		const { day, mime, startedAt } = entries[0].value;
		const blob = new Blob(
			entries.map((e) => e.value.blob),
			{ type: mime }
		);
		if (blob.size > 0) {
			await enqueueMemo(
				{
					id,
					day,
					mime,
					sizeBytes: blob.size,
					durationSeconds: null,
					recordedAt: startedAt
				},
				blob
			);
			recovered++;
		}
		for (const e of entries) await idbDelete('recChunks', e.key);
	}
	return recovered;
}
