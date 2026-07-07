export type TrackerType = 'yesno' | 'scale' | 'number';

export interface Tracker {
	id: string;
	name: string;
	type: TrackerType;
	position: number;
	archivedAt: string | null;
}

export interface MemoInfo {
	id: string;
	day: string;
	url: string;
	mime: string;
	sizeBytes: number;
	durationSeconds: number | null;
	transcript: string | null;
	transcriptStatus: 'pending' | 'done' | 'failed' | 'disabled';
	recordedAt: string;
	/** true when the audio hasn't reached the server yet (plays from local blob) */
	local?: boolean;
}

export interface DayData {
	day: string; // YYYY-MM-DD (user's local day)
	fulfillment: number | null;
	note: string;
	values: Record<string, number | null>; // trackerId -> value
	memos: MemoInfo[];
}

export type Op =
	| { id: string; type: 'fulfillment'; day: string; value: number | null; updatedAt: string }
	| {
			id: string;
			type: 'tracker_value';
			day: string;
			trackerId: string;
			value: number | null;
			updatedAt: string;
	  }
	| { id: string; type: 'note'; day: string; text: string; updatedAt: string };

/** YYYY-MM-DD in the user's local timezone — the app's definition of "today". */
export function localDay(d = new Date()): string {
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, '0');
	const day = String(d.getDate()).padStart(2, '0');
	return `${y}-${m}-${day}`;
}

export function fulfillmentLabel(v: number): string {
	return ['Awful', 'Rough', 'Okay', 'Good', 'Great'][v + 2] ?? String(v);
}
