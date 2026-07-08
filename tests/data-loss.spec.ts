import { login } from './helpers';
import { test, expect } from './helpers';
import type { Page } from '@playwright/test';

// Bar item 5: nothing the user does loses data.
// Specs share one DB and one "today", so all memo assertions are relative
// to a baseline count rather than absolute.

async function memoCount(page: Page): Promise<number> {
	return page.getByTestId('memo').count();
}

test('memo recorded while offline survives and syncs when back online', async ({
	page,
	context
}) => {
	await login(page);
	await expect(page.getByTestId('rec-start')).toBeVisible();
	await page.waitForTimeout(1500); // let existing memos render so the baseline is stable
	const before = await memoCount(page);

	await page.getByTestId('rec-start').click();
	await page.waitForTimeout(2000);
	await context.setOffline(true); // connection dies mid-recording
	await page.waitForTimeout(2000);
	await page.getByTestId('rec-stop').click();

	// The memo is on the phone immediately and marked as such.
	await expect(page.getByTestId('memo')).toHaveCount(before + 1);
	await expect(page.getByText('Saved on phone', { exact: false })).toBeVisible();

	await context.setOffline(false);
	await page.reload();
	await expect(page.getByTestId('memo')).toHaveCount(before + 1, { timeout: 20_000 });
	await expect
		.poll(async () => page.getByText('Saved on phone', { exact: false }).count(), {
			timeout: 25_000
		})
		.toBe(0);
});

test('app killed mid-recording: audio recovered on next launch', async ({ page, context }) => {
	await login(page);
	await expect(page.getByTestId('rec-start')).toBeVisible();
	await page.waitForTimeout(1500); // let existing memos render so the baseline is stable
	const before = await memoCount(page);

	await page.getByTestId('rec-start').click();
	await page.waitForTimeout(7000); // several 3s chunks land in IndexedDB
	await page.close({ runBeforeUnload: false }); // killed — no stop, no cleanup

	const page2 = await context.newPage();
	await page2.goto('/');
	// recovery runs at startup, the memo shows up and uploads
	await expect(page2.getByTestId('memo')).toHaveCount(before + 1, { timeout: 15_000 });
	await expect
		.poll(async () => page2.getByText('Saved on phone', { exact: false }).count(), {
			timeout: 25_000
		})
		.toBe(0);
	// its audio really made it to storage and is fetchable
	await page2.reload();
	await expect(page2.getByTestId('memo')).toHaveCount(before + 1, { timeout: 15_000 });
	const srcs = await page2.getByTestId('memo').locator('audio').evaluateAll((els) =>
		els.map((e) => (e as HTMLAudioElement).getAttribute('src'))
	);
	for (const src of srcs) {
		expect(src).toBeTruthy();
		const res = await page2.request.get(src!);
		expect(res.ok()).toBeTruthy();
		expect((await res.body()).length).toBeGreaterThan(1000);
	}
});

test('app backgrounded mid-note: text survives', async ({ page, context }) => {
	await login(page);
	const text = 'half-typed thought before a phone call interrupted me';
	await page.getByTestId('note').fill(text);
	// background the app immediately (inside the debounce window)
	await page.evaluate(() => {
		Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
		document.dispatchEvent(new Event('visibilitychange'));
	});
	await page.waitForTimeout(400); // let the IndexedDB write land
	await page.close();

	const page2 = await context.newPage();
	await page2.goto('/');
	await expect(page2.getByTestId('note')).toHaveValue(text, { timeout: 15_000 });
});

test('fulfillment tapped while offline syncs later', async ({ page, context }) => {
	await login(page);
	await context.setOffline(true);
	await page.getByTestId('fulfillment-2').click();
	await expect(page.getByTestId('fulfillment-2')).toHaveAttribute('aria-checked', 'true');
	await expect(page.getByText('Offline', { exact: false })).toBeVisible();
	await context.setOffline(false);
	await page.reload();
	await expect(page.getByTestId('fulfillment-2')).toHaveAttribute('aria-checked', 'true', {
		timeout: 15_000
	});
});
