import { json, error } from '@sveltejs/kit';
import { and, gte, lte, asc } from 'drizzle-orm';
import { db, tables } from '$lib/server/db';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

// Everything in a date range, machine-readable. This one payload feeds the
// Trends view AND the export ZIP builder — one source of truth.
export async function GET({ url }) {
	const from = url.searchParams.get('from') ?? '';
	const to = url.searchParams.get('to') ?? '';
	if (!DAY_RE.test(from) || !DAY_RE.test(to) || from > to) error(400, 'bad range');

	const [days, trackers, values, memos] = await Promise.all([
		db
			.select()
			.from(tables.days)
			.where(and(gte(tables.days.day, from), lte(tables.days.day, to)))
			.orderBy(asc(tables.days.day)),
		db.select().from(tables.trackers).orderBy(asc(tables.trackers.position)),
		db
			.select()
			.from(tables.trackerValues)
			.where(and(gte(tables.trackerValues.day, from), lte(tables.trackerValues.day, to))),
		db
			.select()
			.from(tables.memos)
			.where(and(gte(tables.memos.day, from), lte(tables.memos.day, to)))
			.orderBy(asc(tables.memos.recordedAt))
	]);

	return json({
		range: { from, to },
		exportedAt: new Date().toISOString(),
		days: days.map((d) => ({
			day: d.day,
			fulfillment: d.fulfillment,
			fulfillmentUpdatedAt: d.fulfillmentUpdatedAt?.toISOString() ?? null,
			note: d.note,
			noteUpdatedAt: d.noteUpdatedAt?.toISOString() ?? null
		})),
		trackers: trackers.map((t) => ({
			id: t.id,
			name: t.name,
			type: t.type,
			position: t.position,
			archivedAt: t.archivedAt?.toISOString() ?? null,
			createdAt: t.createdAt.toISOString()
		})),
		values: values.map((v) => ({
			day: v.day,
			trackerId: v.trackerId,
			value: v.value,
			updatedAt: v.updatedAt.toISOString()
		})),
		memos: memos.map((m) => ({
			id: m.id,
			day: m.day,
			url: m.url,
			mime: m.mime,
			sizeBytes: m.sizeBytes,
			durationSeconds: m.durationSeconds,
			transcript: m.transcript,
			transcriptStatus: m.transcriptStatus,
			recordedAt: m.recordedAt.toISOString()
		}))
	});
}
