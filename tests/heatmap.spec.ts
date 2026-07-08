
import { login, apiLogin, sendOps, fulfillmentOp } from './helpers';
import { test, expect } from './helpers';

// Bar item 3: the year is legible at a glance. Seeds 2024 with an obvious
// narrative (bad winter, great summer) and screenshots light+dark for the
// fresh-context glance grader.
test('heatmap renders a legible year and links to days', async ({ page, request }) => {
	test.setTimeout(120_000);
	await apiLogin(request);

	const ops = [];
	for (let m = 0; m < 12; m++) {
		// winter ≈ -2/-1, spring rising, summer +2, autumn easing off
		const base = [-2, -2, -1, 0, 1, 2, 2, 2, 1, 0, -1, -1][m];
		for (let d = 1; d <= 28; d++) {
			if ((m * 31 + d) % 5 === 0) continue; // some unlogged days
			const day = `2024-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
			const wobble = ((d * 13) % 3) - 1;
			const v = Math.max(-2, Math.min(2, base + wobble));
			ops.push(fulfillmentOp(day, v, `${day}T20:00:00.000Z`));
		}
	}
	await sendOps(request, ops);

	await login(page);
	await page.goto('/calendar');
	await page.getByRole('button', { name: 'Previous year' }).click();
	await page.getByRole('button', { name: 'Previous year' }).click(); // 2024
	await expect(page.getByTestId('year-stats')).toContainText('days logged', {
		timeout: 15_000
	});

	// A great summer day and an awful winter day render with the right scale ends.
	const jan = page.locator('[data-day="2024-01-03"]');
	const jul = page.locator('[data-day="2024-07-03"]');
	await expect(jan).toHaveAttribute('aria-label', /Awful|Rough/);
	await expect(jul).toHaveAttribute('aria-label', /Great|Good/);

	// Tap-through to the day view.
	await jul.click();
	await expect(page).toHaveURL(/\/day\/2024-07-03$/);

	// Screenshots for the glance grader (light + dark).
	await page.goto('/calendar');
	await page.getByRole('button', { name: 'Previous year' }).click();
	await page.getByRole('button', { name: 'Previous year' }).click();
	await page.waitForTimeout(800);
	await page.screenshot({ path: 'test-results/heatmap-light.png', fullPage: true });
	// whole-year grid capture: desktop width + uncap the phone content column
	await page.setViewportSize({ width: 1100, height: 900 });
	await page.addStyleTag({ content: 'main{max-width:none !important}' });
	await page
		.getByTestId('heatmap-grid')
		.screenshot({ path: 'test-results/heatmap-grid-light.png' });
	await page.emulateMedia({ colorScheme: 'dark' });
	await page.waitForTimeout(300);
	await page
		.getByTestId('heatmap-grid')
		.screenshot({ path: 'test-results/heatmap-grid-dark.png' });
});
