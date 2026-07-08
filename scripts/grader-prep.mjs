// Grader-loop artifact builder: drives the REAL app UI with Playwright to
// (1) download the June 2026 export ZIP via the Export screen and unzip it,
// (2) screenshot the year heatmap (light+dark) and key screens.
// Server must be running (scripts/test-server.sh) and scripts/seed.mjs done.
//
// Usage: node scripts/grader-prep.mjs <output-dir>
import { chromium, devices } from '@playwright/test';
import { unzipSync } from 'fflate';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const OUT = process.argv[2];
if (!OUT) throw new Error('usage: node scripts/grader-prep.mjs <output-dir>');
const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:3199';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 14'], isMobile: false });
const page = await ctx.newPage();

// login
await page.goto(`${BASE}/login`);
await page.getByLabel('Password').fill(process.env.APP_PASSWORD ?? 'test-pass');
await page.getByRole('button', { name: 'Log in' }).click();
await page.waitForURL('**/');

// export ZIP for June 2026 via the real UI
await page.goto(`${BASE}/export`);
await page.locator('input[type=date]').first().fill('2026-06-01');
await page.locator('input[type=date]').nth(1).fill('2026-06-30');
const dl = page.waitForEvent('download');
await page.getByTestId('export-run').click();
const download = await dl;
const zipPath = join(OUT, 'export.zip');
writeFileSync(zipPath, readFileSync(await download.path()));
const files = unzipSync(new Uint8Array(readFileSync(zipPath)));
const exDir = join(OUT, 'export-unzipped');
for (const [name, bytes] of Object.entries(files)) {
	const p = join(exDir, name);
	mkdirSync(dirname(p), { recursive: true });
	writeFileSync(p, bytes);
}
console.log(`export: ${Object.keys(files).length} files -> ${exDir}`);

// screenshots
async function shot(url, name, opts = {}) {
	await page.goto(`${BASE}${url}`);
	await page.waitForTimeout(1200);
	if (opts.prep) await opts.prep(page);
	if (opts.element) {
		await page.locator(opts.element).screenshot({ path: join(OUT, `${name}.png`) });
	} else {
		await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: opts.full ?? false });
	}
	console.log(`shot: ${name}.png`);
}
await page.emulateMedia({ colorScheme: 'light' });
await shot('/calendar', 'heatmap-light', { full: true });
// whole-year grid captures: desktop width + uncap the phone content column
await page.setViewportSize({ width: 1100, height: 900 });
const uncap = () => page.addStyleTag({ content: 'main{max-width:none !important}' });
await shot('/calendar', 'heatmap-grid-light', {
	element: '[data-testid=heatmap-grid]',
	prep: uncap
});
await page.emulateMedia({ colorScheme: 'dark' });
await shot('/calendar', 'heatmap-grid-dark', {
	element: '[data-testid=heatmap-grid]',
	prep: uncap
});
await page.setViewportSize(devices['iPhone 14'].viewport);
await shot('/calendar', 'heatmap-dark', { full: true });
await shot('/', 'today-dark');
await shot('/day/2026-06-12', 'day-launchday-dark', { full: true });
await shot('/trends', 'trends-dark', {
	full: true,
	prep: async (p) => p.getByRole('tab', { name: 'Month' }).click().then(() => p.waitForTimeout(900))
});
await shot('/settings', 'settings-dark');
await shot('/export', 'export-dark');
await page.emulateMedia({ colorScheme: 'light' });
await shot('/', 'today-light');

await browser.close();
console.log('grader-prep done');
