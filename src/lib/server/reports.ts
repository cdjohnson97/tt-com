import { and, asc, count, eq, isNotNull, or, sql } from 'drizzle-orm';
import type { Notice } from '../notices';
import { REASONS, type ReportReason, type TargetType } from '../reports';
import { removePromo } from './admin';
import { guard, log, readReason } from './admin-log';
import { getBusiness } from './businesses';
import { getConversation, lastMessages } from './chat';
import type { Db } from './db';
import { adminActions, businesses, conversations, offers, promotions, reports, users } from './db/schema';
import { allow } from './limits';
import { addNotices } from './notices';
import { getOffer } from './offers';
import { getPromo } from './promos';
import { Refused } from './refused';
import { suspend } from './suspension';
import { publicProfile } from './users';

type Column = 'offerId' | 'businessId' | 'promotionId' | 'conversationId' | 'targetUserId';
const COLUMN: Record<TargetType, Column> = { offre: 'offerId', commerce: 'businessId', promo: 'promotionId', discussion: 'conversationId', personne: 'targetUserId' };

/** Ce que la personne veut signaler, si elle a le droit de le voir. */
export async function reportable(db: Db, me: string, type: TargetType, id: string): Promise<{ title: string; ownerId: string } | null> {
	switch (type) {
		case 'offre': { const o = await getOffer(db, id); return o && { title: o.offer.title, ownerId: o.offer.authorId }; }
		case 'commerce': { const b = await getBusiness(db, id); return b && { title: b.business.name, ownerId: b.business.ownerId }; }
		case 'promo': { const p = await getPromo(db, id); return p && { title: p.service, ownerId: p.ownerId }; }
		case 'discussion': { const c = await getConversation(db, me, id); return c && { title: c.other.name, ownerId: c.other.id }; }
		case 'personne': { const u = await publicProfile(db, id); return u && { title: u.name, ownerId: u.id }; }
	}
}
export async function createReport(db: Db, me: string, type: TargetType, id: string, form: FormData, now = new Date()) {
	const reason = String(form.get('raison')) as ReportReason, details = String(form.get('details') ?? '').trim();
	if (!Object.hasOwn(REASONS, reason)) throw new Refused('Choisissez une raison.');
	if (details.length > 500) throw new Refused('Vos précisions sont trop longues (500 caractères au maximum).');
	if (reason === 'other' && details.length < 5) throw new Refused('Expliquez en quelques mots ce qui ne va pas.');
	const target = await reportable(db, me, type, id);
	if (!target) throw new Refused("Ce contenu n'est plus en ligne.");
	if (target.ownerId === me) throw new Refused('Vous ne pouvez pas vous signaler vous-même.');
	if (!(await allow(db, `signaler:${me}`, 10, 86_400_000, now))) throw new Refused('Vous avez envoyé beaucoup de signalements aujourd’hui. Réessayez demain.');
	await db.insert(reports).values({ reporterId: me, [COLUMN[type]]: id, reason, details: details || null, createdAt: now }).onConflictDoNothing();
}

export const openReportCount = async (db: Db) => (await db.select({ n: count() }).from(reports).where(eq(reports.status, 'open')))[0].n;

type Row = typeof reports.$inferSelect;
const typeOf = (r: Row) => (Object.keys(COLUMN) as TargetType[]).find((t) => r[COLUMN[t]])!;
const idOf = (r: Row) => r[COLUMN[typeOf(r)]]!;
/** Le contenu visé et la personne responsable, même si le contenu n'est plus en ligne. */
async function aim(db: Db, r: Row): Promise<{ type: TargetType; id: string; title: string; text: string; ownerId: string; businessId?: string; gone: boolean }> {
	const type = typeOf(r), id = idOf(r);
	if (type === 'offre') { const [o] = await db.select().from(offers).where(eq(offers.id, id)); return { type, id, title: o.title, text: o.description, ownerId: o.authorId, gone: o.status === 'removed' }; }
	if (type === 'commerce') { const [b] = await db.select().from(businesses).where(eq(businesses.id, id)); return { type, id, title: b.name, text: b.description, ownerId: b.ownerId, businessId: b.id, gone: b.status === 'removed' }; }
	if (type === 'promo') {
		const [p] = await db.select({ p: promotions, b: businesses }).from(promotions).innerJoin(businesses, eq(businesses.id, promotions.businessId)).where(eq(promotions.id, id));
		return { type, id, title: `${p.p.service} · ${p.b.name}`, text: `${p.p.ttPrice} FCFA au lieu de ${p.p.normalPrice} FCFA. ${p.p.conditions ?? ''}`, ownerId: p.b.ownerId, businessId: p.b.id, gone: p.p.status === 'removed' };
	}
	const personId = type === 'personne' ? id : (await db.select({ id: sql<string>`case when ${conversations.starterId} = ${r.reporterId} then ${conversations.ownerId} else ${conversations.starterId} end` }).from(conversations).where(eq(conversations.id, id)))[0].id;
	const [u] = await db.select({ name: users.name, deletedAt: users.deletedAt }).from(users).where(eq(users.id, personId));
	return { type, id, title: u.name, text: '', ownerId: personId, gone: !!u.deletedAt };
}

