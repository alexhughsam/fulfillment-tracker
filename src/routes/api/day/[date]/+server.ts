import { error, json } from '@sveltejs/kit';
import { eq, asc } from 'drizzle-orm';
import { db, tables } from '$lib/server/db';
import type { DayData } from '$lib/types';

export async function GET({ params }) {
	const day = params.date;
	if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) error(400, 'bad date');

	const [row] = await db.select().from(tables.days).where(eq(tables.days.day, day));
	const values = await db
		.select()
		.from(tables.trackerValues)
		.where(eq(tables.trackerValues.day, day));
	const memos = await db
		.select()
		.from(tables.memos)
		.where(eq(tables.memos.day, day))
		.orderBy(asc(tables.memos.recordedAt));

	const data: DayData = {
		day,
		fulfillment: row?.fulfillment ?? null,
		note: row?.note ?? '',
		values: Object.fromEntries(values.map((v) => [v.trackerId, v.value])),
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
	};
	return json(data);
}
