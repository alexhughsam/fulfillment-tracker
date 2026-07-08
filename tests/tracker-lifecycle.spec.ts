
import { login, apiLogin, sendOps, fulfillmentOp } from './helpers';
import { test, expect } from './helpers';

// Bar item 4: add a tracker, use it, reorder it, remove it — fulfillment
// history must be byte-identical before and after.
const RANGE = { from: '2025-03-01', to: '2025-03-31' };

test('tracker lifecycle never disturbs fulfillment history', async ({ page, request }) => {
	await apiLogin(request);

	// A month of fulfillment history to protect.
	const ops = [];
	for (let d = 1; d <= 31; d++) {
		const day = `2025-03-${String(d).padStart(2, '0')}`;
		ops.push(fulfillmentOp(day, ((d * 7) % 5) - 2, `${day}T20:00:00.000Z`));
	}
	await sendOps(request, ops);
	const before = await (await request.get(`/api/export?from=${RANGE.from}&to=${RANGE.to}`)).json();

	// Add "gym" (yes/no) in Settings.
	await login(page);
	await page.goto('/settings');
	await page.getByLabel('Tracker name').fill('gym');
	await page.getByLabel('Tracker type').selectOption('yesno');
	await page.getByRole('button', { name: 'Add' }).click();
	await expect(page.getByTestId('settings-tracker-gym')).toBeVisible();

	// Use it for a few days from the day pages.
	for (const day of ['2025-03-10', '2025-03-11', '2025-03-12']) {
		await page.goto(`/day/${day}`);
		await page.getByTestId('tracker-gym').getByRole('button', { name: 'Yes' }).click();
		await page.waitForTimeout(300); // human-speed beat; full page.goto tears the page down
	}
	await page.waitForTimeout(1000); // sync

	// Add a second tracker so reorder means something, then reorder.
	await page.goto('/settings');
	await page.getByLabel('Tracker name').fill('sleep');
	await page.getByLabel('Tracker type').selectOption('scale');
	await page.getByRole('button', { name: 'Add' }).click();
	await expect(page.getByTestId('settings-tracker-sleep')).toBeVisible();
	await page.getByRole('button', { name: 'Move gym down' }).click();
	await expect(page.getByRole('button', { name: 'Move gym up' })).toBeEnabled();

	// gym values are recorded
	const mid = await (await request.get(`/api/export?from=${RANGE.from}&to=${RANGE.to}`)).json();
	const gym = mid.trackers.find((t: { name: string }) => t.name === 'gym');
	expect(gym).toBeTruthy();
	expect(
		mid.values.filter((v: { trackerId: string; value: number }) => v.trackerId === gym.id && v.value === 1)
	).toHaveLength(3);

	// Archive ("remove") gym.
	page.on('dialog', (d) => d.accept());
	await page.getByRole('button', { name: 'Archive gym' }).click();
	await expect(page.getByTestId('settings-tracker-gym')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Restore' })).toBeVisible();

	// Fulfillment history is untouched, and gym's own history still exists.
	const after = await (await request.get(`/api/export?from=${RANGE.from}&to=${RANGE.to}`)).json();
	const fulfillmentOf = (x: typeof before) =>
		x.days.map((d: { day: string; fulfillment: number | null; fulfillmentUpdatedAt: string }) => ({
			day: d.day,
			fulfillment: d.fulfillment,
			at: d.fulfillmentUpdatedAt
		}));
	expect(fulfillmentOf(after)).toEqual(fulfillmentOf(before));
	expect(
		after.values.filter((v: { trackerId: string; value: number }) => v.trackerId === gym.id && v.value === 1)
	).toHaveLength(3);

	// And the Today screen no longer offers gym.
	await page.goto('/');
	await expect(page.getByTestId('tracker-gym')).toHaveCount(0);
});
