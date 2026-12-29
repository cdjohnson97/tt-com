import { expect, test } from '@playwright/test';
import { healthy, join } from './compte';

const shot = (name: string) => ({ path: `test-results/ecrans/${name}.png` });

test('postuler, discuter en direct, choisir, bloquer', async ({ page: grace, browser }) => {
	const errors: string[] = [];
	const open = async (phone: boolean) => (await browser.newContext({ baseURL: 'http://localhost:4173', viewport: { width: 360, height: 740 }, locale: 'fr-FR', isMobile: phone, hasTouch: phone })).newPage();
	// Patrick a un clavier : chez lui, Entrée envoie le message.
	const patrick = await open(false), chancelvie = await open(true);
	for (const p of [grace, patrick, chancelvie]) p.on('pageerror', (e) => errors.push(e.message));

	await join(grace, '06 811 00 01', 'Grace Moukoko', 'Ouesso');
	await grace.getByText("Je cherche quelqu'un").click();
	await grace.getByLabel("Titre de l'offre").fill('Réparer un robinet');
	await grace.getByLabel('Description courte').fill('Le robinet de la cuisine fuit.');
	await grace.getByLabel('Prix en FCFA').fill('7000');
	await grace.getByRole('button', { name: "Publier l'offre" }).click();
	await expect(grace.getByText('Votre offre est en ligne')).toBeVisible();
	const offer = new URL(grace.url()).pathname;

	// Sans compte, « Postuler » passe par l'inscription puis revient à la candidature.
	await patrick.goto(offer);
	await healthy(patrick);
	await patrick.screenshot(shot('detail-postuler'));
	await patrick.getByRole('link', { name: 'Postuler' }).click();
	await expect(patrick).toHaveURL(/\/connexion/);
	await join(patrick, '06 811 00 02', 'Patrick Ngoma', 'Ouesso', `${offer}/postuler`);
	await patrick.getByRole('button', { name: 'Envoyer ma candidature' }).click();
	await expect(patrick.locator('main [role=alert]')).toContainText('Écrivez votre message');
	await healthy(patrick);
	await patrick.getByLabel('Votre message').fill('Bonjour, je suis plombier et libre demain.');
	await patrick.screenshot(shot('postuler'));
	await patrick.getByRole('button', { name: 'Envoyer ma candidature' }).click();
	await expect(patrick).toHaveURL(/\/messages\//);
	await expect(patrick.getByRole('log')).toContainText('libre demain');

	await join(chancelvie, '06 811 00 03', 'Chancelvie Bakala', 'Ouesso', `${offer}/contacter`);
	await chancelvie.getByLabel('Votre message').fill('Le robinet est de quelle marque ?');
	await chancelvie.getByRole('button', { name: 'Envoyer' }).click();
	await expect(chancelvie.getByRole('log')).toContainText('quelle marque');
	const herTalk = new URL(chancelvie.url()).pathname;
	expect((await patrick.request.get(herTalk)).status()).toBe(404);
	expect((await patrick.request.get(`${herTalk}/flux`)).status()).toBe(404);
	await chancelvie.goto(`${offer}/postuler`);
	await chancelvie.getByLabel('Votre message').fill('Je peux aussi le faire.');
	await chancelvie.getByRole('button', { name: 'Envoyer ma candidature' }).click();
	await expect(chancelvie).toHaveURL(herTalk);

	// L'auteure voit les pastilles, l'avis et les deux candidats.
	await grace.goto('/');
	await expect(grace.locator('.bottomnav .badge')).toContainText('2');
	await expect(grace.locator('.head .bell .badge')).toContainText('2');
	await healthy(grace);
	await grace.screenshot({ ...shot('accueil-commerces'), fullPage: true });
	await grace.locator('.head .bell').click();
	await expect(grace.getByText('Patrick Ngoma a postulé')).toBeVisible();
	await healthy(grace);
	await grace.goto('/messages');
	await healthy(grace);
	await grace.screenshot(shot('messages'));
	await grace.getByRole('link', { name: /Patrick Ngoma/ }).click();
	await expect(grace.getByRole('log')).toContainText('libre demain');
	await healthy(grace);

	// En direct, dans les deux sens, sans recharger.
	await patrick.reload();
	await grace.getByLabel('Votre message').fill('Parfait, 9 heures ?');
	await grace.getByRole('button', { name: 'Envoyer' }).click();
	await expect(patrick.getByRole('log')).toContainText('Parfait, 9 heures ?', { timeout: 4000 });
	await patrick.getByLabel('Votre message').fill('Oui, à demain.');
	await patrick.getByLabel('Votre message').press('Enter');
	await expect(grace.getByRole('log')).toContainText('Oui, à demain.', { timeout: 4000 });
	await grace.screenshot(shot('discussion'));

	// Une coupure garde le message, et « Réessayer » ne l'envoie qu'une fois.
	await patrick.context().setOffline(true);
	await patrick.getByLabel('Votre message').fill('Je prends ma caisse à outils.');
	await patrick.getByRole('button', { name: 'Envoyer' }).click();
	await expect(patrick.getByRole('button', { name: /Réessayer/ })).toBeVisible();
	await patrick.context().setOffline(false);
	await patrick.getByRole('button', { name: /Réessayer/ }).click();
	await expect(grace.getByText('Je prends ma caisse à outils.')).toHaveCount(1, { timeout: 10_000 });
	await patrick.reload();
	await expect(patrick.getByRole('log').getByText('Je prends ma caisse à outils.')).toHaveCount(1);

	await grace.goto(`${offer}/candidats`);
	expect((await patrick.goto(`${offer}/candidats`))?.status()).toBe(403);
	const card = grace.locator('article', { hasText: 'Patrick Ngoma' });
	await card.getByText('Choisir', { exact: true }).click();
	await healthy(grace);
	await grace.screenshot(shot('candidats'));
	await card.getByRole('button', { name: 'Confirmer mon choix' }).click();
	await expect(card.getByText('Choisie')).toBeVisible();
	await expect(grace.getByText('Votre offre est pourvue')).toBeVisible();
	await patrick.goto('/profil/candidatures');
	await expect(patrick.getByText('Choisie')).toBeVisible();
	await healthy(patrick);
	await chancelvie.goto('/notifications');
	await expect(chancelvie.getByText("n'est pas retenue")).toBeVisible();

	await grace.goto(herTalk);
	await grace.getByText('Bloquer cette personne').click();
	await grace.getByRole('button', { name: 'Bloquer', exact: true }).click();
	await expect(grace.getByText('Vous avez bloqué cette personne.')).toBeVisible();
	await chancelvie.goto(herTalk);
	await expect(chancelvie.getByText('Vous ne pouvez plus écrire')).toBeVisible();

	// Sur ordinateur, la liste et la discussion sont côte à côte.
	await patrick.setViewportSize({ width: 1280, height: 800 });
	await patrick.goto('/messages');
	await patrick.getByRole('link', { name: /Grace Moukoko/ }).click();
	await expect(patrick.locator('.talk-layout aside')).toBeVisible();
	await expect(patrick.getByLabel('Votre message')).toBeInViewport();
	await patrick.screenshot(shot('discussion-ordinateur'));
	expect(errors).toEqual([]);
});
