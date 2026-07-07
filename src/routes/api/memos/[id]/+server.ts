import { json, error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db, tables } from '$lib/server/db';
import { removeAudio } from '$lib/server/storage';

export async function DELETE({ params }) {
	const [memo] = await db.select().from(tables.memos).where(eq(tables.memos.id, params.id));
	if (!memo) error(404, 'not found');
	await removeAudio(memo.storageKey, memo.url);
	await db.delete(tables.memos).where(eq(tables.memos.id, params.id));
	return json({ ok: true });
}
