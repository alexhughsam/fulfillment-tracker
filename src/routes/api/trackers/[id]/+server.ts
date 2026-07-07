import { json, error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db, tables } from '$lib/server/db';

// Rename / archive / restore. Archiving hides a tracker but preserves every
// value it ever recorded — history is sacred.
export async function PATCH({ params, request }) {
	const b = await request.json().catch(() => null);
	const [row] = await db.select().from(tables.trackers).where(eq(tables.trackers.id, params.id));
	if (!row) error(404, 'not found');

	const set: Partial<typeof tables.trackers.$inferInsert> = {};
	if (typeof b?.name === 'string' && b.name.trim() && b.name.length <= 60) set.name = b.name.trim();
	if (b?.archived === true) set.archivedAt = new Date();
	if (b?.archived === false) set.archivedAt = null;
	if (Object.keys(set).length === 0) return json({ error: 'nothing to update' }, { status: 400 });

	await db.update(tables.trackers).set(set).where(eq(tables.trackers.id, params.id));
	return json({ ok: true });
}
