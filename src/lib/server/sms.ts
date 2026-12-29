import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Channel } from './db/schema';
import { screenCodes } from './trial';

/** Derniers messages, gardés seulement en développement ou sur un site d'essai sans fournisseur. */
const store = globalThis as unknown as { ttInbox?: Map<string, string> };
export const devInbox = (store.ttInbox ??= new Map());

const live = () => process.env.NODE_ENV === 'production' && !process.env.TT_LOCAL;
const whatsapp = () => {
	const { WHATSAPP_URL: url, WHATSAPP_TOKEN: token, WHATSAPP_TEMPLATE: template } = process.env;
	return url && token && template ? { url, token, template } : null;
};
/** Le code s'affiche dans la page, faute de fournisseur. */
export const onScreen = () => live() && screenCodes() && !whatsapp();
/** Les moyens proposés à l'écran. Aucun fournisseur SMS n'est encore choisi pour le Congo. */
export const channels = (): Channel[] => (live() ? (whatsapp() || onScreen() ? ['whatsapp'] : []) : ['whatsapp', 'sms']);

/** Modèle « authentification » de WhatsApp : le code va dans le texte et dans le bouton « Copier le code ». */
async function sendWhatsApp(to: string, text: string, { url, token, template }: NonNullable<ReturnType<typeof whatsapp>>) {
	const parameters = [{ type: 'text', text: text.match(/\d{6}/)![0] }];
	const answer = await fetch(url, {
		method: 'POST',
		headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
		body: JSON.stringify({
			messaging_product: 'whatsapp', recipient_type: 'individual', to: to.replace('+', ''), type: 'template',
			template: { name: template, language: { code: 'fr' }, components: [{ type: 'body', parameters }, { type: 'button', sub_type: 'url', index: '0', parameters }] }
		}),
		signal: AbortSignal.timeout(10_000)
	});
	// Ni le code ni le numéro ne vont dans les journaux.
	if (!answer.ok) throw new Error(`WhatsApp a refusé l'envoi (${answer.status}).`);
}

export async function sendCode(to: string, text: string, channel: Channel): Promise<void> {
	const account = whatsapp();
	if (channel === 'whatsapp' && account) return sendWhatsApp(to, text, account);
	if (onScreen()) return void devInbox.set(to, text);
	if (live()) throw new Error("Aucun fournisseur n'est configuré pour ce moyen d'envoi.");
	const file = process.env.TT_SMS_FILE;
	if (file) {
		mkdirSync(dirname(file), { recursive: true });
		appendFileSync(file, `${to} ${text}\n`);
	}
	if (process.env.NODE_ENV === 'development') devInbox.set(to, text);
	console.log(`[${channel} vers ${to}] ${text}`);
}
