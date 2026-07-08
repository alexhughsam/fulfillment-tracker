// Seeds a realistic month for the grader loop (June 2026): fulfillment arc,
// two trackers, journal notes, and real (tone) voice memos with transcripts
// injected directly into the DB (simulating completed Whisper runs).
//
// Usage: BASE_URL=http://127.0.0.1:3199 DATABASE_URL=postgres://ft@127.0.0.1:5433/ft_test \
//        APP_PASSWORD=test-pass node scripts/seed.mjs
import postgres from 'postgres';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:3199';
const PASSWORD = process.env.APP_PASSWORD ?? 'test-pass';
const DB = process.env.DATABASE_URL;
if (!DB) throw new Error('DATABASE_URL required');

// --- tiny WAV synth (spoken-word stand-in: warbling tone) ---
function makeWav(seconds = 4, base = 200) {
	const rate = 16000;
	const n = Math.floor(seconds * rate);
	const data = Buffer.alloc(n * 2);
	for (let i = 0; i < n; i++) {
		const t = i / rate;
		const f = base + 60 * Math.sin(2 * Math.PI * 1.7 * t);
		const v = Math.round(Math.sin(2 * Math.PI * f * t) * 9000 * (0.6 + 0.4 * Math.sin(2 * Math.PI * 0.4 * t)));
		data.writeInt16LE(v, i * 2);
	}
	const h = Buffer.alloc(44);
	h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8);
	h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
	h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
	h.write('data', 36); h.writeUInt32LE(data.length, 40);
	return Buffer.concat([h, data]);
}

// --- login ---
const loginRes = await fetch(`${BASE}/api/login`, {
	method: 'POST',
	headers: { 'content-type': 'application/json' },
	body: JSON.stringify({ password: PASSWORD })
});
if (!loginRes.ok) throw new Error(`login failed ${loginRes.status}`);
const cookie = loginRes.headers.get('set-cookie').split(';')[0];
const H = { 'content-type': 'application/json', cookie };

async function api(path, body, method = 'POST') {
	const res = await fetch(`${BASE}${path}`, { method, headers: H, body: JSON.stringify(body) });
	if (!res.ok) throw new Error(`${path} -> ${res.status}: ${await res.text()}`);
	return res.json();
}

// --- trackers ---
const { tracker: exercise } = await api('/api/trackers', { name: 'exercise', type: 'yesno' });
const { tracker: sleep } = await api('/api/trackers', { name: 'sleep quality', type: 'scale' });

