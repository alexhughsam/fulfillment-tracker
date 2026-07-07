import { json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db, tables } from '$lib/server/db';

export async function POST({ request }) {
	const b = await request.json().catch(() => null);
	const ids: string[] = Array.isArray(b?.ids) ? b.ids : [];
	if (!ids.length || !ids.every((id) => typeof id === 'string')) {
		return json({ error: 'bad order' }, { status: 400 });
	}
	for (let i = 0; i < ids.length; i++) {
		await db
			.update(tables.trackers)
			.set({ position: i + 1 })
			.where(eq(tables.trackers.id, ids[i]));
	}
	return json({ ok: true });
}
