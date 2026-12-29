import { expect, test, type Page } from '@playwright/test';
import { healthy } from './compte';
import { lastCode } from './sms';

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/ecrans/${name}.png` });

test('s’inscrire, publier, retrouver puis fermer une offre', async ({ page, browser }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));

	await page.goto('/');
	await expect(page.getByText('Aucune offre ici pour le moment')).toBeVisible();
	await healthy(page);

	await page.getByRole('link', { name: 'Publier', exact: true }).click();
	await healthy(page);
	await page.getByRole('link', { name: 'Créer un compte' }).click();
	await expect(page.getByRole('heading', { name: 'Entrez votre numéro' })).toBeVisible();
	await page.getByLabel('Numéro de téléphone').fill('123');
	await page.getByRole('button', { name: 'Recevoir le code par WhatsApp' }).click();
	await expect(page.locator('main [role=alert]')).toContainText('9 chiffres');
	await page.getByLabel('Numéro de téléphone').fill('06 612 45 89');
	await page.getByRole('button', { name: 'Recevoir le code par WhatsApp' }).click();
	await expect(page.getByText('+242 06 612 45 89')).toBeVisible();
	await healthy(page);
	await expect(page.getByText('votre code est')).toHaveCount(0);
	await page.getByLabel('Code à 6 chiffres').fill(lastCode('06 612 45 89'));
	await page.getByRole('button', { name: 'Continuer' }).click();

	await page.getByLabel('Votre nom').fill('Grace Moukoko');
	await page.getByLabel('Quartier').fill('Bacongo');
	await healthy(page);
	await page.getByRole('button', { name: 'Créer mon compte' }).click();
	await expect(page.locator('main [role=alert]').filter({ hasText: '18 ans' })).toBeVisible();
	await expect(page.getByLabel('Votre nom')).toHaveValue('Grace Moukoko');
	await page.getByLabel("J'ai 18 ans ou plus").check();
	await page.getByLabel('Code secret à 6 chiffres').fill('123456');
	await page.getByRole('button', { name: 'Créer mon compte' }).click();
	await expect(page.locator('main [role=alert]').filter({ hasText: 'trop facile' })).toBeVisible();
	await page.getByLabel('Code secret à 6 chiffres').fill('730184');
	await page.getByLabel('Répétez le code secret').fill('730184');
	await page.getByRole('button', { name: 'Créer mon compte' }).click();

	await expect(page).toHaveURL(/\/publier$/);
	await expect(page.getByLabel('Quartier')).toHaveValue('Bacongo');
	await healthy(page);
	await shot(page, 'publier');
	await page.getByText("Je cherche quelqu'un").click();
	await page.getByLabel("Titre de l'offre").fill('Ménage appartement 3 pièces');
	await page.getByLabel('Description courte').fill('Trois pièces à nettoyer samedi matin.');
	await page.getByRole('button', { name: "Publier l'offre" }).click();
	await expect(page.locator('main [role=alert]')).toContainText('Indiquez un prix');
	await expect(page.getByLabel("Titre de l'offre")).toHaveValue('Ménage appartement 3 pièces');
	await page.reload();
	await expect(page.getByLabel("Titre de l'offre")).toHaveValue('Ménage appartement 3 pièces');
	await page.getByLabel('Prix en FCFA').fill('6 000');
	await page.getByRole('button', { name: "Publier l'offre" }).click();
	await expect(page.getByText('Votre offre est en ligne')).toBeVisible();
	await expect(page.getByText(/6\s000\sFCFA/)).toBeVisible();
	await healthy(page);
	const offerUrl = page.url().split('?')[0];

	const other = await browser.newPage({ baseURL: 'http://localhost:4173', viewport: { width: 360, height: 740 } });
	await other.goto('/');
	await expect(other.getByText('Ménage appartement 3 pièces')).toBeVisible();
	await shot(other, 'accueil');
	await other.getByRole('searchbox').fill('menage');
	await other.getByRole('button', { name: 'Rechercher' }).click();
	await expect(other.getByRole('status')).toContainText('1 résultat');
	await healthy(other);
	await shot(other, 'recherche');
	await other.getByText('Ménage appartement 3 pièces').click();
	await expect(other.getByText('Grace Moukoko')).toBeVisible();
	await expect(other).toHaveTitle('Ménage appartement 3 pièces · TT.com');
	expect(await other.content()).not.toContain('612 45 89');
	expect(await other.content()).not.toContain('066124589');
	await shot(other, 'detail');
	await other.goto(`${offerUrl}/modifier`);
	await expect(other).toHaveURL(/\/connexion/);

	await page.goto('/profil');
	await healthy(page);
	await shot(page, 'profil');
	await page.goto('/profil/offres');
	await healthy(page);
	await page.getByRole('button', { name: 'Fermer' }).click();
	await expect(page.getByText('Fermée')).toBeVisible();
	await other.goto('/');
	await expect(other.getByText('Aucune offre ici pour le moment')).toBeVisible();

	await page.goto('/profil');
	await page.getByRole('button', { name: 'Se déconnecter' }).click();
	await expect(page).toHaveURL('/');
	await page.goto('/profil');
	await expect(page).toHaveURL(/\/connexion/);
	expect(errors).toEqual([]);
});