// --- the month's story (June 2026) ---
// Weeks 1–2: product launch crunch at work, poor sleep, skipped workouts, low days.
// June 12: launch day (+2 spike). Week 3: recovery, running again.
// June 22–26: trip to Lisbon (+2s). June 27: flight home delayed (-1). Month ends strong.
const F = {
	1: -1, 2: -1, 3: -2, 4: -1, 5: 0, 6: -1, 7: -2,
	8: -1, 9: -1, 10: 0, 11: -1, 12: 2, 13: 1, 14: 0,
	15: 0, 16: 1, 17: 0, 18: 1, 19: 1, 20: 1, 21: 1,
	22: 2, 23: 2, 24: 2, 25: 2, 26: 2, 27: -1, 28: 1, 29: 1, 30: 2
};
const NOTES = {
	3: 'Worst day of the crunch so far. The payments integration broke in staging twice and I was at the office until 11pm. Ate vending machine dinner. I can feel this launch eating me.',
	7: 'Second Sunday in a row spent working. Sarah is being patient with me but I cancelled on the hike again and I hate that. Three days of runway till launch.',
	12: 'LAUNCH DAY. Meridian went live at 9am and held up — 40k signups by evening, zero pages. The team went to Bardo to celebrate and Priya gave a toast that almost made me cry. Best work day in years.',
	16: 'First run in three weeks, just 5k along the river but my head felt clear for the first time this month. Booked the Lisbon flights with Sarah tonight.',
	20: 'Good normal week. Sleeping again, gym twice, cooked actual food. Packing for Lisbon tomorrow night.',
	23: 'Lisbon day two. Pastéis de nata for breakfast, got lost in Alfama on purpose, dinner at a tiny fado place Sarah found. I keep thinking: this is what the crunch was for.',
	26: 'Last full day in Lisbon. Swam at Cascais, read a whole novel on the beach. I have not opened Slack in five days and nothing burned down.',
	27: 'Flight home delayed six hours at LIS, got in at 3am. Airport floor is not a bed. Still worth it.',
	30: 'Month retro in my head: brutal first half, launch made it worth it, Lisbon reset me. July intention: keep the running streak, no more crunch Sundays.'
};
const MEMOS = {
	5: { hour: 22, t: "Quick one before bed. Crunch week is grinding me down — we slipped the launch to the twelfth and I had to tell the team on a Friday. Sleep has been five hours a night. I know it's temporary but it doesn't feel temporary." },
	12: { hour: 23, t: "Okay, wow. We launched Meridian today and it actually worked. Forty thousand signups, the graph just kept climbing, and nobody had to touch production all day. Priya's toast at Bardo — I'm going to remember that. Exhausted but it's the good kind." },
	18: { hour: 8, t: "Morning memo, walking to the gym. Realized this week that the difference between a minus one day and a plus one day for me is almost always sleep plus whether I moved my body. Groundbreaking insight, I know. Lisbon in four days." },
	24: { hour: 21, t: "Recording this on the balcony in Lisbon with a glass of vinho verde. Today we took the train out to Sintra, climbed to the Moorish castle, and Sarah talked me into the world's steepest tuk-tuk ride. I laughed more today than the whole rest of the month combined." },
	28: { hour: 19, t: "Home. Slept eleven hours after the airport fiasco. Looking at the calendar for this month is like looking at two different people's lives. Note to self: the first half was a choice, not a law of nature." }
};
const EXERCISE = { 5: 0, 7: 0, 10: 0, 13: 1, 16: 1, 18: 1, 20: 1, 23: 1, 24: 1, 26: 1, 28: 0, 29: 1, 30: 1 };
const SLEEP = { 1: 2, 3: 1, 5: 2, 7: 2, 9: 2, 12: 3, 14: 4, 16: 4, 18: 4, 20: 5, 23: 4, 26: 5, 27: 1, 29: 5, 30: 4 };

const day = (d) => `2026-06-${String(d).padStart(2, '0')}`;
const ops = [];
for (const [d, v] of Object.entries(F))
	ops.push({ id: crypto.randomUUID(), type: 'fulfillment', day: day(d), value: v, updatedAt: `${day(d)}T21:30:00.000Z` });
for (const [d, text] of Object.entries(NOTES))
	ops.push({ id: crypto.randomUUID(), type: 'note', day: day(d), text, updatedAt: `${day(d)}T21:45:00.000Z` });
for (const [d, v] of Object.entries(EXERCISE))
	ops.push({ id: crypto.randomUUID(), type: 'tracker_value', day: day(d), trackerId: exercise.id, value: v, updatedAt: `${day(d)}T21:31:00.000Z` });
for (const [d, v] of Object.entries(SLEEP))
	ops.push({ id: crypto.randomUUID(), type: 'tracker_value', day: day(d), trackerId: sleep.id, value: v, updatedAt: `${day(d)}T21:32:00.000Z` });
await api('/api/ops', { ops });

// --- memos: real audio via upload, transcripts via DB ---
const sql = postgres(DB);
for (const [d, m] of Object.entries(MEMOS)) {
	const id = crypto.randomUUID();
	const key = `memos/${day(d)}/${id}.wav`;
	const wav = makeWav(4 + Number(d) % 3, 160 + Number(d) * 4);
	const up = await fetch(`${BASE}/api/upload-local?key=${encodeURIComponent(key)}`, {
		method: 'POST',
		headers: { 'content-type': 'audio/wav', cookie },
		body: wav
	});
	if (!up.ok) throw new Error(`upload failed ${up.status}`);
	const { url, storageKey } = await up.json();
	await api('/api/memos', {
		id, day: day(d), url, storageKey, mime: 'audio/wav', sizeBytes: wav.length,
		durationSeconds: 4 + Number(d) % 3,
		recordedAt: `${day(d)}T${String(m.hour).padStart(2, '0')}:12:00.000Z`
	});
	await sql`update memos set transcript = ${m.t}, transcript_status = 'done' where id = ${id}`;
}
await sql.end();
console.log(`Seeded June 2026: ${Object.keys(F).length} days, ${Object.keys(NOTES).length} notes, ${Object.keys(MEMOS).length} memos, 2 trackers.`);
