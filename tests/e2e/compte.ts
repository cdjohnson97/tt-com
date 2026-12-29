import { expect, type Page } from '@playwright/test';
import { lastCode } from './sms';
/** Crée un compte et arrive sur la page demandée. */
export async function join(page: Page, phone: string, name: string, city: string, to = '/publier') {
	await page.goto(`/connexion/numero?suite=${to}`);
	await page.getByLabel('Numéro de téléphone').fill(phone);
	await page.getByRole('button', { name: 'Recevoir le code par WhatsApp' }).click();
	await expect(page.getByLabel('Code à 6 chiffres')).toBeVisible();
	await page.getByLabel('Code à 6 chiffres').fill(lastCode(phone));
	await page.getByRole('button', { name: 'Continuer' }).click();
	await page.getByLabel('Votre nom').fill(name);
	await page.getByLabel('Ville').selectOption(city);
	await page.getByLabel('Quartier').fill('Centre');
	await page.getByLabel('Code secret à 6 chiffres').fill('730184');
	await page.getByLabel('Répétez le code secret').fill('730184');
	await page.getByLabel("J'ai 18 ans ou plus").check();
	await page.getByRole('button', { name: 'Créer mon compte' }).click();
	await expect(page).toHaveURL(new RegExp(`${to}$`));
}
/** Contrôle qu'une page tient en largeur et que tout se touche facilement au doigt. */
export async function healthy(page: Page) {
	const problems = await page.evaluate(() => {
		const out: string[] = [];
		if (document.documentElement.scrollWidth > innerWidth) out.push(`débordement : ${document.documentElement.scrollWidth}px`);
		for (const el of document.querySelectorAll<HTMLElement>('a, button, summary, textarea, select, input:not([type=hidden]):not(.sr):not([type=checkbox]):not([type=radio])')) {
			const r = el.getBoundingClientRect();
			if (r.width && r.height < 43.5) out.push(`${Math.round(r.height)}px : ${el.outerHTML.slice(0, 80)}`);
		}
		// Lisibilité : 4,5 pour 1 entre un texte et le fond uni derrière lui (les dégradés sont ignorés).
		const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
		const rgb = (c: string) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); return [...canvas.getImageData(0, 0, 1, 1).data]; };
		const light = (c: number[]) => { const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
		const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		while (words.nextNode()) {
			const el = words.currentNode.parentElement!;
			if (!words.currentNode.textContent!.trim() || el.closest('.brand, .splash, .sr, script, option, :disabled') || !el.checkVisibility()) continue;
			let back: Element | null = el, style = getComputedStyle(el);
			while (back && style.backgroundImage === 'none' && rgb(style.backgroundColor)[3] < 255) { back = back.parentElement; if (back) style = getComputedStyle(back); }
			if (!back || style.backgroundImage !== 'none') continue;
			const [a, b] = [light(rgb(getComputedStyle(el).color)), light(rgb(style.backgroundColor))];
			const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
			if (ratio < 4.5) out.push(`contraste ${ratio.toFixed(1)} : ${words.currentNode.textContent!.trim().slice(0, 40)}`);
		}
		return out;
	});
	expect(problems, page.url()).toEqual([]);
}
