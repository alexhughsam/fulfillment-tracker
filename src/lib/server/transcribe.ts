import OpenAI from 'openai';
import { eq } from 'drizzle-orm';
import { env } from '$env/dynamic/private';
import { db, tables } from '$lib/server/db';
import { readLocal, storageDriver } from '$lib/server/storage';

const MAX_WHISPER_BYTES = 25 * 1024 * 1024;

function extFor(mime: string): string {
	if (mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac')) return 'm4a';
	if (mime.includes('webm')) return 'webm';
	if (mime.includes('ogg')) return 'ogg';
	if (mime.includes('wav')) return 'wav';
	if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3';
	return 'm4a';
}

/**
 * Transcribe one memo and store the result. Safe to call repeatedly:
 * only 'pending' or 'failed' memos are attempted. Missing API key marks the
 * memo 'disabled' (audio is kept; transcription can be retried once a key exists).
 */
export async function transcribeMemo(memoId: string): Promise<void> {
	const [memo] = await db.select().from(tables.memos).where(eq(tables.memos.id, memoId));
	if (!memo) return;
	if (memo.transcriptStatus === 'done') return;

	if (!env.OPENAI_API_KEY) {
		await db
			.update(tables.memos)
			.set({ transcriptStatus: 'disabled' })
			.where(eq(tables.memos.id, memoId));
		return;
	}
	if (memo.sizeBytes > MAX_WHISPER_BYTES) {
		await db
			.update(tables.memos)
			.set({ transcriptStatus: 'failed', transcript: null })
			.where(eq(tables.memos.id, memoId));
		return;
	}

	try {
		let bytes: Buffer;
		if (storageDriver() === 'blob') {
			const res = await fetch(memo.url);
			if (!res.ok) throw new Error(`audio fetch failed: ${res.status}`);
			bytes = Buffer.from(await res.arrayBuffer());
		} else {
			bytes = await readLocal(memo.storageKey);
		}

		const openai = new OpenAI({ apiKey: env.OPENAI_API_KEY });
		const file = new File([new Uint8Array(bytes)], `memo.${extFor(memo.mime)}`, {
			type: memo.mime
		});
		const result = await openai.audio.transcriptions.create({
			model: 'whisper-1',
			file
		});

		await db
			.update(tables.memos)
			.set({ transcript: result.text, transcriptStatus: 'done' })
			.where(eq(tables.memos.id, memoId));
	} catch (err) {
		console.error(`transcription failed for memo ${memoId}:`, err);
		await db
			.update(tables.memos)
			.set({ transcriptStatus: 'failed' })
			.where(eq(tables.memos.id, memoId));
	}
}