/** Les signalements à traiter, un par contenu, les plus anciens d'abord. */
export async function openReports(db: Db) {
	const rows = await db.select().from(reports).where(eq(reports.status, 'open')).orderBy(asc(reports.createdAt)).limit(300);
	const groups = new Map<string, Row[]>();
	for (const r of rows) groups.set(idOf(r), [...(groups.get(idOf(r)) ?? []), r]);
	return Promise.all([...groups.values()].map(async (g) => ({ id: g[0].id, reason: g[0].reason, createdAt: g[0].createdAt, times: g.length, ...pick(await aim(db, g[0])) })));
}
const pick = ({ type, title }: { type: TargetType; title: string }) => ({ type, title });

/** Une discussion n'est lisible que si un participant l'a signalée, tant que c'est à traiter, et cette lecture est notée. */
export async function readReport(db: Db, adminId: string, id: string, now = new Date()) {
	await guard(db, adminId);
	const [r] = await db.select().from(reports).where(eq(reports.id, id));
	if (!r) return null;
	const target = await aim(db, r);
	const same = await db.select({ report: reports, reporter: users.name, reporterId: users.id }).from(reports).innerJoin(users, eq(users.id, reports.reporterId)).where(and(eq(reports.status, r.status), eq(reports[COLUMN[target.type]], target.id))).orderBy(asc(reports.createdAt));
	const [owner] = await db.select({ id: users.id, name: users.name, role: users.role, suspendedAt: users.suspendedAt, deletedAt: users.deletedAt }).from(users).where(eq(users.id, target.ownerId));
	let talk: { mine: boolean; name: string; body: string; at: Date }[] = [];
	if (r.conversationId && r.status === 'open') {
		const names = new Map(same.map((s) => [s.reporterId, s.reporter]));
		talk = (await lastMessages(db, r.conversationId, 200)).map((m) => ({ mine: m.authorId !== target.ownerId, name: m.authorId === target.ownerId ? target.title : (names.get(m.authorId) ?? 'Autre personne'), body: m.body, at: m.createdAt }));
		const [seen] = await db.select({ id: adminActions.id }).from(adminActions).where(and(eq(adminActions.adminId, adminId), eq(adminActions.targetId, r.id), eq(adminActions.action, 'discussion signalée lue')));
		if (!seen) await log(db, adminId, 'discussion signalée lue', 'reports', r.id, {}, now);
	}
	return { report: r, target, owner, same, talk };
}

export type Decision = 'classer' | 'justifie' | 'retirer' | 'suspendre';
/** Décide pour tous les signalements ouverts du même contenu et prévient les personnes qui ont signalé. */
export async function decide(db: Db, adminId: string, id: string, decision: Decision, raw: unknown, now = new Date()): Promise<Notice[]> {
	return db.transaction(async (tx) => {
		await guard(tx, adminId);
		const [r] = await tx.select().from(reports).where(eq(reports.id, id)).for('update');
		if (!r || r.status !== 'open') throw new Refused('Ce signalement est déjà traité.');
		const target = await aim(tx, r);
		const notices: Notice[] = [];
		if (decision === 'retirer') {
			if (target.type === 'offre') notices.push(...(await removeOffer(tx, adminId, target.id, raw, now)));
			else if (target.type === 'promo') notices.push(...(await removePromo(tx, adminId, target.businessId!, target.id, raw, now)));
			else throw new Refused('Ce contenu ne se retire pas ici.');
		}
		if (decision === 'suspendre') notices.push(...(await suspend(tx, adminId, target.ownerId, raw, now)));
		const status = decision === 'classer' ? 'dismissed' : 'accepted';
		const closed = await tx.update(reports).set({ status, handledBy: adminId, handledAt: now }).where(and(eq(reports.status, 'open'), eq(reports[COLUMN[target.type]], target.id))).returning({ userId: reports.reporterId });
		await log(tx, adminId, decision === 'classer' ? 'signalement classé' : 'signalement justifié', 'reports', id, { nombre: closed.length, suite: decision }, now);
		notices.push(...(await addNotices(tx, closed.map((c) => ({ userId: c.userId, kind: 'report_done', data: { title: target.title } })), now)));
		return notices;
	});
}
async function removeOffer(tx: Db, adminId: string, offerId: string, raw: unknown, now: Date): Promise<Notice[]> {
	const reason = readReason(raw);
	if (!reason) throw new Refused('Donnez une raison claire (5 à 300 caractères).');
	const [o] = await tx.update(offers).set({ status: 'removed' }).where(eq(offers.id, offerId)).returning();
	await log(tx, adminId, 'offre retirée', 'offers', offerId, { raison: reason, titre: o.title }, now);
	return addNotices(tx, [{ userId: o.authorId, kind: 'offer_removed', data: { title: o.title, reason } }], now);
}

/** Signalements justifiés contre une personne ou ses contenus. */
export async function strikes(db: Db, userId: string) {
	const [r] = await db.select({ n: count() }).from(reports)
		.leftJoin(offers, eq(offers.id, reports.offerId))
		.leftJoin(promotions, eq(promotions.id, reports.promotionId))
		.leftJoin(businesses, or(eq(businesses.id, reports.businessId), eq(businesses.id, promotions.businessId)))
		.leftJoin(conversations, eq(conversations.id, reports.conversationId))
		.where(and(eq(reports.status, 'accepted'), or(eq(reports.targetUserId, userId), eq(offers.authorId, userId), eq(businesses.ownerId, userId), and(isNotNull(conversations.id), sql`${reports.reporterId} <> ${userId}`, or(eq(conversations.starterId, userId), eq(conversations.ownerId, userId))))));
	return r.n;
}
