import { json, error } from '@sveltejs/kit';
import { and, gte, lte, isNotNull } from 'drizzle-orm';
import { db, tables } from '$lib/server/db';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET({ url }) {
	const from = url.searchParams.get('from') ?? '';
	const to = url.searchParams.get('to') ?? '';
	if (!DAY_RE.test(from) || !DAY_RE.test(to)) error(400, 'bad range');

	const rows = await db
		.select({ day: tables.days.day, fulfillment: tables.days.fulfillment })
		.from(tables.days)
		.where(
			and(gte(tables.days.day, from), lte(tables.days.day, to), isNotNull(tables.days.fulfillment))
		);
	return json({ days: rows });
}
