import { randomInt } from 'node:crypto';
import { and, asc, count, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import { clock, longDay } from '../format';
import type { Notice } from '../notices';
import { currentPartnership, isPartner, readPrice } from './businesses';
import type { Db } from './db';
import { businesses, promoCodes, promotions } from './db/schema';
import { notSuspended, whole } from './db/whole';
import { examplesOn } from './examples';
import { allow } from './limits';
import { addNotices } from './notices';
import { Refused } from './refused';

const DAY = 86_400_000;
const CODE_LIFE = 7 * DAY;
// Sans 0 ni O, sans 1 ni I : on les confond en lisant un code à voix haute.
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
export const readCode = (raw: unknown) => String(raw ?? '').toUpperCase().replace(/[\s-]/g, '');

export type PromoInput = { service: string; normalPrice: number; ttPrice: number; conditions: string | null; maxCodes: number | null; endsAt: Date };
export function validatePromo(form: FormData, now = new Date()): { ok: true; value: PromoInput } | { ok: false; errors: Record<string, string> } {
	const line = (k: string) => String(form.get(k) ?? '').trim().replace(/\s+/g, ' ');
	const errors: Record<string, string> = {};
	const service = line('service'), conditions = line('conditions'), max = line('maxCodes'), day = line('endsOn');
	const normalPrice = readPrice(form.get('normalPrice')), ttPrice = readPrice(form.get('ttPrice')), maxCodes = max ? readPrice(max) : null;
	const endsAt = new Date(`${day}T23:59:59+01:00`);
	if (service.length < 3 || service.length > 80) errors.service = 'Indiquez le service (3 à 80 caractères).';
	if (!normalPrice) errors.normalPrice = 'Indiquez votre prix habituel en FCFA.';
	if (!ttPrice) errors.ttPrice = 'Indiquez le prix réservé à TT.com.';
	else if (normalPrice && ttPrice >= normalPrice) errors.ttPrice = 'Le prix TT.com doit être plus bas que votre prix habituel.';
	if (!/^\d{4}-\d\d-\d\d$/.test(day) || Number.isNaN(endsAt.getTime()) || endsAt <= now) errors.endsOn = 'Choisissez une date de fin à venir.';
	else if (endsAt.getTime() > now.getTime() + 90 * DAY) errors.endsOn = 'Une promo dure 90 jours au maximum.';
	if (conditions.length > 200) errors.conditions = 'Les conditions sont trop longues (200 caractères au maximum).';
	if (max && !maxCodes) errors.maxCodes = 'Indiquez un nombre, ou laissez vide.';
	if (Object.keys(errors).length) return { ok: false, errors };
	return { ok: true, value: { service, normalPrice: normalPrice!, ttPrice: ttPrice!, conditions: conditions || null, maxCodes, endsAt } };
}

export async function createPromo(db: Db, ownerId: string, v: PromoInput, now = new Date()): Promise<string> {
	return db.transaction(async (tx) => {
		const [b] = await tx.select().from(businesses).where(eq(businesses.ownerId, ownerId)).for('update');
		if (!b || b.status !== 'approved' || !(await currentPartnership(tx, b.id, now))) throw new Refused('Les prix réservés à TT.com sont ouverts aux commerces partenaires.');
		const [{ n }] = await tx.select({ n: count() }).from(promotions).where(and(eq(promotions.businessId, b.id), eq(promotions.status, 'active'), gt(promotions.endsAt, now)));
		if (n >= 20) throw new Refused('Vous avez déjà 20 promos en cours. Arrêtez-en une pour en créer une autre.');
		return (await tx.insert(promotions).values({ ...v, businessId: b.id, createdAt: now }).returning({ id: promotions.id }))[0].id;
	});
}
export async function stopPromo(db: Db, ownerId: string, promoId: string) {
	await db.update(promotions).set({ status: 'stopped' }).where(and(eq(promotions.id, promoId), eq(promotions.status, 'active'), inArray(promotions.businessId, db.select({ id: businesses.id }).from(businesses).where(eq(businesses.ownerId, ownerId)))));
}

const given = whole(sql<number>`(select count(*)::int from ${promoCodes} where ${promoCodes.promotionId} = ${promotions.id})`);
const spent = whole(sql<number>`(select count(*)::int from ${promoCodes} where ${promoCodes.promotionId} = ${promotions.id} and ${promoCodes.usedAt} is not null)`);
export const promosOf = (db: Db, businessId: string) => db.select({ promo: promotions, given, spent }).from(promotions).where(eq(promotions.businessId, businessId)).orderBy(desc(promotions.createdAt)).limit(100);

const available = (now: Date) => and(eq(promotions.status, 'active'), gt(promotions.endsAt, now), sql`(${promotions.maxCodes} is null or ${given} < ${promotions.maxCodes})`, eq(businesses.status, 'approved'), notSuspended(businesses.ownerId), isPartner(now), examplesOn() ? undefined : eq(businesses.example, false));
const card = { id: promotions.id, service: promotions.service, normalPrice: promotions.normalPrice, ttPrice: promotions.ttPrice, conditions: promotions.conditions, endsAt: promotions.endsAt, business: { id: businesses.id, name: businesses.name, city: businesses.city, district: businesses.district, example: businesses.example } };

/** Les prix à obtenir maintenant. Dans une ville, chaque partenaire passe à son tour. */
export const openPromos = (db: Db, by: { businessId: string } | { city: string; limit: number }, now = new Date()) =>
	db
		.select(card)
		.from(promotions)
		.innerJoin(businesses, eq(businesses.id, promotions.businessId))
		.where(and(available(now), 'city' in by ? eq(businesses.city, by.city) : eq(businesses.id, by.businessId)))
		.orderBy('city' in by ? sql`md5(${promotions.id}::text || ${String(Math.floor(now.getTime() / 600_000))})` : asc(promotions.endsAt))
		.limit('city' in by ? by.limit : 20);
export type PromoSummary = Awaited<ReturnType<typeof openPromos>>[number];

export async function getPromo(db: Db, id: string, now = new Date()) {
	const [row] = await db
		.select({ ...card, status: promotions.status, open: sql<boolean>`coalesce(${available(now)}, false)`, approved: sql<boolean>`${businesses.status} = 'approved' and ${notSuspended(businesses.ownerId)}`, ownerId: businesses.ownerId })
		.from(promotions)
		.innerJoin(businesses, eq(businesses.id, promotions.businessId))
		.where(eq(promotions.id, id));
	return row && row.status !== 'removed' && row.approved && (!row.business.example || examplesOn()) ? row : null;
}
export const myCode = async (db: Db, userId: string, promoId: string) => (await db.select().from(promoCodes).where(and(eq(promoCodes.promotionId, promoId), eq(promoCodes.userId, userId))))[0] ?? null;

/** Donne un code. Le redemander rend le même ; s'il a expiré sans servir, il est remplacé. */
export async function takeCode(db: Db, userId: string, promoId: string, now = new Date()): Promise<string> {
	if (!(await allow(db, `promo:${userId}`, 20, 3_600_000, now))) throw new Refused('Vous avez demandé beaucoup de codes. Réessayez dans une heure.');
	return db.transaction(async (tx) => {
		// La promo est verrouillée : le dernier code disponible ne part pas deux fois.
		const [promo] = await tx.select().from(promotions).where(eq(promotions.id, promoId)).for('update');
		const [b] = promo ? await tx.select().from(businesses).where(and(eq(businesses.id, promo.businessId), notSuspended(businesses.ownerId))) : [];
		if (!promo || !b) throw new Refused("Cette promo n'existe plus.");
		if (b.ownerId === userId) throw new Refused('C’est la promo de votre propre commerce.');
		const before = await myCode(tx, userId, promoId);
		if (before?.usedAt) throw new Refused('Vous avez déjà utilisé cette promo.');
		if (before && !before.cancelledAt && before.expiresAt > now) return before.code;
		if (before?.cancelledAt || promo.status !== 'active' || promo.endsAt <= now || b.status !== 'approved' || !(await currentPartnership(tx, b.id, now))) throw new Refused("Cette promo n'est plus disponible.");
		const [{ n }] = await tx.select({ n: count() }).from(promoCodes).where(eq(promoCodes.promotionId, promoId));
		if (!before && promo.maxCodes && n >= promo.maxCodes) throw new Refused('Tous les codes de cette promo sont partis.');
		const values = { expiresAt: new Date(Math.min(now.getTime() + CODE_LIFE, promo.endsAt.getTime())), createdAt: now };
		for (let i = 0; i < 5; i++) {
			const code = newCode();
			const [taken] = await tx.select({ id: promoCodes.id }).from(promoCodes).where(eq(promoCodes.code, code));
			if (taken) continue;
			if (before) await tx.update(promoCodes).set({ ...values, code }).where(eq(promoCodes.id, before.id));
			else await tx.insert(promoCodes).values({ ...values, code, userId, promotionId: promoId });
			return code;
		}
		throw new Error('Aucun code libre');
	});
}

export const codesOf = (db: Db, userId: string) =>
	db
		.select({ code: promoCodes.code, expiresAt: promoCodes.expiresAt, usedAt: promoCodes.usedAt, cancelledAt: promoCodes.cancelledAt, service: promotions.service, ttPrice: promotions.ttPrice, normalPrice: promotions.normalPrice, conditions: promotions.conditions, promoId: promotions.id, business: businesses.name, businessId: businesses.id, city: businesses.city, district: businesses.district, landmark: businesses.landmark })
		.from(promoCodes)
		.innerJoin(promotions, eq(promotions.id, promoCodes.promotionId))
		.innerJoin(businesses, eq(businesses.id, promotions.businessId))
		.where(eq(promoCodes.userId, userId))
		.orderBy(desc(promoCodes.createdAt))
		.limit(100);

/** Les codes encore valables d'une personne, triés, sur une seule ligne. */
export const readyCodes = async (db: Db, userId: string, now = new Date()) =>
	(await db.select({ code: promoCodes.code }).from(promoCodes).where(and(eq(promoCodes.userId, userId), isNull(promoCodes.usedAt), isNull(promoCodes.cancelledAt), gt(promoCodes.expiresAt, now)))).map((c) => c.code).sort().join(' ');

export type CodeCheck = { state: 'valid' | 'done'; code: string; service: string; normalPrice: number; ttPrice: number; conditions: string | null };
/** Dit au commerce si un code est valable. Rien n'est utilisé tant qu'il n'a pas confirmé. */
export async function checkPromoCode(db: Db, ownerId: string, raw: unknown, now = new Date()): Promise<CodeCheck> {
	const code = readCode(raw);
	if (!/^[A-Z2-9]{6}$/.test(code)) throw new Refused('Le code contient 6 lettres ou chiffres.');
	// Assez pour une journée chargée, trop peu pour deviner des codes au hasard.
	if (!(await allow(db, `code:${ownerId}`, 60, 3_600_000, now))) throw new Refused('Trop de codes essayés. Réessayez dans une heure.');
	const [row] = await db.select({ c: promoCodes, p: promotions, ownerId: businesses.ownerId }).from(promoCodes).innerJoin(promotions, eq(promotions.id, promoCodes.promotionId)).innerJoin(businesses, eq(businesses.id, promotions.businessId)).where(eq(promoCodes.code, code));
	if (!row) throw new Refused("Ce code n'existe pas. Vérifiez avec le client.");
	if (row.ownerId !== ownerId) throw new Refused('Ce code est pour un autre commerce.');
	if (row.c.usedAt) throw new Refused(`Ce code a déjà été utilisé le ${longDay(row.c.usedAt)} à ${clock(row.c.usedAt)}.`);
	if (row.c.cancelledAt) throw new Refused('Ce code a été annulé par TT.com.');
	if (row.c.expiresAt <= now) throw new Refused('Ce code a expiré.');
	return { state: 'valid', code, service: row.p.service, normalPrice: row.p.normalPrice, ttPrice: row.p.ttPrice, conditions: row.p.conditions };
}
/** Utilise le code en une seule opération : deux téléphones ne peuvent pas l'accepter tous les deux. */
export async function usePromoCode(db: Db, ownerId: string, raw: unknown, now = new Date()): Promise<CodeCheck> {
	const found = await checkPromoCode(db, ownerId, raw, now);
	const [used] = await db.update(promoCodes).set({ usedAt: now }).where(and(eq(promoCodes.code, found.code), isNull(promoCodes.usedAt), isNull(promoCodes.cancelledAt), gt(promoCodes.expiresAt, now))).returning({ id: promoCodes.id });
	if (!used) throw new Refused('Ce code a déjà été utilisé.');
	return { ...found, state: 'done' };
}

/** Annule les codes non utilisés de ces promos et prévient les clients concernés. */
export async function cancelCodes(tx: Db, promoIds: string[], now: Date): Promise<Notice[]> {
	if (!promoIds.length) return [];
	const gone = await tx.update(promoCodes).set({ cancelledAt: now }).where(and(inArray(promoCodes.promotionId, promoIds), isNull(promoCodes.usedAt), isNull(promoCodes.cancelledAt), gt(promoCodes.expiresAt, now))).returning();
	const names = new Map((await tx.select({ id: promotions.id, title: promotions.service }).from(promotions).where(inArray(promotions.id, promoIds))).map((p) => [p.id, p.title]));
	return addNotices(tx, gone.map((c) => ({ userId: c.userId, kind: 'promo_cancelled', data: { title: names.get(c.promotionId) } })), now);
}
