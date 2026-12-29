import { expect, test } from '@playwright/test';
import { healthy } from './compte';
test('télécharger l’application Android depuis l’accueil', async ({ page }) => {
	await page.goto('/');
	await healthy(page);
	await page.getByRole('main').getByRole('link', { name: 'Télécharger' }).click();
	await expect(page.getByRole('heading', { name: 'Application Android', level: 1 })).toBeVisible();
	await healthy(page);
	const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: "Télécharger l'application" }).click()]);
	expect(file.suggestedFilename()).toBe('TT.com.apk');
	const answer = await page.request.head('/tt-com.apk');
	expect(answer.headers()['content-type']).toBe('application/vnd.android.package-archive');
});
test('l’application ne propose pas de se télécharger elle-même', async ({ browser }) => {
	const page = await (await browser.newContext({ baseURL: 'http://localhost:4173', userAgent: 'Mozilla/5.0 (Linux; Android 16) Chrome/140 Mobile TTcomApp' })).newPage();
	await page.goto('/');
	await expect(page.locator('a[href="/application"]')).toHaveCount(0);
	await page.goto('/application');
	await expect(page.getByText("Vous utilisez déjà l'application.")).toBeVisible();
});
