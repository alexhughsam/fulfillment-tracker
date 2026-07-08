import { json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db, tables } from '$lib/server/db';
import { transcribeMemo } from '$lib/server/transcribe';

// Registers an uploaded memo (audio already in storage). Idempotent by id so
// the client's retry loop can never create duplicates.
export async function POST({ request }) {
	const b = await request.json().catch(() => null);
	if (
		!b ||
		typeof b.id !== 'string' ||
		!/^\d{4}-\d{2}-\d{2}$/.test(b.day ?? '') ||
		typeof b.url !== 'string' ||
		typeof b.storageKey !== 'string' ||
		typeof b.mime !== 'string' ||
		typeof b.sizeBytes !== 'number'
	) {
		return json({ error: 'bad memo' }, { status: 400 });
	}
	const recordedAt = new Date(b.recordedAt ?? '');
	if (isNaN(recordedAt.getTime())) return json({ error: 'bad recordedAt' }, { status: 400 });

	await db
		.insert(tables.memos)
		.values({
			id: b.id,
			day: b.day,
			storageKey: b.storageKey,
			url: b.url,
			mime: b.mime,
			sizeBytes: Math.floor(b.sizeBytes),
			durationSeconds: typeof b.durationSeconds === 'number' ? b.durationSeconds : null,
			recordedAt
		})
		.onConflictDoNothing();

	// Transcribe inline — the client isn't waiting on this request, and the
	// memo stays 'pending' for retry if this fails. Soft 25s cap so a long
	// memo can never push this function into the platform timeout: the row
	// is already saved, and the retry endpoint picks the transcript up later.
	await Promise.race([transcribeMemo(b.id), new Promise((r) => setTimeout(r, 25_000))]);

	const [memo] = await db.select().from(tables.memos).where(eq(tables.memos.id, b.id));
	return json({
		ok: true,
		memo: {
			id: memo.id,
			day: memo.day,
			url: memo.url,
			mime: memo.mime,
			sizeBytes: memo.sizeBytes,
			durationSeconds: memo.durationSeconds,
			transcript: memo.transcript,
			transcriptStatus: memo.transcriptStatus,
			recordedAt: memo.recordedAt.toISOString()
		}
	});
}
