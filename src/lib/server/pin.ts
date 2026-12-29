import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { and, eq, isNull, lt, ne, sql } from 'drizzle-orm';
import { hash, secret } from './auth';
import type { Db } from './db';
import { sessions, users } from './db/schema';
import { allow } from './limits';

const DAY = 86_400_000;
export const MAX_PIN_ATTEMPTS = 5;
const STALE = 180 * DAY;
export const isStale = (lastActiveAt: Date, now = new Date()) => now.getTime() - lastActiveAt.getTime() > STALE;
// Large, car beaucoup d'abonnés mobiles partagent la même adresse.
const HOURLY_PINS_PER_IP = 100;
const COMMON = new Set(['102030', '112233', '147258', '159753', '258369', '332211', '445566', '789456', '456789', '010203', '242242']);
const derive = promisify(scrypt) as (value: string, salt: Buffer, length: number) => Promise<Buffer>;

/** Codes que l'on essaierait en premier : 111111, 123456, 121212, la fin du numéro… */
export function isWeakPin(pin: string, phone: string): boolean {
	const steps = [...pin].slice(1).map((d, i) => (Number(d) - Number(pin[i]) + 10) % 10);
	return new Set(steps).size === 1 && [0, 1, 9].includes(steps[0]) || /^(\d{2})\1\1$|^(\d{3})\2$/.test(pin) || COMMON.has(pin) || phone.includes(pin);
}

export function validatePin(form: FormData, phone: string): { ok: true; pin: string } | { ok: false; errors: Record<string, string> } {
	const pin = String(form.get('pin') ?? '');
	if (!/^\d{6}$/.test(pin)) return { ok: false, errors: { pin: 'Choisissez 6 chiffres.' } };
	if (isWeakPin(pin, phone)) return { ok: false, errors: { pin: 'Ce code est trop facile à deviner. Choisissez-en un autre.' } };
	if (form.get('pin2') !== pin) return { ok: false, errors: { pin2: 'Les deux codes ne sont pas les mêmes.' } };
	return { ok: true, pin };
}

// Six chiffres se devinent vite : le secret du serveur, absent de la base, entre aussi dans le calcul.
const pepper = (pin: string) => createHmac('sha256', secret()).update(`pin:${pin}`).digest('hex');
async function hashPin(pin: string) {
	const salt = randomBytes(16);
	return `${salt.toString('hex')}$${(await derive(pepper(pin), salt, 32)).toString('hex')}`;
}
async function matches(pin: string, stored: string) {
	const [salt, hash] = stored.split('$');
	return timingSafeEqual(await derive(pepper(pin), Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'));
}

/** Enregistre un nouveau code et déconnecte tous les appareils, sauf celui dont la connexion est donnée. */
export async function setPin(db: Db, userId: string, pin: string, now = new Date(), keep?: string) {
	const pinHash = await hashPin(pin);
	await db.transaction(async (tx) => {
		await tx.update(users).set({ pinHash, pinAttempts: 0, lastActiveAt: now }).where(eq(users.id, userId));
		await tx.delete(sessions).where(and(eq(sessions.userId, userId), keep ? ne(sessions.tokenHash, hash('session', keep)) : undefined));
	});
}

/** Vérifie le code d'une personne. L'essai est compté avant la comparaison, pour que des essais simultanés comptent tous. */
export async function checkPin(db: Db, userId: string, pin: string): Promise<boolean> {
	const [u] = await db
		.update(users)
		.set({ pinAttempts: sql`${users.pinAttempts} + 1` })
		.where(and(eq(users.id, userId), lt(users.pinAttempts, MAX_PIN_ATTEMPTS)))
		.returning({ pinHash: users.pinHash });
	if (!u?.pinHash || !(await matches(pin, u.pinHash))) return false;
	await db.update(users).set({ pinAttempts: 0 }).where(eq(users.id, userId));
	return true;
}

/** « wrong » est volontairement la même réponse pour un numéro inconnu, un mauvais code ou un compte bloqué. */
export async function signInWithPin(
	db: Db, phone: string, pin: string, now = new Date(), ip?: string
): Promise<{ ok: true; userId: string } | { ok: false; reason: 'wrong' | 'stale' | 'busy' }> {
	if (ip && !(await allow(db, `pin:${pepper(ip)}`, HOURLY_PINS_PER_IP, 3_600_000, now))) return { ok: false, reason: 'busy' };
	const [u] = await db
		.select({ id: users.id, pinHash: users.pinHash, lastActiveAt: users.lastActiveAt })
		.from(users)
		.where(and(eq(users.phone, phone), isNull(users.deletedAt)));
	if (!u?.pinHash) {
		await hashPin(pin); // Même durée de réponse que pour un vrai compte.
		return { ok: false, reason: 'wrong' };
	}
	if (!(await checkPin(db, u.id, pin))) return { ok: false, reason: 'wrong' };
	// Après six mois d'absence, le numéro a pu changer de main : il faut le prouver à nouveau.
	if (isStale(u.lastActiveAt, now)) return { ok: false, reason: 'stale' };
	return { ok: true, userId: u.id };
}
