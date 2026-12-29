import { expect, test, type Page } from '@playwright/test';
import { lastCode } from './sms';

const PHONE = '06 700 11 22';
async function signIn(page: Page, pin: string) {
	await page.goto('/connexion?suite=/profil');
	await page.getByLabel('Numéro de téléphone').fill(PHONE);
	await page.getByLabel('Code secret', { exact: true }).fill(pin);
	await page.getByRole('button', { name: 'Se connecter' }).click();
}
async function choose(page: Page, pin: string) {
	await page.getByLabel('Code secret à 6 chiffres').fill(pin);
	await page.getByLabel('Répétez le code secret').fill(pin);
}

test('code secret : se connecter, être bloqué, changer, déconnecter', async ({ page, browser }) => {
	await page.goto('/connexion/numero?suite=/profil');
	await page.getByLabel('Numéro de téléphone').fill(PHONE);
	await page.getByRole('button', { name: 'Recevoir le code par SMS' }).click();
	await expect(page.getByLabel('Code à 6 chiffres')).toBeVisible();
	await page.getByLabel('Code à 6 chiffres').fill(lastCode(PHONE));
	await page.getByRole('button', { name: 'Continuer' }).click();
	await page.getByLabel('Votre nom').fill('Jean-Luc Mbemba');
	await page.getByLabel('Ville').selectOption('Nkayi');
	await page.getByLabel('Quartier').fill('Centre');
	await choose(page, '730184');
	await page.getByLabel("J'ai 18 ans ou plus").check();
	await page.getByRole('button', { name: 'Créer mon compte' }).click();
	await expect(page.getByRole('heading', { name: 'Jean-Luc Mbemba' })).toBeVisible();

	// Un second appareil se connecte sans aucun message.
	const context = await browser.newContext({ baseURL: 'http://localhost:4173' });
	const other = await context.newPage();
	const before = lastCode(PHONE);
	await signIn(other, '730184');
	await expect(other.getByRole('heading', { name: 'Jean-Luc Mbemba' })).toBeVisible();
	expect(lastCode(PHONE)).toBe(before);

	await page.goto('/profil/securite');
	await expect(page.locator('.device')).toHaveCount(2);
	await page.screenshot({ path: 'test-results/ecrans/securite.png', fullPage: true });
	await page.getByRole('button', { name: 'Déconnecter les autres appareils' }).click();
	await expect(page.locator('.device')).toHaveCount(1);
	await other.goto('/profil');
	await expect(other).toHaveURL(/\/connexion/);
	await other.screenshot({ path: 'test-results/ecrans/connexion.png', fullPage: true });

	await page.getByLabel('Code secret actuel').fill('730184');
	await page.getByLabel('Nouveau code secret').fill('640917');
	await page.getByLabel('Répétez le nouveau code').fill('640917');
	await page.getByRole('button', { name: 'Changer mon code' }).click();
	await expect(page.getByRole('status')).toContainText('est changé');

	for (let i = 0; i < 5; i++) {
		const reply = other.waitForResponse((r) => r.request().method() === 'POST');
		await signIn(other, '730184');
		await reply;
		await expect(other.locator('main [role=alert]')).toContainText('incorrect');
	}
	await signIn(other, '640917');
	await expect(other.locator('main [role=alert]')).toContainText('incorrect');
	await other.getByRole('link', { name: 'Code secret oublié' }).click();
	await expect(other.getByRole('heading', { name: 'Code secret oublié' })).toBeVisible();

	// Sans avoir vérifié le numéro, on ne peut pas choisir un nouveau code.
	await other.goto('/connexion/secret');
	await expect(other).toHaveURL(/\/connexion\/numero/);
	await context.close();
});
