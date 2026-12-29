import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { and, eq, isNull, lt, or } from 'drizzle-orm';
import { stepAt, toBase32, totpCode } from '../totp';
import { hash, secret } from './auth';
import type { Db } from './db';
import { sessions, users } from './db/schema';
import { allow } from './limits';
import { checkPin } from './pin';
import { Refused } from './refused';

const HOUR = 3_600_000;
export const ADMIN_LIFE = 12 * HOUR;
const cipherKey = () => Buffer.from(hkdfSync('sha256', secret(), '', 'totp', 32));
/** Chiffré pour une seule personne : copier cette valeur sur un autre compte ne marche pas. */
export function seal(userId: string, text: string): string {
	const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', cipherKey(), iv).setAAD(Buffer.from(userId));
	return Buffer.concat([iv, c.update(text, 'utf8'), c.final(), c.getAuthTag()]).toString('base64url');
}
export function unseal(userId: string, sealed: string): string | null {
	try {
		const b = Buffer.from(sealed, 'base64url');
		const d = createDecipheriv('aes-256-gcm', cipherKey(), b.subarray(0, 12)).setAAD(Buffer.from(userId));
		d.setAuthTag(b.subarray(-16));
		return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString('utf8');
	} catch {
		return null;
	}
}

/** Une clé neuve à enregistrer dans l'application d'authentification. Rien n'est gardé avant la première vérification. */
export function newKey(userId: string, now = new Date()) {
	const key = toBase32(randomBytes(20));
	return { key, sealed: seal(userId, `${now.getTime() + 0.5 * HOUR}.${key}`), uri: `otpauth://totp/TT.com:Administration?secret=${key}&issuer=TT.com` };
}

/** Le code du moment, avec 30 secondes de tolérance. Rend son numéro d'ordre, pour ne jamais accepter deux fois le même. */
function matchingStep(key: string, code: string, now: Date): number | null {
	const at = stepAt(now);
	return [at, at - 1, at + 1].find((s) => timingSafeEqual(Buffer.from(totpCode(key, s)), Buffer.from(code))) ?? null;
}

/** Ouvre l'administration sur cette connexion pour 12 heures. */
export async function verifyAdmin(db: Db, userId: string, token: string, form: FormData, now = new Date()) {
	const code = String(form.get('code') ?? '').replace(/\s/g, '');
	if (!/^\d{6}$/.test(code)) throw new Refused("Tapez les 6 chiffres affichés par l'application d'authentification.");
	if (!(await allow(db, `admin:${userId}`, 10, HOUR / 4, now))) throw new Refused("Trop d'essais. Réessayez dans 15 minutes.");
	const [u] = await db.select({ stored: users.totpSecret }).from(users).where(eq(users.id, userId));
	const wrong = new Refused("Ce code n'est pas le bon. Attendez le suivant, puis réessayez.");
	if (u?.stored) {
		const key = unseal(userId, u.stored);
		if (!key) throw new Refused("La clé enregistrée n'est plus lisible : AUTH_SECRET a changé. Voir le mode d'emploi.");
		const step = matchingStep(key, code, now);
		if (step === null) throw wrong;
		const [fresh] = await db.update(users).set({ totpStep: step }).where(and(eq(users.id, userId), or(isNull(users.totpStep), lt(users.totpStep, step)))).returning({ id: users.id });
		if (!fresh) throw new Refused('Ce code a déjà servi. Attendez le suivant.');
	} else {
		const [until, key] = (unseal(userId, String(form.get('cle') ?? '')) ?? '').split('.');
		if (!key || Number(until) < now.getTime()) throw new Refused('Cette page a expiré. Rechargez-la pour obtenir une nouvelle clé.');
		const step = matchingStep(key, code, now);
		if (step === null) throw wrong;
		if (!(await checkPin(db, userId, String(form.get('pin') ?? '')))) throw new Refused("Ce n'est pas votre code secret TT.com.");
		const [saved] = await db.update(users).set({ totpSecret: seal(userId, key), totpStep: step }).where(and(eq(users.id, userId), isNull(users.totpSecret))).returning({ id: users.id });
		if (!saved) throw new Refused('Une application est déjà enregistrée. Rechargez la page.');
	}
	await openAdmin(db, token, now);
}
export const openAdmin = (db: Db, token: string, now = new Date()) => db.update(sessions).set({ adminVerifiedAt: now }).where(eq(sessions.tokenHash, hash('session', token)));
export const adminVerified = (at: Date | null, now = new Date()) => !!at && now.getTime() - at.getTime() < ADMIN_LIFE;
