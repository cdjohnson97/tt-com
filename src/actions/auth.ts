'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import type { FormState } from '@/lib/form-state';
import { normalizePhone } from '@/lib/phone';
import { endOtherSessions, endSession, readVerifiedPhone, requestCode, safeReturn, signVerifiedPhone, verifyCode } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { checkPin, isStale, setPin, signInWithPin, validatePin } from '@/lib/server/pin';
import { clientIp, cookie, openSession, requireUser } from '@/lib/server/session';
import { suspensionOf } from '@/lib/server/suspension';
import { deliver } from '@/lib/server/push';
import { channels } from '@/lib/server/sms';
import { tidyPhotos } from '@/lib/server/tidy';
import { createUser, deleteAccount, userByPhone, validateProfile } from '@/lib/server/users';

const next = (form: FormData) => safeReturn(String(form.get('suite') ?? ''));
const channel = (form: FormData) => (form.get('moyen') === 'sms' && channels().includes('sms') ? 'sms' : 'whatsapp');
/** Demande un code et prévient l'administration si le plafond approche. Une panne d'envoi devient un message clair. */
async function send(phone: string, form: FormData) {
	const db = await getDb();
	try {
		const sent = await requestCode(db, phone, new Date(), await clientIp(), undefined, channel(form));
		if (sent.ok) after(() => deliver(db, sent.notices));
		return sent.ok ? ('ok' as const) : sent.reason;
	} catch (e) {
		console.error('Code non envoyé :', (e as Error).message);
		return 'failed' as const;
	}
}
const NOT_SENT = {
	too_soon: 'Attendez une minute avant de demander un autre code.',
	daily_limit: 'Trop de codes demandés. Réessayez demain.',
	full: 'Beaucoup de personnes se connectent en ce moment. Réessayez plus tard, ou connectez-vous avec votre code secret.',
	failed: "Le code n'a pas pu partir. Réessayez dans une minute."
};
const BAD_PHONE = 'Vérifiez le numéro : 9 chiffres, par exemple 06 612 45 89.';

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
	const phone = normalizePhone(String(form.get('phone') ?? ''));
	if (!phone) return { errors: { phone: BAD_PHONE } };
	const pin = String(form.get('pin') ?? '');
	if (!/^\d{6}$/.test(pin)) return { errors: { pin: 'Le code secret contient 6 chiffres.' } };
	const db = await getDb();
	const result = await signInWithPin(db, phone, pin, new Date(), await clientIp());
	if (result.ok) {
		const suspended = await suspensionOf(db, result.userId);
		if (suspended) return { errors: { form: suspended } };
		await openSession(result.userId);
		redirect(next(form));
	}
	return {
		errors: {
			form: {
				wrong: 'Numéro ou code secret incorrect. Après 5 erreurs, il faut choisir un nouveau code avec « Code secret oublié ».',
				stale: 'Vous n’êtes pas venu depuis longtemps. Touchez « Code secret oublié » pour confirmer votre numéro.',
				busy: 'Trop d’essais. Réessayez dans une heure.'
			}[result.reason]
		}
	};
}

export async function askCode(_: FormState, form: FormData): Promise<FormState> {
	const phone = normalizePhone(String(form.get('phone') ?? ''));
	if (!phone) return { errors: { phone: BAD_PHONE } };
	const sent = await send(phone, form);
	// « too_soon » : un code vient de partir, on va le saisir.
	if (sent !== 'ok' && sent !== 'too_soon') return { errors: { phone: NOT_SENT[sent] } };
	(await cookies()).set('numero', phone, cookie(900));
	redirect(`/connexion/code?suite=${encodeURIComponent(next(form))}`);
}

export async function resendCode(_: FormState, form: FormData): Promise<FormState> {
	const phone = (await cookies()).get('numero')?.value;
	if (!phone) redirect('/connexion/numero');
	const sent = await send(phone, form);
	if (sent === 'ok') return { info: `Nouveau code envoyé par ${channel(form) === 'sms' ? 'SMS' : 'WhatsApp'}.` };
	return { errors: { code: NOT_SENT[sent] } };
}

const MESSAGES = {
	wrong: "Ce code n'est pas le bon.",
	expired: "Ce code n'est plus valable. Demandez-en un nouveau.",
	too_many: "Trop d'essais. Demandez un nouveau code."
};

