import { cookies, headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { normalizePhone } from '../phone';
import { setRole } from './admin';
import { createSession, userFromSession } from './auth';
import { getDb } from './db';
import { defaultCity, isCity } from './lists';
import { adminVerified } from './totp';
import { screenCodes } from './trial';

/** Cookies illisibles par le code de la page ; envoyés seulement en HTTPS une fois en ligne. */
export const cookie = (maxAge: number) => ({
	path: '/',
	httpOnly: true,
	sameSite: 'lax' as const,
	secure: process.env.NODE_ENV === 'production' && !process.env.TT_LOCAL,
	maxAge
});

export const getMe = cache(async () => {
	const token = (await cookies()).get('session')?.value;
	return token ? userFromSession(await getDb(), token) : null;
});

const trial = () => process.env.NODE_ENV === 'development';
/**
 * La personne connectée si son numéro est dans ADMIN_PHONES, même sans double vérification.
 * Retirer un numéro de la liste retire aussi le rôle. En développement, un bouton du profil donne le rôle.
 */
export const getCandidate = cache(async () => {
	const me = await getMe();
	if (!me?.phone) return null;
	// Codes à l'écran : un numéro ne prouve rien, personne n'administre.
	const listed = !screenCodes() && (process.env.ADMIN_PHONES ?? '').split(',').map((p) => normalizePhone(p.trim())).includes(me.phone);
	const allowed = listed || (trial() && me.role === 'admin');
	if (allowed !== (me.role === 'admin')) await setRole(await getDb(), me.id, allowed ? 'admin' : 'user');
	return allowed ? me : null;
});
/** La même personne, une fois la double vérification faite sur cet appareil. */
export const getAdmin = cache(async () => {
	const me = await getCandidate();
	return me && adminVerified(me.adminVerifiedAt) ? me : null;
});
/** Pour les autres comptes, l'administration n'existe pas. */
export async function requireAdmin() {
	const me = await getAdmin();
	if (me) return me;
	if (await getCandidate()) redirect('/admin/verification');
	notFound();
}

export async function requireUser(returnTo: string) {
	const me = await getMe();
	if (!me) redirect(`/connexion?suite=${encodeURIComponent(returnTo)}`);
	return me;
}

export const getPlace = cache(async (): Promise<{ city: string; district: string }> => {
	await getDb();
	const [city, district = ''] = ((await cookies()).get('lieu')?.value ?? '').split('|');
	if (isCity(city)) return { city, district: district.slice(0, 60) };
	const me = await getMe();
	return me ? { city: me.city, district: me.district } : { city: defaultCity(), district: '' };
});

/** Vrai dans l'application Android : inutile d'y proposer de la télécharger. */
export const inApp = async () => /TTcomApp/.test((await headers()).get('user-agent') ?? '');

/** Nom simple de l'appareil : « Android, Chrome ». */
export function deviceName(agent: string): string {
	const find = (list: [RegExp, string][]) => list.find(([re]) => re.test(agent))?.[1];
	const system = find([[/Android/, 'Android'], [/iPhone|iPad/, 'iPhone ou iPad'], [/Windows/, 'Windows'], [/Mac OS/, 'Mac'], [/Linux/, 'Linux']]);
	const browser = find([[/Edg/, 'Edge'], [/OPR|Opera/, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']]);
	return [system, browser].filter(Boolean).join(', ') || 'Appareil inconnu';
}

export async function openSession(userId: string) {
	const jar = await cookies();
	const device = deviceName((await headers()).get('user-agent') ?? '');
	// Le cookie dure plus longtemps que la connexion : c'est la base qui décide des 90 jours.
	jar.set('session', await createSession(await getDb(), userId, new Date(), device), cookie(400 * 86_400));
	jar.delete('lieu');
}

/** Adresse du visiteur, lue seulement si l'hébergeur dit dans quel en-tête la trouver. */
export async function clientIp(): Promise<string | undefined> {
	const name = process.env.ADDRESS_HEADER;
	return name ? (await headers()).get(name)?.split(',').at(-1)?.trim() || undefined : undefined;
}

export const isId = (s: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);
