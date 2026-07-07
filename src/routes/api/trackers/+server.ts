import { json } from '@sveltejs/kit';
import { asc, isNull, sql } from 'drizzle-orm';
import { db, tables } from '$lib/server/db';

function serialize(t: typeof tables.trackers.$inferSelect) {
	return {
		id: t.id,
		name: t.name,
		type: t.type,
		position: t.position,
		archivedAt: t.archivedAt?.toISOString() ?? null
	};
}

export async function GET({ url }) {
	const includeArchived = url.searchParams.get('archived') === '1';
	const rows = await db
		.select()
		.from(tables.trackers)
		.where(includeArchived ? undefined : isNull(tables.trackers.archivedAt))
		.orderBy(asc(tables.trackers.position), asc(tables.trackers.createdAt));
	return json({ trackers: rows.map(serialize) });
}

export async function POST({ request }) {
	const b = await request.json().catch(() => null);
	const name = typeof b?.name === 'string' ? b.name.trim() : '';
	const type = b?.type;
	if (!name || name.length > 60 || !['yesno', 'scale', 'number'].includes(type)) {
		return json({ error: 'bad tracker' }, { status: 400 });
	}
	const [{ max }] = await db
		.select({ max: sql<number>`coalesce(max(${tables.trackers.position}), 0)` })
		.from(tables.trackers);
	const id = crypto.randomUUID();
	await db.insert(tables.trackers).values({ id, name, type, position: Number(max) + 1 });
	const [row] = await db.select().from(tables.trackers).where(sql`id = ${id}`);
	return json({ ok: true, tracker: serialize(row) });
}
