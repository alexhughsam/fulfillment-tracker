import { json } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { db, tables } from '$lib/server/db';
import type { Op } from '$lib/types';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

// Applies a batch of client ops idempotently, last-write-wins by the client
// timestamp — replaying the same batch (retries, multiple devices) is safe.
export async function POST({ request }) {
	const body = await request.json().catch(() => null);
	const ops: Op[] = Array.isArray(body?.ops) ? body.ops : [];

	for (const op of ops) {
		if (!DAY_RE.test(op.day) || !op.updatedAt) continue;
		const at = new Date(op.updatedAt);
		if (isNaN(at.getTime())) continue;

		if (op.type === 'fulfillment') {
			const v = op.value;
			if (v !== null && (typeof v !== 'number' || v < -2 || v > 2 || !Number.isInteger(v)))
				continue;
			await db
				.insert(tables.days)
				.values({ day: op.day, fulfillment: v, fulfillmentUpdatedAt: at })
				.onConflictDoUpdate({
					target: tables.days.day,
					set: { fulfillment: v, fulfillmentUpdatedAt: at },
					setWhere: sql`${tables.days.fulfillmentUpdatedAt} IS NULL OR ${tables.days.fulfillmentUpdatedAt} <= ${at.toISOString()}`
				});
		} else if (op.type === 'note') {
			if (typeof op.text !== 'string') continue;
			await db
				.insert(tables.days)
				.values({ day: op.day, note: op.text, noteUpdatedAt: at })
				.onConflictDoUpdate({
					target: tables.days.day,
					set: { note: op.text, noteUpdatedAt: at },
					setWhere: sql`${tables.days.noteUpdatedAt} IS NULL OR ${tables.days.noteUpdatedAt} <= ${at.toISOString()}`
				});
		} else if (op.type === 'tracker_value') {
			const v = op.value;
			if (v !== null && typeof v !== 'number') continue;
			if (typeof op.trackerId !== 'string') continue;
			try {
				await db
					.insert(tables.trackerValues)
					.values({ day: op.day, trackerId: op.trackerId, value: v, updatedAt: at })
					.onConflictDoUpdate({
						target: [tables.trackerValues.day, tables.trackerValues.trackerId],
						set: { value: v, updatedAt: at },
						setWhere: sql`${tables.trackerValues.updatedAt} <= ${at.toISOString()}`
					});
			} catch {
				// tracker was deleted — drop the op rather than fail the batch
			}
		}
	}
	return json({ ok: true, applied: ops.length });
}
