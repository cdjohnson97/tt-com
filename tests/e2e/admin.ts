import { expect, type Page } from '@playwright/test';
import { stepAt, totpCode } from '../../src/lib/totp';
/** Enregistre l'application d'authentification et ouvre l'administration. Rend la clé. */
export async function unlock(page: Page): Promise<string> {
	await page.goto('/admin');
	await expect(page).toHaveURL(/\/admin\/verification$/);
	const key = (await page.locator('.key').innerText()).replace(/\s/g, '');
	await page.getByLabel("Code de l'application").fill(totpCode(key, stepAt(new Date())));
	await page.getByLabel('Votre code secret TT.com').fill('730184');
	await page.getByRole('button', { name: 'Protéger et ouvrir' }).click();
	await expect(page.getByRole('link', { name: /Signalements/ })).toBeVisible();
	return key;
}
