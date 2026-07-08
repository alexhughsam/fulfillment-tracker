import { json } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { db, tables } from '$lib/server/db';
import type { Op } from '$lib/types';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** True only for real calendar dates — "2026-99-99" passes the regex but not this. */
function validDay(day: string): boolean {
	if (!DAY_RE.test(day)) return false;
	const d = new Date(`${day}T12:00:00Z`);
	return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === day;
}

// Applies a batch of client ops idempotently, last-write-wins by the client
// timestamp — replaying the same batch (retries, multiple devices) is safe.
// Each op is isolated: one malformed op can never abort the batch, or it
// would wedge every legitimate op queued behind it on the client.
export async function POST({ request }) {
	const body = await request.json().catch(() => null);
	const ops: Op[] = Array.isArray(body?.ops) ? body.ops : [];

	// tracker types for value validation, fetched once per batch
	let trackerTypes: Map<string, string> | null = null;
	async function typeOf(trackerId: string): Promise<string | undefined> {
		if (!trackerTypes) {
			const rows = await db
				.select({ id: tables.trackers.id, type: tables.trackers.type })
				.from(tables.trackers);
			trackerTypes = new Map(rows.map((r) => [r.id, r.type]));
		}
		return trackerTypes.get(trackerId);
	}

	let applied = 0;
	for (const op of ops) {
		try {
			if (!validDay(op.day) || !op.updatedAt) continue;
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
				applied++;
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
				applied++;
			} else if (op.type === 'tracker_value') {
				let v = op.value;
				if (v !== null && (typeof v !== 'number' || !Number.isFinite(v))) continue;
				if (typeof op.trackerId !== 'string') continue;
				const type = await typeOf(op.trackerId);
				if (!type) continue; // unknown tracker — drop
				if (v !== null) {
					if (type === 'yesno' && v !== 0 && v !== 1) continue;
					if (type === 'scale' && (!Number.isInteger(v) || v < 1 || v > 5)) continue;
				}
				await db
					.insert(tables.trackerValues)
					.values({ day: op.day, trackerId: op.trackerId, value: v, updatedAt: at })
					.onConflictDoUpdate({
						target: [tables.trackerValues.day, tables.trackerValues.trackerId],
						set: { value: v, updatedAt: at },
						setWhere: sql`${tables.trackerValues.updatedAt} <= ${at.toISOString()}`
					});
				applied++;
			}
		} catch (err) {
			// Drop the poison op, keep the batch flowing — the client deletes
			// its whole queue on 200, so a permanently-failing op can't wedge it.
			console.error('op dropped:', op?.type, op?.day, err);
		}
	}
	return json({ ok: true, applied });
}
