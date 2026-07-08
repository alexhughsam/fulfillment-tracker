
import { unzipSync, strFromU8 } from 'fflate';
import postgres from 'postgres';
import { login, apiLogin, sendOps, fulfillmentOp, noteOp, seedMemo } from './helpers';
import { test, expect } from './helpers';

// Bar item 2: the exported folder alone reconstructs the period —
// every audio file plays, every note is readable.
const FROM = '2025-05-01';
const TO = '2025-05-31';

test('export ZIP is complete and every audio file decodes', async ({ page, request }) => {
	test.setTimeout(120_000);
	await apiLogin(request);

	// Seed a legible month: rough start, great ending.
	const ops = [];
	for (let d = 1; d <= 31; d++) {
		const day = `2025-05-${String(d).padStart(2, '0')}`;
		ops.push(fulfillmentOp(day, d <= 10 ? -1 : d <= 20 ? 0 : 2, `${day}T21:00:00.000Z`));
	}
	ops.push(noteOp('2025-05-03', 'Deadline crunch at work. Barely slept, skipped the gym again.'));
	ops.push(noteOp('2025-05-17', 'Slowly finding a rhythm. Long walk by the river helped.'));
	ops.push(noteOp('2025-05-28', 'Best week of the year. Shipped the project, celebrated with friends.'));
	await sendOps(request, ops);

	const memoIds = [
		await seedMemo(request, '2025-05-03', { hour: 22 }),
		await seedMemo(request, '2025-05-17', { hour: 9 }),
		await seedMemo(request, '2025-05-28', { hour: 20 })
	];

	// Simulate completed Whisper transcripts (no API key in tests).
	const sql = postgres('postgres://ft@127.0.0.1:5433/ft_test');
	const transcripts: Record<string, string> = {
		[memoIds[0]]: 'I am exhausted. The deadline is eating every hour of my life.',
		[memoIds[1]]: 'Took a long walk this morning, feeling more like myself again.',
		[memoIds[2]]: 'We shipped it! Honestly the proudest I have felt in months.'
	};
	for (const [id, t] of Object.entries(transcripts)) {
		await sql`update memos set transcript = ${t}, transcript_status = 'done' where id = ${id}`;
	}
	await sql.end();

	// Drive the export UI like a user.
	await login(page);
	await page.goto('/export');
	await page.locator('input[type=date]').first().fill(FROM);
	await page.locator('input[type=date]').nth(1).fill(TO);
	const downloadPromise = page.waitForEvent('download');
	await page.getByTestId('export-run').click();
	const download = await downloadPromise;
	expect(download.suggestedFilename()).toBe(`fulfillment-export_${FROM}_${TO}.zip`);

	const path = await download.path();
	const { readFileSync } = await import('node:fs');
	const files = unzipSync(new Uint8Array(readFileSync(path!)));
	const names = Object.keys(files);

	// Structure
	expect(names).toContain('README.md');
	expect(names).toContain('data.json');
	expect(names.filter((n) => n.endsWith('/day.md'))).toHaveLength(31);
	const audioNames = names.filter((n) => /memo-\d{4}.*\.wav$/.test(n));
	expect(audioNames).toHaveLength(3);

	// README primes an LLM
	const readme = strFromU8(files['README.md']);
	expect(readme).toContain('-2 (Awful)');
	expect(readme).toContain('data.json');

	// day.md carries values, notes and transcripts
	const day3 = strFromU8(files['2025-05-03/day.md']);
	expect(day3).toContain('Fulfillment: -1 (Rough)');
	expect(day3).toContain('Deadline crunch at work');
	expect(day3).toContain('deadline is eating every hour');
	const day28 = strFromU8(files['2025-05-28/day.md']);
	expect(day28).toContain('Fulfillment: +2 (Great)');
	expect(day28).toContain('proudest I have felt in months');

	// data.json is the full machine-readable record
	const data = JSON.parse(strFromU8(files['data.json']));
	expect(data.days).toHaveLength(31);
	expect(data.memos).toHaveLength(3);

	// Every audio file actually decodes (real playability, not just bytes).
	for (const name of audioNames) {
		const bytes = files[name];
		expect(bytes.length).toBeGreaterThan(1000);
		const decoded = await page.evaluate(async (arr: number[]) => {
			const ctx = new AudioContext();
			try {
				const buf = await ctx.decodeAudioData(new Uint8Array(arr).buffer);
				return { ok: true, seconds: buf.duration };
			} catch {
				return { ok: false, seconds: 0 };
			} finally {
				void ctx.close();
			}
		}, Array.from(bytes));
		expect(decoded.ok).toBeTruthy();
		expect(decoded.seconds).toBeGreaterThan(1);
	}
});
