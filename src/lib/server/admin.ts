import { and, asc, count, desc, eq, gt, ilike, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { congoDate } from '../format';
import type { Notice } from '../notices';
import { normalizePhone } from '../phone';
import { guard, log, readReason } from './admin-log';
import { isPartner, readPrice } from './businesses';
import type { Db } from './db';
import { adminActions, businesses, loginCodes, partnerships, promotions, users } from './db/schema';
import { addNotices } from './notices';
import { cancelCodes } from './promos';
import { Refused } from './refused';

export const setRole = (db: Db, userId: string, role: 'user' | 'admin') => db.update(users).set({ role }).where(eq(users.id, userId));

async function begin(tx: Db, adminId: string, businessId: string) {
	await guard(tx, adminId);
	const [b] = await tx.select().from(businesses).where(eq(businesses.id, businessId)).for('update');
	if (!b || b.status === 'removed') throw new Refused("Cette fiche n'existe plus.");
	return b;
}
const reasonFrom = (raw: unknown) => {
	const reason = readReason(raw);
	if (!reason) throw new Refused('Donnez une raison claire (5 à 300 caractères).');
	return reason;
};

/** Valider confirme aussi une fiche modifiée depuis la dernière validation. */
export const approve = (db: Db, adminId: string, id: string, now = new Date()): Promise<Notice[]> =>
	db.transaction(async (tx) => {
		const b = await begin(tx, adminId, id);
		await tx.update(businesses).set({ status: 'approved', rejectionReason: null, reviewedBy: adminId, reviewedAt: now }).where(eq(businesses.id, id));
		await log(tx, adminId, 'fiche validée', 'businesses', id, { avant: b.status }, now);
		return b.status === 'approved' ? [] : addNotices(tx, [{ userId: b.ownerId, kind: 'approved', data: { title: b.name } }], now);
	});
export const reject = (db: Db, adminId: string, id: string, raw: unknown, now = new Date()): Promise<Notice[]> =>
	db.transaction(async (tx) => {
		const reason = reasonFrom(raw);
		const b = await begin(tx, adminId, id);
		await tx.update(businesses).set({ status: 'rejected', rejectionReason: reason, reviewedBy: adminId, reviewedAt: now }).where(eq(businesses.id, id));
		await log(tx, adminId, 'fiche refusée', 'businesses', id, { avant: b.status, raison: reason }, now);
		return addNotices(tx, [{ userId: b.ownerId, kind: 'refused', data: { title: b.name } }], now);
	});
/** Retrait définitif : arrête le partenariat, retire les promos et annule les codes non utilisés. */
export const removeBusiness = (db: Db, adminId: string, id: string, raw: unknown, now = new Date()): Promise<Notice[]> =>
	db.transaction(async (tx) => {
		const reason = reasonFrom(raw);
		const b = await begin(tx, adminId, id);
		await tx.update(businesses).set({ reviewedBy: adminId, reviewedAt: now, rejectionReason: reason }).where(eq(businesses.id, id));
		const notices = await closeBusiness(tx, id, now);
		await log(tx, adminId, 'fiche retirée', 'businesses', id, { avant: b.status, raison: reason }, now);
		return [...notices, ...(await addNotices(tx, [{ userId: b.ownerId, kind: 'removed', data: { title: b.name } }], now))];
	});
/** Sert aussi quand un propriétaire supprime son compte. */
export async function closeBusiness(tx: Db, id: string, now: Date): Promise<Notice[]> {
	await tx.update(businesses).set({ status: 'removed' }).where(eq(businesses.id, id));
	await tx.update(partnerships).set({ stoppedAt: now }).where(and(eq(partnerships.businessId, id), isNull(partnerships.stoppedAt)));
	const promos = await tx.update(promotions).set({ status: 'removed' }).where(eq(promotions.businessId, id)).returning({ id: promotions.id });
	return cancelCodes(tx, promos.map((p) => p.id), now);
}

export async function startPartnership(db: Db, adminId: string, businessId: string, form: FormData, now = new Date()) {
	const s = (k: string) => String(form.get(k) ?? '').trim();
	const startsOn = s('startsOn'), endsOn = s('endsOn'), ref = s('paymentRef').slice(0, 80);
	const amount = s('amount') === '0' ? 0 : readPrice(s('amount'));
	const real = (d: string) => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
	if (!real(startsOn) || !real(endsOn) || endsOn < startsOn || endsOn < congoDate(now)) throw new Refused('Vérifiez les dates : la fin vient après le début et ne peut pas être passée.');
	if (amount === null) throw new Refused('Indiquez le montant reçu en FCFA (0 si c’est offert).');
	await db.transaction(async (tx) => {
		const b = await begin(tx, adminId, businessId);
		if (b.status !== 'approved') throw new Refused('Validez d’abord la fiche.');
		const [clash] = await tx.select({ id: partnerships.id }).from(partnerships).where(and(eq(partnerships.businessId, businessId), isNull(partnerships.stoppedAt), sql`daterange(${partnerships.startsOn}, ${partnerships.endsOn}, '[]') && daterange(${startsOn}::date, ${endsOn}::date, '[]')`));
		if (clash) throw new Refused('Un partenariat couvre déjà une partie de ces dates. Commencez le lendemain de sa fin.');
		await tx.insert(partnerships).values({ businessId, startsOn, endsOn, amount, paymentRef: ref || null, activatedBy: adminId, createdAt: now });
		await log(tx, adminId, 'partenariat activé', 'businesses', businessId, { du: startsOn, au: endsOn, montant: amount, reference: ref }, now);
	});
}
export const stopPartnership = (db: Db, adminId: string, businessId: string, partnershipId: string, now = new Date()) =>
	db.transaction(async (tx) => {
		await begin(tx, adminId, businessId);
		const [stopped] = await tx.update(partnerships).set({ stoppedAt: now }).where(and(eq(partnerships.id, partnershipId), eq(partnerships.businessId, businessId), isNull(partnerships.stoppedAt))).returning();
		if (stopped) await log(tx, adminId, 'partenariat arrêté', 'businesses', businessId, { fin_prevue: stopped.endsOn }, now);
	});
export const removePromo = (db: Db, adminId: string, businessId: string, promoId: string, raw: unknown, now = new Date()): Promise<Notice[]> =>
	db.transaction(async (tx) => {
		const reason = reasonFrom(raw);
		await begin(tx, adminId, businessId);
		const [gone] = await tx.update(promotions).set({ status: 'removed' }).where(and(eq(promotions.id, promoId), eq(promotions.businessId, businessId))).returning();
		if (!gone) return [];
		await log(tx, adminId, 'promo retirée', 'promotions', promoId, { raison: reason, service: gone.service }, now);
		return cancelCodes(tx, [promoId], now);
	});

const edited = and(eq(businesses.status, 'approved'), isNotNull(businesses.reviewedAt), gt(businesses.updatedAt, businesses.reviewedAt));
export const toReview = async (db: Db) => (await db.select({ n: count() }).from(businesses).where(and(eq(businesses.example, false), or(eq(businesses.status, 'pending'), edited))))[0].n;
export const adminList = (db: Db, now = new Date()) =>
	db
		.select({ id: businesses.id, name: businesses.name, category: businesses.category, city: businesses.city, district: businesses.district, status: businesses.status, createdAt: businesses.createdAt, edited: sql<boolean>`coalesce(${edited}, false)`, partner: isPartner(now), owner: users.name })
		.from(businesses)
		.innerJoin(users, eq(users.id, businesses.ownerId))
		.where(eq(businesses.example, false))
		.orderBy(sql`case when ${businesses.status} = 'pending' then 0 when ${edited} then 1 else 2 end`, asc(businesses.createdAt))
		.limit(300);
export const actionsOn = (db: Db, businessId: string) =>
	db.select({ action: adminActions.action, details: adminActions.details, at: adminActions.createdAt, by: users.name }).from(adminActions).innerJoin(users, eq(users.id, adminActions.adminId))
		.where(or(eq(adminActions.targetId, businessId), sql`${adminActions.targetId} in (select ${promotions.id}::text from ${promotions} where ${promotions.businessId} = ${businessId})`)).orderBy(desc(adminActions.createdAt)).limit(50);

export const journal = (db: Db) =>
	db.select({ id: adminActions.id, action: adminActions.action, details: adminActions.details, target: adminActions.targetId, at: adminActions.createdAt, by: users.name }).from(adminActions).innerJoin(users, eq(users.id, adminActions.adminId)).orderBy(desc(adminActions.createdAt)).limit(200);
/** Recherche un compte par numéro ou par nom. Sans recherche, montre les comptes suspendus. */
export const findAccounts = (db: Db, text: string) => {
	const phone = normalizePhone(text);
	return db
		.select({ id: users.id, name: users.name, phone: users.phone, city: users.city, district: users.district, photo: users.photo, suspendedAt: users.suspendedAt })
		.from(users)
		.where(and(isNull(users.deletedAt), eq(users.example, false), phone ? eq(users.phone, phone) : text ? ilike(users.name, `%${text.replace(/[\\%_]/g, '\\$&')}%`) : isNotNull(users.suspendedAt)))
		.orderBy(asc(users.name))
		.limit(50);
};
export const account = async (db: Db, id: string) => (await db.select().from(users).where(and(eq(users.id, id), isNull(users.deletedAt))))[0] ?? null;
export const codesSent = async (db: Db, now = new Date()) => (await db.select({ n: count() }).from(loginCodes).where(gt(loginCodes.createdAt, new Date(now.getTime() - 86_400_000))))[0].n;
