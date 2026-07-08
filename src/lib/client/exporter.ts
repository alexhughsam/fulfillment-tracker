// Builds the agent-ready export ZIP entirely in the browser (no serverless
// size limits): README.md + data.json + one folder per day with day.md and
// the real audio files.
import { zipSync, strToU8 } from 'fflate';
import { fulfillmentLabel } from '$lib/types';

export interface ExportProgress {
	phase: 'data' | 'audio' | 'zip' | 'done';
	done: number;
	total: number;
	failures: string[];
}

interface Payload {
	range: { from: string; to: string };
	exportedAt: string;
	days: Array<{
		day: string;
		fulfillment: number | null;
		fulfillmentUpdatedAt: string | null;
		note: string;
		noteUpdatedAt: string | null;
	}>;
	trackers: Array<{
		id: string;
		name: string;
		type: string;
		archivedAt: string | null;
	}>;
	values: Array<{ day: string; trackerId: string; value: number | null }>;
	memos: Array<{
		id: string;
		day: string;
		url: string;
		mime: string;
		durationSeconds: number | null;
		transcript: string | null;
		transcriptStatus: string;
		recordedAt: string;
	}>;
}

function ext(mime: string): string {
	if (mime.includes('webm')) return 'webm';
	if (mime.includes('ogg')) return 'ogg';
	if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3';
	if (mime.includes('wav')) return 'wav';
	return 'm4a';
}