/** Le code reçu prouve le numéro. La connexion ne s'ouvre qu'une fois le code secret choisi. */
export async function checkCode(_: FormState, form: FormData): Promise<FormState> {
	const jar = await cookies();
	const phone = jar.get('numero')?.value;
	if (!phone) redirect('/connexion/numero');
	const code = String(form.get('code') ?? '').replace(/\s/g, '');
	if (!/^\d{6}$/.test(code)) return { errors: { code: 'Le code contient 6 chiffres.' } };
	const db = await getDb();
	const result = await verifyCode(db, phone, code);
	if (!result.ok) return { errors: { code: MESSAGES[result.reason] } };
	const suspended = result.userId && (await suspensionOf(db, result.userId));
	if (suspended) return { errors: { code: suspended } };
	jar.delete('numero');
	jar.set('preuve', signVerifiedPhone(phone), cookie(1800));
	redirect(`${result.userId ? '/connexion/secret' : '/inscription'}?suite=${encodeURIComponent(next(form))}`);
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
	const jar = await cookies();
	const phone = readVerifiedPhone(jar.get('preuve')?.value);
	if (!phone) redirect('/connexion/numero');
	const profile = validateProfile(form);
	const secret = validatePin(form, phone);
	const errors: Record<string, string> = { ...(!profile.ok && profile.errors), ...(!secret.ok && secret.errors) };
	if (form.get('adult') !== 'on') errors.adult = 'TT.com est réservé aux personnes de 18 ans et plus.';
	if (!profile.ok || !secret.ok || errors.adult) return { errors };
	const db = await getDb();
	// Un numéro qui a déjà un compte passe par la page qui protège ce compte, jamais par l'inscription.
	if (await userByPhone(db, phone)) redirect(`/connexion/secret?suite=${encodeURIComponent(next(form))}`);
	const id = await createUser(db, phone, profile.value);
	await setPin(db, id, secret.pin);
	jar.delete('preuve');
	await openSession(id);
	redirect(next(form));
}

export async function choosePin(_: FormState, form: FormData): Promise<FormState> {
	const jar = await cookies();
	const phone = readVerifiedPhone(jar.get('preuve')?.value);
	const db = await getDb();
	const user = phone && (await userByPhone(db, phone));
	if (!phone || !user) redirect('/connexion/numero');
	const secret = validatePin(form, phone);
	if (!secret.ok) return { errors: secret.errors };
	const suspended = await suspensionOf(db, user.id);
	if (suspended) return { errors: { form: suspended } };
	// Compte endormi : avoir le numéro ne suffit plus, il a pu changer de main.
	if (isStale(user.lastActiveAt) && !(await checkPin(db, user.id, String(form.get('ancien') ?? '')))) return { errors: { ancien: "Ce n'est pas l'ancien code. Après 5 erreurs, il faut créer un nouveau compte." } };
	await setPin(db, user.id, secret.pin);
	jar.delete('preuve');
	await openSession(user.id);
	redirect(next(form));
}

/** Le numéro a changé de main : l'ancien compte est supprimé, puis la personne crée le sien. */
export async function startOver(_: FormState, form: FormData): Promise<FormState> {
	const phone = readVerifiedPhone((await cookies()).get('preuve')?.value);
	const db = await getDb();
	const user = phone && (await userByPhone(db, phone));
	if (!phone || !user) redirect('/connexion/numero');
	if (user.role === 'admin' || (await suspensionOf(db, user.id))) return { errors: { form: 'Ce compte ne peut pas être remplacé ici.' } };
	const notices = await tidyPhotos(db, user.id, () => deleteAccount(db, user.id));
	after(() => deliver(db, notices));
	redirect(`/inscription?suite=${encodeURIComponent(next(form))}`);
}

export async function changePin(_: FormState, form: FormData): Promise<FormState> {
	const me = await requireUser('/profil/securite');
	const secret = validatePin(form, me.phone ?? '');
	if (!secret.ok) return { errors: secret.errors };
	const db = await getDb();
	if (!(await checkPin(db, me.id, String(form.get('actuel') ?? ''))))
		return { errors: { actuel: 'Ce n’est pas votre code actuel. Après 5 erreurs, déconnectez-vous et touchez « Code secret oublié ».' } };
	await setPin(db, me.id, secret.pin, new Date(), (await cookies()).get('session')?.value);
	redirect('/profil/securite?change=1');
}

export async function signOutOthers() {
	const me = await requireUser('/profil/securite');
	const token = (await cookies()).get('session')?.value;
	if (token) await endOtherSessions(await getDb(), me.id, token);
	redirect('/profil/securite');
}

export async function signOut() {
	const jar = await cookies();
	const token = jar.get('session')?.value;
	if (token) await endSession(await getDb(), token);
	jar.delete('session');
	redirect('/');
}
