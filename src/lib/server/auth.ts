import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { and, count, desc, eq, gt, isNull, lt, ne, sql } from 'drizzle-orm';
import type { Notice } from '../notices';
import type { Db } from './db';
import { loginCodes, sessions, users, type Channel } from './db/schema';
import { allow } from './limits';
import { addNotices } from './notices';
import { sendCode } from './sms';

const MINUTE = 60_000;
const DAY = 86_400_000;
const CODE_LIFE = 10 * MINUTE;
const MAX_ATTEMPTS = 5;
const DAILY_CODES = 5;
// Large, car beaucoup d'abonnés mobiles partagent la même adresse.
const HOURLY_CODES_PER_IP = 60;
/** Codes envoyés par 24 heures, tous numéros confondus : borne la dépense en cas d'abus. */
export const codesLimit = () => Number(process.env.CODES_PAR_JOUR) || 500;
export const SESSION_LIFE = 90 * DAY;

export function secret(): string {
	const s = process.env.AUTH_SECRET;
	if (s && s.length >= 32) return s;
	if (process.env.NODE_ENV === 'production' && !process.env.TT_LOCAL)
		throw new Error('AUTH_SECRET (32 caractères au moins) est obligatoire en production.');
	return 'secret-local-de-developpement-uniquement';
}
export const hash = (purpose: string, value: string) =>
	createHmac('sha256', secret()).update(`${purpose}:${value}`).digest('hex');
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function requestCode(
	db: Db,
	phone: string,
	now = new Date(),
	ip?: string,
	send: typeof sendCode = sendCode,
	channel: Channel = 'whatsapp'
): Promise<{ ok: true; notices: Notice[] } | { ok: false; reason: 'too_soon' | 'daily_limit' | 'full' }> {
	let total = 0;
	const ipHash = ip ? hash('ip', ip) : null;
	const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
	const refused = await db.transaction(async (tx) => {
		await tx.delete(loginCodes).where(lt(loginCodes.createdAt, new Date(now.getTime() - 30 * DAY)));
		// Une seule demande à la fois par numéro : deux appuis rapides n'envoient pas deux messages.
		await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${phone}))`);
		const recent = await tx
			.select({ createdAt: loginCodes.createdAt })
			.from(loginCodes)
			.where(and(eq(loginCodes.phone, phone), gt(loginCodes.createdAt, new Date(now.getTime() - DAY))))
			.orderBy(desc(loginCodes.createdAt));
		if (recent[0] && now.getTime() - recent[0].createdAt.getTime() < MINUTE) return 'too_soon' as const;
		if (recent.length >= DAILY_CODES) return 'daily_limit' as const;
		if (ipHash) {
			const [{ n }] = await tx
				.select({ n: count() })
				.from(loginCodes)
				.where(and(eq(loginCodes.ipHash, ipHash), gt(loginCodes.createdAt, new Date(now.getTime() - 60 * MINUTE))));
			if (n >= HOURLY_CODES_PER_IP) return 'daily_limit' as const;
		}
		[{ n: total }] = await tx.select({ n: count() }).from(loginCodes).where(gt(loginCodes.createdAt, new Date(now.getTime() - DAY)));
		if (total >= codesLimit()) return 'full' as const;
		await tx.insert(loginCodes).values({ phone, codeHash: hash('code', phone + code), ipHash, channel, createdAt: now });
		return null;
	});
	if (refused) return { ok: false, reason: refused };
	await send(phone, `TT.com : votre code est ${code}. Ne le donnez à personne.`, channel);
	return { ok: true, notices: await alertAdmins(db, total + 1, now) };
}

/** Prévient l'administration une fois par jour, dès 80 % du plafond. */
async function alertAdmins(db: Db, sent: number, now: Date): Promise<Notice[]> {
	if (sent < codesLimit() * 0.8 || !(await allow(db, 'alerte-codes', 1, DAY, now))) return [];
	const admins = await db.select({ id: users.id }).from(users).where(eq(users.role, 'admin'));
	return addNotices(db, admins.map((a) => ({ userId: a.id, kind: 'codes_alert', data: { title: `${sent} sur ${codesLimit()}` } })), now);
}

export async function verifyCode(
	db: Db,
	phone: string,
	code: string,
	now = new Date()
): Promise<{ ok: true; userId: string | null } | { ok: false; reason: 'wrong' | 'expired' | 'too_many' }> {
	const [last] = await db
		.select()
		.from(loginCodes)
		.where(eq(loginCodes.phone, phone))
		.orderBy(desc(loginCodes.createdAt))
		.limit(1);
	if (!last || last.usedAt || now.getTime() - last.createdAt.getTime() > CODE_LIFE)
		return { ok: false, reason: 'expired' };
	// L'essai est compté avant la comparaison, pour que des essais simultanés comptent tous.
	const [counted] = await db
		.update(loginCodes)
		.set({ attempts: sql`${loginCodes.attempts} + 1` })
		.where(and(eq(loginCodes.id, last.id), lt(loginCodes.attempts, MAX_ATTEMPTS)))
		.returning({ id: loginCodes.id });
	if (!counted) return { ok: false, reason: 'too_many' };
	if (!same(last.codeHash, hash('code', phone + code))) return { ok: false, reason: 'wrong' };
	const [used] = await db
		.update(loginCodes)
		.set({ usedAt: now })
		.where(and(eq(loginCodes.id, last.id), isNull(loginCodes.usedAt)))
		.returning({ id: loginCodes.id });
	if (!used) return { ok: false, reason: 'expired' };
	const [user] = await db.select({ id: users.id }).from(users).where(eq(users.phone, phone));
	return { ok: true, userId: user?.id ?? null };
}

export async function createSession(db: Db, userId: string, now = new Date(), device?: string): Promise<string> {
	const token = randomBytes(32).toString('base64url');
	await db.insert(sessions).values({
		tokenHash: hash('session', token),
		userId,
		expiresAt: new Date(now.getTime() + SESSION_LIFE),
		device,
		createdAt: now,
		lastUsedAt: now
	});
	return token;
}

export async function userFromSession(db: Db, token: string, now = new Date()) {
	const [row] = await db
		.select({ user: users, lastUsedAt: sessions.lastUsedAt, adminVerifiedAt: sessions.adminVerifiedAt })
		.from(sessions)
		.innerJoin(users, eq(users.id, sessions.userId))
		.where(and(eq(sessions.tokenHash, hash('session', token)), gt(sessions.expiresAt, now), isNull(users.deletedAt), isNull(users.suspendedAt)));
	if (!row) return null;
	// Une fois par jour, la connexion est prolongée de 90 jours.
	if (now.getTime() - row.lastUsedAt.getTime() > DAY) {
		await db.update(sessions).set({ lastUsedAt: now, expiresAt: new Date(now.getTime() + SESSION_LIFE) }).where(eq(sessions.tokenHash, hash('session', token)));
		await db.update(users).set({ lastActiveAt: now }).where(eq(users.id, row.user.id));
	}
	return { ...row.user, adminVerifiedAt: row.adminVerifiedAt };
}

export type Device = { device: string | null; lastUsedAt: Date; current: boolean };
export async function devicesOf(db: Db, userId: string, token: string, now = new Date()): Promise<Device[]> {
	const rows = await db.select().from(sessions).where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, now))).orderBy(desc(sessions.lastUsedAt));
	return rows
		.map((s) => ({ device: s.device, lastUsedAt: s.lastUsedAt, current: s.tokenHash === hash('session', token) }))
		.sort((a, b) => Number(b.current) - Number(a.current));
}
export async function endOtherSessions(db: Db, userId: string, token: string) {
	await db.delete(sessions).where(and(eq(sessions.userId, userId), ne(sessions.tokenHash, hash('session', token))));
}

export async function endSession(db: Db, token: string) {
	await db.delete(sessions).where(eq(sessions.tokenHash, hash('session', token)));
}

/** Preuve signée, valable 30 minutes, que ce téléphone vient d'être vérifié. */
export function signVerifiedPhone(phone: string, now = new Date()): string {
	const body = `${phone}.${now.getTime() + 30 * MINUTE}`;
	return `${body}.${hash('signup', body)}`;
}
export function readVerifiedPhone(value: string | undefined, now = new Date()): string | null {
	const [phone, until, sig] = (value ?? '').split('.');
	if (!phone || !until || !sig || !same(sig, hash('signup', `${phone}.${until}`))) return null;
	return Number(until) > now.getTime() ? phone : null;
}

/** Uniquement une page de TT.com, jamais un autre site. */
export function safeReturn(path: string | null | undefined): string {
	return path && /^\/(?![/\\])[^\\\r\n]*$/.test(path) ? path : '/';
}
