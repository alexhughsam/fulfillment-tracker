import {
	pgTable,
	text,
	date,
	smallint,
	integer,
	real,
	timestamp,
	uuid,
	primaryKey
} from 'drizzle-orm/pg-core';

// One row per calendar day (user's local day, YYYY-MM-DD).
// Fulfillment is the permanent fixture: -2..+2, null = not set yet.
export const days = pgTable('days', {
	day: date('day', { mode: 'string' }).primaryKey(),
	fulfillment: smallint('fulfillment'),
	fulfillmentUpdatedAt: timestamp('fulfillment_updated_at', { withTimezone: true }),
	note: text('note').notNull().default(''),
	noteUpdatedAt: timestamp('note_updated_at', { withTimezone: true })
});

export type TrackerType = 'yesno' | 'scale' | 'number';

export const trackers = pgTable('trackers', {
	id: uuid('id').primaryKey(),
	name: text('name').notNull(),
	type: text('type').$type<TrackerType>().notNull(),
	position: integer('position').notNull(),
	archivedAt: timestamp('archived_at', { withTimezone: true }),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
});

export const trackerValues = pgTable(
	'tracker_values',
	{
		day: date('day', { mode: 'string' }).notNull(),
		trackerId: uuid('tracker_id')
			.notNull()
			.references(() => trackers.id),
		value: real('value'),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull()
	},
	(t) => [primaryKey({ columns: [t.day, t.trackerId] })]
);

export type TranscriptStatus = 'pending' | 'done' | 'failed' | 'disabled';

export const memos = pgTable('memos', {
	id: uuid('id').primaryKey(),
	day: date('day', { mode: 'string' }).notNull(),
	storageKey: text('storage_key').notNull(),
	url: text('url').notNull(),
	mime: text('mime').notNull(),
	sizeBytes: integer('size_bytes').notNull(),
	durationSeconds: real('duration_seconds'),
	transcript: text('transcript'),
	transcriptStatus: text('transcript_status').$type<TranscriptStatus>().notNull().default('pending'),
	// set by the client at record time so exports keep true capture time
	recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull(),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
});
