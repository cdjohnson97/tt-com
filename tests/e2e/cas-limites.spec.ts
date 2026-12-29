import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { join } from './compte';

test('photo, modification, accès interdit et hors connexion', async ({ page, browser }) => {
	await join(page, '05 511 22 33', 'Patrick Ngoma', 'Dolisie');
	await page.getByLabel("Titre de l'offre").fill('Réparation de prise');
	await page.getByLabel('Prix de départ en FCFA').fill('15000');
	await page.getByLabel('Description courte').fill('Je répare vos prises et disjoncteurs.');
	await page.locator('input[type=file]').setInputFiles({ name: 'faux.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('pas une image') });
	await page.getByRole('button', { name: "Publier l'offre" }).click();
	await expect(page.locator('main [role=alert]')).toContainText("n'est pas une photo lisible");
	await expect(page.getByLabel("Titre de l'offre")).toHaveValue('Réparation de prise');
	const jpg = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#865300' } }).jpeg().toBuffer();
	await page.locator('input[type=file]').setInputFiles({ name: 'prise.jpg', mimeType: 'image/jpeg', buffer: jpg });
	await page.getByRole('button', { name: "Publier l'offre" }).click();
	await expect(page.getByText('Votre offre est en ligne')).toBeVisible();
	const photo = page.locator('main img.photo');
	await expect(photo).toBeVisible();
	expect(await photo.evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth))).toBe(1080);
	const url = page.url().split('?')[0];

	await page.getByRole('link', { name: 'Modifier mon offre' }).click();
	await page.getByLabel('Prix de départ en FCFA').fill('12000');
	await page.getByRole('button', { name: 'Enregistrer' }).click();
	await expect(page.getByText(/12\s000\sFCFA/)).toBeVisible();
	await expect(photo).toBeVisible();

	const other = await browser.newPage({ baseURL: 'http://localhost:4173' });
	await join(other, '06 999 88 77', 'Chancelvie Bakala', 'Dolisie');
	expect((await other.goto(`${url}/modifier`))?.status()).toBe(403);
	expect((await other.goto('/offres/nimporte'))?.status()).toBe(404);

	await page.goto('/');
	await page.evaluate(() => navigator.serviceWorker.ready);
	await page.reload();
	await page.context().setOffline(true);
	await page.goto('/profil');
	await expect(page.getByText('Vous êtes hors connexion')).toBeVisible();
	await page.context().setOffline(false);
	await page.getByRole('link', { name: 'Réessayer' }).click();
	await expect(page.getByRole('heading', { name: 'Patrick Ngoma' })).toBeVisible();
});
