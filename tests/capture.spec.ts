
import { login } from './helpers';
import { test, expect } from './helpers';

// Bar item 1: from cold start, record a memo and set fulfillment in under
// ~10s of interaction, no typing. (The 3.5s of "talking" is excluded.)
test('cold start: memo recorded + fulfillment set, fast, no typing', async ({ page }) => {
	await login(page);

	const t0 = Date.now();
	await page.getByTestId('rec-start').click();
	await expect(page.getByTestId('rec-stop')).toBeVisible();
	const talkStart = Date.now();
	await page.waitForTimeout(3500); // talking
	const talk = Date.now() - talkStart;
	await page.getByTestId('rec-stop').click();
	await page.getByTestId('fulfillment-1').click();
	const interaction = Date.now() - t0 - talk;

	// memo appears immediately (local-first) …
	await expect(page.getByTestId('memo')).toHaveCount(1);
	await expect(page.getByTestId('fulfillment-1')).toHaveAttribute('aria-checked', 'true');
	expect(interaction).toBeLessThan(10_000);

	// … and after sync + reload it is server truth, with playable audio wired up.
	await expect
		.poll(async () => (await page.getByText('uploading', { exact: false }).count()), {
			timeout: 20_000
		})
		.toBe(0);
	await page.reload();
	await expect(page.getByTestId('memo')).toHaveCount(1);
	await expect(page.getByTestId('fulfillment-1')).toHaveAttribute('aria-checked', 'true');
	const src = await page.getByTestId('memo').locator('audio').getAttribute('src');
	expect(src).toBeTruthy();
	const res = await page.request.get(src!);
	expect(res.ok()).toBeTruthy();
	expect((await res.body()).length).toBeGreaterThan(1000);
});

test('note autosaves without any save button', async ({ page }) => {
	await login(page);
	await page.getByTestId('note').fill('autosave check — wrote this and walked away');
	// debounce (500ms) + flush
	await page.waitForTimeout(1200);
	await page.reload();
	await expect(page.getByTestId('note')).toHaveValue(
		'autosave check — wrote this and walked away'
	);
});
