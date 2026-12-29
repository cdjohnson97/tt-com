import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { drawQr } from '../../src/lib/qr';
import { unlock } from './admin';
import { film, noCamera } from './camera';
import { healthy, join } from './compte';

const shot = (name: string) => ({ path: `test-results/ecrans/${name}.png`, fullPage: true });

test('une fiche, un partenariat, un prix réservé, un code et le bilan', async ({ page: grace, browser }) => {
	test.setTimeout(120_000);
	const errors: string[] = [];
	const open = async () => (await browser.newContext({ baseURL: 'http://localhost:4173', viewport: { width: 360, height: 740 }, locale: 'fr-FR', isMobile: true, hasTouch: true })).newPage();
	const chance = await open(), patrick = await open();
	for (const p of [grace, chance, patrick]) p.on('pageerror', (e) => errors.push(e.message));
	const see = async (p: Page, name: string) => { await healthy(p); await p.screenshot(shot(name)); };

	// La fiche : une erreur garde ce qui est tapé, puis elle attend la validation.
	await grace.goto('/mon-commerce');
	await see(grace, 'commerce-invitation');
	await join(grace, '06 822 00 02', 'Grace Moukoko', 'Owando', '/mon-commerce/fiche');
	await grace.getByLabel('Nom du commerce').fill('Salon Belle Vue');
	await grace.getByLabel('Catégorie').selectOption('salon');
	await grace.getByLabel('Présentation').fill('Tresses et coupes, avec ou sans rendez-vous.');
	await grace.getByLabel('Lundi, ouverture').fill('08:00');
	await grace.getByRole('button', { name: 'Continuer' }).click();
	await expect(grace.getByText('Pour chaque jour ouvert')).toBeVisible();
	await expect(grace.getByLabel('Nom du commerce')).toHaveValue('Salon Belle Vue');
	await grace.getByLabel('Lundi, fermeture').fill('19:00');
	await grace.getByRole('button', { name: 'Copier lundi' }).click();
	await expect(grace.getByLabel('Dimanche, fermeture')).toHaveValue('19:00');
	await grace.getByLabel('Service 1').fill('Tresses simples');
	await grace.getByLabel('Prix 1 en FCFA').fill('5 000');
	await grace.getByRole('button', { name: 'Ajouter un prix' }).click();
	await grace.getByLabel('Service 2').fill('Coupe');
	await grace.getByLabel('Prix 2 en FCFA').fill('2000');
	await see(grace, 'commerce-fiche-formulaire');
	await grace.getByRole('button', { name: 'Continuer' }).click();
	await expect(grace.getByText('Votre fiche est enregistrée')).toBeVisible();
	const picture = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#7b4fa0' } }).jpeg().toBuffer();
	await grace.locator('input[type=file]').setInputFiles({ name: 'salon.jpg', mimeType: 'image/jpeg', buffer: picture });
	await expect(grace.getByText('1 sur 5')).toBeVisible();
	await see(grace, 'commerce-photos');
	// Une photo retirée ne reste pas lisible par son ancienne adresse.
	const old = (await grace.locator('.photo-grid img').getAttribute('src'))!;
	expect((await grace.request.get(old)).status()).toBe(200);
	await grace.getByRole('button', { name: 'Retirer la photo 1' }).click();
	await expect(grace.getByText('0 sur 5')).toBeVisible();
	expect((await grace.request.get(old)).status()).toBe(404);
	await grace.locator('input[type=file]').setInputFiles({ name: 'salon.jpg', mimeType: 'image/jpeg', buffer: picture });
	await expect(grace.getByText('1 sur 5')).toBeVisible();
	await grace.getByRole('link', { name: 'Terminer' }).click();
	await expect(grace.getByText('attend la validation')).toBeVisible();
	const shop = (await grace.getByRole('link', { name: 'Voir ma fiche' }).getAttribute('href'))!;
	const id = shop.split('/').pop()!;

	// Personne d'autre ne la voit, et l'administration n'existe pas pour un compte ordinaire.
	expect((await patrick.goto(shop))!.status()).toBe(404);
	expect((await grace.goto('/admin'))!.status()).toBe(404);
	expect((await grace.goto(`/admin/commerces/${id}`))!.status()).toBe(404);

	await join(chance, '06 822 00 01', 'Chance Admin', 'Owando', '/profil');
	await expect(chance.getByRole('link', { name: /Administration/ })).toBeVisible();
	await unlock(chance);
	await chance.getByRole('link', { name: /Commerces et partenaires/ }).click();
	await expect(chance.getByRole('heading', { name: /À vérifier/ })).toBeVisible();
	await see(chance, 'admin-liste');
	await chance.getByRole('link', { name: /Salon Belle Vue/ }).click();
	await expect(chance).toHaveURL(new RegExp(`/admin/commerces/${id}$`));
	await expect(chance.getByRole('button', { name: 'Valider la fiche' })).toBeVisible();
	await see(chance, 'admin-fiche');
	await chance.getByText('Demander une correction').click();
	const refuse = chance.locator('form', { has: chance.getByRole('button', { name: 'Refuser la fiche' }) });
	await refuse.getByLabel('Raison').fill('Précisez votre quartier.');
	await refuse.getByRole('button', { name: 'Refuser la fiche' }).click();
	await expect(chance.getByText('Raison donnée')).toBeVisible();
	await grace.goto('/mon-commerce');
	await expect(grace.getByText('Précisez votre quartier.')).toBeVisible();
	await grace.getByRole('link', { name: 'Corriger ma fiche' }).click();
	await expect(grace.getByLabel('Service 2')).toHaveValue('Coupe');
	await grace.getByLabel('Quartier').fill('Linnengue');
	await grace.getByRole('button', { name: 'Renvoyer ma fiche' }).click();
	await expect(grace.getByText('attend la validation')).toBeVisible();

	await chance.reload();
	await chance.getByRole('button', { name: 'Valider la fiche' }).click();
	await expect(chance.getByRole('heading', { name: 'Partenariat' })).toBeVisible();
	await grace.goto('/mon-commerce/promos');
	await expect(grace.getByText('Réservé aux partenaires')).toBeVisible();
	await chance.getByLabel('Montant reçu en FCFA').fill('15000');
	await chance.getByLabel('Référence du paiement').fill('ESSAI-1');
	await chance.getByRole('button', { name: 'Activer', exact: true }).click();
	await expect(chance.getByText('Arrêter ce partenariat')).toBeVisible();
	await see(chance, 'admin-partenaire');

	// Le prix réservé.
	await grace.reload();
	await grace.getByLabel('Service ou produit').fill('Tresses simples');
	await grace.getByLabel('Prix habituel en FCFA').fill('5000');
	await grace.getByLabel('Prix TT.com en FCFA').fill('6000');
	await grace.getByLabel('Dernier jour').fill(new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10));
	await grace.getByRole('button', { name: 'Publier ce prix' }).click();
	await expect(grace.getByText('doit être plus bas')).toBeVisible();
	await grace.getByLabel('Prix TT.com en FCFA').fill('3500');
	await grace.getByRole('button', { name: 'Publier ce prix' }).click();
	await expect(grace.getByText('Votre prix est en ligne')).toBeVisible();
	await see(grace, 'commerce-promos');

	// Patrick le trouve, obtient un code et le relit sans connexion.
	await join(patrick, '06 822 00 03', 'Patrick Ngoma', 'Owando', '/recherche');
	await patrick.goto('/recherche?q=coiffeur');
	await expect(patrick.getByRole('link', { name: /Salon Belle Vue/ })).toContainText('Partenaire');
	await see(patrick, 'recherche-commerce');
	await patrick.goto('/');
	await expect(patrick.getByRole('link', { name: /Tresses simples/ })).toBeVisible();
	await see(patrick, 'accueil-promos');
	await patrick.goto('/commerces');
	await see(patrick, 'commerces');
	const counted = patrick.waitForResponse((r) => r.url().endsWith('/vue'));
	await patrick.goto(shop);
	expect((await counted).status()).toBe(204);
	await see(patrick, 'commerce-fiche');
	await patrick.getByRole('link', { name: /Tresses simples/ }).click();
	await expect(patrick.getByText('Vous économisez')).toBeVisible();
	await see(patrick, 'promo');
	await patrick.getByRole('button', { name: 'Obtenir ce prix' }).click();
	await expect(patrick).toHaveURL(/\/profil\/codes$/);
	const code = (await patrick.locator('.ticket-code').innerText()).trim();
	expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
	await see(patrick, 'mes-codes');
	await patrick.evaluate(async () => { await navigator.serviceWorker.ready; });
	await patrick.reload();
	await patrick.context().setOffline(true);
	await patrick.goto('/profil/codes').catch(() => {});
	await expect(patrick.getByText('Vous êtes hors connexion')).toBeVisible();
	await expect(patrick.getByText(code)).toBeVisible();
	await expect(patrick.getByRole('img', { name: 'QR code à faire scanner' })).toBeVisible();
	await patrick.screenshot(shot('codes-hors-connexion'));
	await patrick.context().setOffline(false);

	await patrick.goto(`${shop}/contacter`);
	await patrick.getByLabel('Votre message').fill('Bonjour, de la place samedi ?');
	await patrick.getByRole('button', { name: 'Envoyer' }).click();
	await expect(patrick.getByRole('log')).toContainText('de la place samedi');
	await expect(patrick.getByRole('link', { name: /Salon Belle Vue/ })).toBeVisible();
	await see(patrick, 'discussion-commerce');

	// Au salon : voir le prix, confirmer, et le code ne sert plus.
	await grace.goto('/mon-commerce/code');
	await grace.getByLabel('Code du client').fill('ZZZZZZ');
	await grace.getByRole('button', { name: 'Vérifier le code' }).click();
	await expect(grace.getByText("Ce code n'existe pas")).toBeVisible();
	await grace.getByLabel('Code du client').fill(code.toLowerCase());
	await grace.getByRole('button', { name: 'Vérifier le code' }).click();
	await expect(grace.getByText('Code valable')).toBeVisible();
	await see(grace, 'code-valable');
	await grace.getByRole('button', { name: 'Annuler' }).click();

	// Sans appareil photo, on peut encore taper le code. Un QR code venu d'ailleurs est refusé.
	const scan = () => grace.getByRole('button', { name: 'Scanner le QR code' }).click();
	await noCamera(grace);
	await scan();
	await expect(grace.getByText("L'appareil photo est bloqué")).toBeVisible();
	await film(grace, { size: 29, path: '' });
	await scan();
	await expect(grace.getByText('Placez le QR code du client')).toBeVisible();
	await see(grace, 'code-scan');
	await grace.getByRole('button', { name: 'Annuler' }).click();
	await film(grace, drawQr('https://exemple.com', 'Q', 4));
	await scan();
	await expect(grace.getByText('ne vient pas de TT.com')).toBeVisible();

	// Patrick montre son QR code : dès le scan, il sert et disparaît de son écran.
	await patrick.goto('/profil/codes');
	const ticket = patrick.locator('.ticket-qr');
	await expect(ticket).toBeVisible();
	const qr = { size: Number((await ticket.getAttribute('viewBox'))!.split(' ')[2]), path: (await ticket.locator('path').getAttribute('d'))! };
	await film(grace, qr);
	await scan();
	await expect(grace.getByText('Code accepté')).toBeVisible();
	await see(grace, 'code-utilise');
	await expect(patrick.getByText('Code accepté chez Salon Belle Vue')).toBeVisible();
	await expect(ticket).toHaveCount(0);
	await see(patrick, 'code-accepte-client');
	await grace.getByRole('button', { name: 'Scanner un autre client' }).click();
	await expect(grace.getByText('déjà été utilisé le')).toBeVisible();
	await see(grace, 'code-deja-utilise');

	// Le bilan compte chacun de ces gestes.
	await grace.goto('/mon-commerce');
	await expect(grace.locator('.figures dd')).toHaveText(['1', '1', '1', '1']);
	await see(grace, 'mon-commerce');

	// À la déconnexion, le téléphone oublie les codes.
	await patrick.goto('/profil');
	await see(patrick, 'profil');
	await patrick.getByRole('button', { name: 'Se déconnecter' }).click();
	await expect.poll(() => patrick.evaluate(() => localStorage.getItem('tt-codes'))).toBeNull();
	expect(errors).toEqual([]);
});
