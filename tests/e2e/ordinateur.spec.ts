import { expect, test } from '@playwright/test';

// Aucun compte ici : ce test ne change rien et peut tourner en même temps que les autres.
for (const [width, desktop] of [[320, false], [768, false], [900, true], [1280, true], [1920, true]] as const) {
	test(`mise en page à ${width} px`, async ({ browser }) => {
		const context = await browser.newContext({ baseURL: 'http://localhost:4173', viewport: { width, height: 900 }, isMobile: false, hasTouch: false });
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('pageerror', (e) => errors.push(e.message));
		for (const path of ['/', '/recherche', '/categories', '/lieu', '/messages', '/commerces', '/mon-commerce', '/connexion']) {
			await page.goto(path);
			expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
			await expect(page.getByRole('navigation', { name: 'Menu principal' })).toBeVisible({ visible: desktop });
			await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible({ visible: !desktop && path !== '/connexion' });
			await expect(page.getByRole('heading', { level: 1 }).filter({ visible: true })).toHaveCount(1);
			await page.screenshot({ path: `test-results/ecrans/${width}${path.replace('/', '-')}.png` });
		}
		await page.goto('/recherche');
		await expect(page.getByLabel('Prix maximum en FCFA')).toBeVisible({ visible: desktop });
		expect(errors).toEqual([]);
		await context.close();
	});
}
