import { expect, test } from '@playwright/test';
const theme = (page: import('@playwright/test').Page) => page.locator('html').getAttribute('data-theme');
test('le bouton change le thème, et le choix est gardé', async ({ browser }) => {
	const page = await (await browser.newContext({ baseURL: 'http://localhost:4173', colorScheme: 'light' })).newPage();
	const errors: string[] = [];
	page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
	await page.goto('/');
	expect(await theme(page)).toBe('light');
	const button = page.getByRole('switch', { name: 'Thème sombre' }).filter({ visible: true });
	await button.click();
	await expect(button).toBeChecked();
	expect(await theme(page)).toBe('dark');
	await page.goto('/recherche');
	expect(await theme(page)).toBe('dark');
	await page.goto('/');
	await button.click();
	await page.reload();
	expect(await theme(page)).toBe('light');
	expect(errors).toEqual([]);
});
test('sans choix, le site suit le réglage de l’appareil', async ({ browser }) => {
	const page = await (await browser.newContext({ baseURL: 'http://localhost:4173', colorScheme: 'dark' })).newPage();
	await page.goto('/');
	expect(await theme(page)).toBe('dark');
	await page.emulateMedia({ colorScheme: 'light' });
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});
