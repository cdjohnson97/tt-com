import { expect, test, type Page } from '@playwright/test';
import { stepAt, totpCode } from '../../src/lib/totp';
import { signVerifiedPhone } from '../../src/lib/server/auth';
import { unlock } from './admin';
import { healthy, join } from './compte';

const see = async (p: Page, name: string) => { await healthy(p); await p.screenshot({ path: `test-results/ecrans/${name}.png`, fullPage: true }); };

test('signaler, lire, retirer, suspendre, rétablir et changer les listes', async ({ page: grace, browser }) => {
	test.setTimeout(120_000);
	const errors: string[] = [];
	const open = async () => (await browser.newContext({ baseURL: 'http://localhost:4173', viewport: { width: 360, height: 740 }, locale: 'fr-FR', isMobile: true, hasTouch: true })).newPage();
	const boss = await open(), patrick = await open();
	for (const p of [grace, boss, patrick]) p.on('pageerror', (e) => errors.push(e.message));

	// Grace publie une offre douteuse, Patrick lui écrit.
	await join(grace, '06 833 00 02', 'Grace Douteuse', 'Oyo', '/publier');
	await grace.getByText("Je cherche quelqu'un").click();
	await grace.getByLabel("Titre de l'offre").fill('Gardien de nuit bien payé');
	await grace.getByLabel('Prix en FCFA').fill('90000');
	await grace.getByLabel('Description courte').fill("Envoyez 5 000 F d'abord pour réserver la place.");
	await grace.getByRole('button', { name: /Publier/ }).click();
	await expect(grace.getByText('en ligne pour 30 jours')).toBeVisible();
	const offer = new URL(grace.url()).pathname;
	await expect(grace.getByRole('link', { name: 'Signaler cette offre' })).toHaveCount(0);

	await join(patrick, '06 833 00 03', 'Patrick Ngoma', 'Oyo', '/recherche');
	await patrick.goto(offer);
	await patrick.getByRole('link', { name: 'Signaler cette offre' }).click();
	await expect(patrick.getByRole('button', { name: 'Envoyer le signalement' })).toBeVisible();
	await patrick.getByRole('button', { name: 'Envoyer le signalement' }).click();
	await expect(patrick.getByText('Choisissez une raison')).toBeVisible();
	await patrick.getByLabel(/Arnaque/).check();
	await patrick.getByLabel(/Précisions/).fill("Elle demande de l'argent avant.");
	await see(patrick, 'signaler');
	await patrick.getByRole('button', { name: 'Envoyer le signalement' }).click();
	await expect(patrick.getByText('votre signalement est envoyé')).toBeVisible();
	await see(patrick, 'signaler-merci');
	await patrick.goto(`${offer}/contacter`);
	await patrick.getByLabel('Votre message').fill('Pourquoi payer avant ?');
	await patrick.getByRole('button', { name: 'Envoyer' }).click();
	await expect(patrick.getByRole('log')).toContainText('Pourquoi payer avant');
	const talk = new URL(patrick.url()).pathname.split('/').pop()!;
	await patrick.goto(`/signaler/discussion/${talk}`);
	await patrick.getByLabel(/Insultes/).check();
	await patrick.getByRole('button', { name: 'Envoyer le signalement' }).click();
	await expect(patrick.getByText('votre signalement est envoyé')).toBeVisible();

	// L'administration n'existe pas pour les autres, et demande un second code à la bonne personne.
	for (const path of ['', '/verification', '/signalements', '/comptes', '/listes', '/journal']) expect((await patrick.goto(`/admin${path}`))!.status(), path).toBe(404);
	await join(boss, '06 833 00 01', 'Responsable TT', 'Oyo', '/profil');
	await boss.goto('/admin/comptes');
	await expect(boss).toHaveURL(/\/admin\/verification$/);
	await see(boss, 'admin-verification');
	const key = await unlock(boss);
	await see(boss, 'admin-accueil');
	const again = await open();
	await again.goto('/connexion?suite=/admin');
	await again.getByLabel('Numéro de téléphone').fill('06 833 00 01');
	await again.getByLabel('Code secret', { exact: true }).fill('730184');
	await again.getByRole('button', { name: 'Se connecter' }).click();
	await expect(again.getByText('reste ouverte 12 heures')).toBeVisible();
	await expect(again.locator('.key')).toHaveCount(0);
	const right = totpCode(key, stepAt(new Date()) + 1);
	await again.getByLabel("Code de l'application").fill(right === '000000' ? '111111' : '000000');
	await again.getByRole('button', { name: "Ouvrir l'administration" }).click();
	await expect(again.getByText("n'est pas le bon")).toBeVisible();

	// Retirer l'offre signalée.
	await boss.getByRole('link', { name: /Signalements/ }).click();
	await expect(boss.getByRole('link', { name: /Gardien de nuit/ })).toBeVisible();
	await see(boss, 'admin-signalements');
	await boss.getByRole('link', { name: /Gardien de nuit/ }).click();
	await expect(boss.getByText("Elle demande de l'argent avant.")).toBeVisible();
	await see(boss, 'admin-signalement');
	await boss.getByText("Retirer l'offre").click();
	const remove = boss.locator('form', { has: boss.getByRole('button', { name: 'Retirer', exact: true }) });
	await remove.getByRole('button').click();
	await expect(remove.getByText('raison claire')).toBeVisible();
	await remove.getByLabel(/Raison/).fill("Demande d'argent d'avance.");
	await remove.getByRole('button').click();
	await expect(boss).toHaveURL(/\/admin\/signalements$/);
	expect((await patrick.goto(offer))!.status()).toBe(404);
	await patrick.goto('/notifications');
	await expect(patrick.getByText('a été examiné')).toBeVisible();
	await grace.goto('/notifications');
	await expect(grace.getByText(/retirée par TT.com. Raison\s: Demande d'argent/)).toBeVisible();

	// Lire la discussion signalée, puis suspendre.
	await boss.getByRole('link', { name: /Grace Douteuse/ }).click();
	await expect(boss.getByText('Pourquoi payer avant ?')).toBeVisible();
	await see(boss, 'admin-discussion');
	await boss.getByText('Suspendre Grace Douteuse').click();
	const stop = boss.locator('form', { has: boss.getByRole('button', { name: 'Suspendre ce compte' }) });
	await stop.getByLabel(/Raison/).fill('Arnaques répétées.');
	await stop.getByRole('button').click();
	await expect(boss.getByText('Aucun signalement à traiter')).toBeVisible();
	await grace.goto('/profil');
	await expect(grace).toHaveURL(/\/connexion/);
	await grace.getByLabel('Numéro de téléphone').fill('06 833 00 02');
	await grace.getByLabel('Code secret', { exact: true }).fill('730184');
	await grace.getByRole('button', { name: 'Se connecter' }).click();
	await expect(grace.getByText('Arnaques répétées.')).toBeVisible();
	await see(grace, 'compte-suspendu');
	await patrick.goto(`/messages/${talk}`);
	await expect(patrick.getByText('est suspendu')).toBeVisible();

	// Rétablir depuis la page des comptes.
	await boss.goto('/admin/comptes?q=068330002');
	await see(boss, 'admin-comptes');
	await boss.getByRole('link', { name: /Grace Douteuse/ }).click();
	await expect(boss.getByRole('button', { name: 'Rétablir ce compte' })).toBeVisible();
	await see(boss, 'admin-compte');
	await boss.getByRole('button', { name: 'Rétablir ce compte' }).click();
	await expect(boss.getByText('Suspendre ce compte')).toBeVisible();

	// Une ville et une catégorie ajoutées sont proposées aussitôt.
	await boss.goto('/admin/listes');
	await see(boss, 'admin-listes');
	await boss.getByText('Ajouter une ville').click();
	const city = boss.locator('form', { has: boss.getByRole('button', { name: 'Ajouter cette ville' }) });
	await city.getByLabel('Nom de la ville').fill('Loango');
	await city.getByLabel(/Quartiers/).fill('Plage\nCentre');
	await city.getByRole('button').click();
	await expect(boss.locator('summary', { hasText: 'Loango' })).toBeVisible();
	await boss.getByText('Ajouter une catégorie').click();
	const kind = boss.locator('form', { has: boss.getByRole('button', { name: 'Ajouter cette catégorie' }) });
	await kind.getByLabel('Nom', { exact: true }).fill('Jardinage');
	await kind.getByRole('button').click();
	await expect(boss.locator('summary', { hasText: 'Jardinage' })).toBeVisible();
	await patrick.goto('/lieu');
	await patrick.getByLabel('Ville').selectOption('Loango');
	await patrick.getByRole('button', { name: 'Voir les offres' }).click();
	await expect(patrick).not.toHaveURL(/\/lieu/);
	await patrick.goto('/recherche');
	await expect(patrick.getByRole('main').getByRole('status')).toContainText('à Loango');
	await patrick.goto('/categories');
	await expect(patrick.getByRole('link', { name: 'Jardinage' })).toBeVisible();

	await boss.goto('/admin/journal');
	for (const line of ['offre retirée', 'compte suspendu', 'compte rétabli', 'ville ajoutée', 'catégorie ajoutée', 'discussion signalée lue']) await expect(boss.getByText(line, { exact: true }).first()).toBeVisible();
	await see(boss, 'admin-journal');
	expect(errors).toEqual([]);
});

test('un numéro qui a déjà un compte : le reprendre ou repartir de zéro', async ({ page, browser, request }) => {
	await join(page, '06 833 00 05', 'Ancienne Personne', 'Impfondo', '/profil');
	// Même preuve signée que celle posée après un code reçu, pour ne pas attendre une minute entre deux codes.
	const context = await browser.newContext({ baseURL: 'http://localhost:4173', viewport: { width: 360, height: 740 }, locale: 'fr-FR' });
	await context.addCookies([{ name: 'preuve', value: encodeURIComponent(signVerifiedPhone('+242068330005')), url: 'http://localhost:4173' }]);
	const other = await context.newPage();
	await other.goto('/connexion/secret?suite=/profil');
	await expect(other.getByText('Bonjour Ancienne Personne')).toBeVisible();
	await see(other, 'numero-deja-pris');
	// Passer par l'inscription ne permet pas de reprendre le compte sans le voir.
	await other.goto('/inscription?suite=/profil');
	await other.getByLabel('Votre nom').fill('Intrus');
	await other.getByLabel('Quartier').fill('Centre');
	await other.getByLabel('Code secret à 6 chiffres').fill('640917');
	await other.getByLabel('Répétez le code secret').fill('640917');
	await other.getByLabel("J'ai 18 ans ou plus").check();
	await other.getByRole('button', { name: 'Créer mon compte' }).click();
	await expect(other).toHaveURL(/\/connexion\/secret/);
	await other.getByText("Ce n'est pas mon compte").click();
	await other.getByRole('button', { name: 'Supprimer et créer mon compte' }).click();
	await expect(other).toHaveURL(/\/inscription/);
	await see(other, 'inscription');
	await page.goto('/profil');
	await expect(page).toHaveURL(/\/connexion/);

	for (const [path, status] of [['/sante', 200], ['/regles', 200], ['/confidentialite', 200], ['/.well-known/assetlinks.json', 404]] as const) expect((await request.get(path)).status(), path).toBe(status);
	await page.goto('/regles');
	await see(page, 'regles');
	await page.goto('/confidentialite');
	await see(page, 'confidentialite');
});
