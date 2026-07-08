
import { login } from './helpers';
import { test, expect } from './helpers';

test('unauthenticated page is redirected to login', async ({ page }) => {
	await page.goto('/');
	await expect(page).toHaveURL(/\/login$/);
});

test('unauthenticated API gets 401', async ({ request }) => {
	const res = await request.get('/api/day/2025-01-01');
	expect(res.status()).toBe(401);
});

test('wrong password is rejected', async ({ page }) => {
	await page.goto('/login');
	await page.getByLabel('Password').fill('nope');
	await page.getByRole('button', { name: 'Log in' }).click();
	await expect(page.getByRole('alert')).toHaveText(/wrong password/i);
	await expect(page).toHaveURL(/\/login$/);
});

test('correct password logs in and session survives reload', async ({ page }) => {
	await login(page);
	await expect(page.getByRole('radiogroup', { name: 'Fulfillment' })).toBeVisible();
	await page.reload();
	await expect(page.getByRole('radiogroup', { name: 'Fulfillment' })).toBeVisible();
});
