import { json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db, tables } from '$lib/server/db';
import { transcribeMemo } from '$lib/server/transcribe';

export async function POST({ params }) {
	await transcribeMemo(params.id);
	const [memo] = await db.select().from(tables.memos).where(eq(tables.memos.id, params.id));
	if (!memo) return json({ error: 'not found' }, { status: 404 });
	return json({
		ok: true,
		transcript: memo.transcript,
		transcriptStatus: memo.transcriptStatus
	});
}