function hhmm(iso: string): string {
	const d = new Date(iso);
	return `${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
}

function dur(s: number | null): string {
	if (s == null) return '';
	return `, ${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

function weekday(day: string): string {
	return new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' });
}

function fVal(v: number): string {
	return `${v > 0 ? '+' : ''}${v} (${fulfillmentLabel(v)})`;
}

export async function buildExport(
	from: string,
	to: string,
	onProgress: (p: ExportProgress) => void
): Promise<Blob> {
	const failures: string[] = [];
	onProgress({ phase: 'data', done: 0, total: 1, failures });

	const res = await fetch(`/api/export?from=${from}&to=${to}`);
	if (!res.ok) throw new Error(`export data fetch failed (${res.status})`);
	const data: Payload = await res.json();

	// Fetch every audio file.
	const audio = new Map<string, Uint8Array>(); // memoId -> bytes
	let done = 0;
	for (const memo of data.memos) {
		onProgress({ phase: 'audio', done, total: data.memos.length, failures });
		try {
			const r = await fetch(memo.url);
			if (!r.ok) throw new Error(String(r.status));
			audio.set(memo.id, new Uint8Array(await r.arrayBuffer()));
		} catch {
			failures.push(`${memo.day} ${hhmm(memo.recordedAt)} audio`);
		}
		done++;
	}
	onProgress({ phase: 'zip', done, total: data.memos.length, failures });

	const trackerById = new Map(data.trackers.map((t) => [t.id, t]));
	const valuesByDay = new Map<string, Payload['values']>();
	for (const v of data.values) {
		const list = valuesByDay.get(v.day) ?? [];
		list.push(v);
		valuesByDay.set(v.day, list);
	}
	const memosByDay = new Map<string, Payload['memos']>();
	for (const m of data.memos) {
		const list = memosByDay.get(m.day) ?? [];
		list.push(m);
		memosByDay.set(m.day, list);
	}

	const files: Record<string, Uint8Array> = {};

	// Per-day folders.
	const dayset = new Set<string>([
		...data.days.map((d) => d.day),
		...valuesByDay.keys(),
		...memosByDay.keys()
	]);
	for (const day of [...dayset].sort()) {
		const info = data.days.find((d) => d.day === day);
		const memos = (memosByDay.get(day) ?? []).sort((a, b) =>
			a.recordedAt.localeCompare(b.recordedAt)
		);
		const values = valuesByDay.get(day) ?? [];
		const hasContent =
			info?.fulfillment != null || info?.note.trim() || memos.length || values.some((v) => v.value !== null);
		if (!hasContent) continue;

		// memo files, de-colliding same-minute names
		const names = new Map<string, string>(); // memoId -> filename
		const used = new Set<string>();
		for (const m of memos) {
			let base = `memo-${hhmm(m.recordedAt)}`;
			let n = 1;
			while (used.has(base)) base = `memo-${hhmm(m.recordedAt)}-${++n}`;
			used.add(base);
			const fname = `${base}.${ext(m.mime)}`;
			names.set(m.id, fname);
			const bytes = audio.get(m.id);
			if (bytes) files[`${day}/${fname}`] = bytes;
		}

		const lines: string[] = [`# ${day} (${weekday(day)})`, ''];
		lines.push(
			info?.fulfillment != null
				? `Fulfillment: ${fVal(info.fulfillment)}   [set ${info.fulfillmentUpdatedAt ?? 'unknown'}]`
				: `Fulfillment: not set`
		);
		if (values.length) {
			lines.push('', '## Trackers');
			for (const v of values) {
				const t = trackerById.get(v.trackerId);
				if (!t || v.value === null) continue;
				const shown =
					t.type === 'yesno' ? (v.value === 1 ? 'yes' : 'no') : t.type === 'scale' ? `${v.value}/5` : String(v.value);
				lines.push(`- ${t.name}: ${shown}`);
			}
		}
		if (info?.note.trim()) {
			lines.push('', '## Journal', info.note);
		}
		if (memos.length) {
			lines.push('', '## Voice memos');
			for (const m of memos) {
				const t = new Date(m.recordedAt);
				const clock = `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
				lines.push(`### ${names.get(m.id)} — ${clock}${dur(m.durationSeconds)}`);
				lines.push(
					m.transcript ? `Transcript: ${m.transcript}` : `Transcript: (no transcript: ${m.transcriptStatus})`
				);
				if (!audio.get(m.id)) lines.push(`(audio file missing — download failed)`);
				lines.push('');
			}
		}
		files[`${day}/day.md`] = strToU8(lines.join('\n').trim() + '\n');
	}

	// README for the LLM.
	const activeTrackers = data.trackers.filter((t) => !t.archivedAt);
	const archivedTrackers = data.trackers.filter((t) => t.archivedAt);
	files['README.md'] = strToU8(
		[
			`# Fulfillment Tracker export`,
			'',
			`Personal daily-life log exported ${data.exportedAt}, covering ${from} to ${to} inclusive.`,
			'',
			`## How to read this`,
			'',
			`- One folder per day (\`YYYY-MM-DD/\`) that has any content.`,
			`- Each folder has \`day.md\` — that day's full record — plus the day's voice memos as real audio files (\`memo-HHMM.*\`, named by 24h recording time).`,
			`- \`data.json\` is the complete machine-readable dataset (all days, trackers, values, memos with timestamps) if you prefer to parse instead of read.`,
			'',
			`## The fulfillment scale (the core signal)`,
			'',
			`Every day gets one fulfillment score set by the person: -2 (Awful), -1 (Rough), 0 (Okay), +1 (Good), +2 (Great). It answers "how fulfilling was this day, really?"`,
			'',
			`## Custom trackers in this export`,
			'',
			...activeTrackers.map((t) => `- ${t.name} (${t.type === 'yesno' ? 'yes/no' : t.type})`),
			...(archivedTrackers.length
				? ['', 'Archived (older) trackers that may appear on some days:', ...archivedTrackers.map((t) => `- ${t.name} (${t.type === 'yesno' ? 'yes/no' : t.type})`)]
				: []),
			'',
			`## Notes for an AI analyst`,
			'',
			`- Journal text and voice-memo transcripts are the person's own words; treat them as the primary qualitative source.`,
			`- Audio is included so nothing is lost if a transcript is missing or wrong.`,
			`- Timestamps are ISO 8601. Days are the person's local calendar days.`
		].join('\n')
	);
	files['data.json'] = strToU8(JSON.stringify(data, null, '\t'));

	const zipped = zipSync(files, { level: 6 });
	onProgress({ phase: 'done', done, total: data.memos.length, failures });
	const buf = new ArrayBuffer(zipped.byteLength);
	new Uint8Array(buf).set(zipped);
	return new Blob([buf], { type: 'application/zip' });
}
