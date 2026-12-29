import { expect, test } from '@playwright/test';
test.use({ contextOptions: { reducedMotion: 'no-preference' } });
test('le logo s’anime une fois à l’ouverture, puis laisse la place', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	const splash = page.locator('.splash');
	await page.goto('/', { waitUntil: 'commit' });
	await expect(splash).toBeVisible();
	await expect(splash).toBeHidden({ timeout: 6000 });
	await expect(page.locator('html')).not.toHaveClass(/lancement/);
	await page.reload({ waitUntil: 'commit' });
	await expect(page.locator('main')).toBeVisible();
	await expect(splash).toBeHidden({ timeout: 1 });
	expect(errors).toEqual([]);
});
test('un toucher passe l’animation sans ouvrir ce qui est derrière', async ({ page }) => {
	await page.goto('/', { waitUntil: 'commit' });
	await expect(page.locator('.splash')).toBeVisible();
	await page.touchscreen.tap(180, 400);
	await expect(page.locator('.splash')).toBeHidden({ timeout: 500 });
	await expect(page).toHaveURL('/');
});
test('sans animation quand le téléphone demande moins de mouvements', async ({ browser }) => {
	const page = await (await browser.newContext({ baseURL: 'http://localhost:4173', reducedMotion: 'reduce' })).newPage();
	await page.goto('/');
	expect(await page.evaluate(() => sessionStorage.getItem('tt-lance'))).toBe('1');
	await expect(page.locator('.splash')).toBeHidden({ timeout: 1 });
});
test('pas deux fois dans l’application Android, qui joue déjà l’animation', async ({ browser }) => {
	const page = await (await browser.newContext({ baseURL: 'http://localhost:4173', userAgent: 'Mozilla/5.0 (Linux; Android 16) Chrome/140 Mobile TTcomApp', reducedMotion: 'no-preference' })).newPage();
	await page.goto('/', { waitUntil: 'commit' });
	await expect(page.locator('main')).toBeVisible();
	await expect(page.locator('.splash')).toBeHidden({ timeout: 1 });
});
