import { and, count, desc, eq, inArray, ne } from 'drizzle-orm';
import type { Notice } from '../notices';
import { addMessage, openConversation, refuseIfBlocked } from './chat';
import type { Db } from './db';
import { applications, offers, users } from './db/schema';
import { allow } from './limits';
import { addNotices } from './notices';
import { Forbidden } from './offers';
import { Refused } from './refused';

// L'offre est verrouillée pendant l'opération : deux gestes simultanés passent l'un après l'autre.
const lockOffer = async (tx: Db, id: string) => (await tx.select().from(offers).where(eq(offers.id, id)).for('update'))[0];
const nameOf = async (tx: Db, id: string) => (await tx.select({ name: users.name }).from(users).where(eq(users.id, id)))[0].name;

export async function apply(db: Db, userId: string, offerId: string, message: string, key: string, now = new Date()): Promise<{ conversationId: string; notices: Notice[] }> {
	if (!(await allow(db, `postuler:${userId}`, 20, 3_600_000, now))) throw new Refused('Vous avez beaucoup postulé. Réessayez dans une heure.');
	return db.transaction(async (tx) => {
		const offer = await lockOffer(tx, offerId);
		if (!offer || offer.status === 'removed') throw new Refused("Cette offre n'est plus disponible.");
		if (offer.authorId === userId) throw new Refused('Vous ne pouvez pas postuler à votre propre offre.');
		if (offer.type !== 'request') throw new Refused('Cette annonce propose un service : écrivez à son auteur.');
		const [before] = await tx.select().from(applications).where(and(eq(applications.offerId, offerId), eq(applications.userId, userId)));
		if (before && before.status !== 'withdrawn') return { conversationId: before.conversationId, notices: [] };
		if (offer.status !== 'open' || offer.expiresAt <= now) throw new Refused("Cette offre n'est plus disponible.");
		await refuseIfBlocked(tx, userId, offer.authorId);
		const conversationId = before?.conversationId ?? (await openConversation(tx, { offerId }, offer.authorId, userId, now));
		if (before) await tx.update(applications).set({ status: 'sent', message, createdAt: now, decidedAt: null }).where(eq(applications.id, before.id));
		else await tx.insert(applications).values({ offerId, userId, conversationId, message, createdAt: now });
		await addMessage(tx, conversationId, { id: userId, side: 'starter' }, message, key, now);
		const notices = await addNotices(tx, [{ userId: offer.authorId, kind: 'applied', data: { offerId, conversationId, title: offer.title, name: await nameOf(tx, userId) } }], now);
		return { conversationId, notices };
	});
}

/** Choisir une personne pourvoit l'offre et prévient tout le monde, en une seule opération. */
export async function choose(db: Db, authorId: string, applicationId: string, now = new Date()): Promise<{ offerId: string; notices: Notice[] }> {
	return db.transaction(async (tx) => {
		const [found] = await tx.select({ offerId: applications.offerId }).from(applications).where(eq(applications.id, applicationId));
		const offer = found && (await lockOffer(tx, found.offerId));
		if (!offer || offer.authorId !== authorId || offer.status === 'removed') throw new Forbidden();
		const list = await tx.select().from(applications).where(eq(applications.offerId, offer.id));
		const picked = list.find((a) => a.id === applicationId)!;
		if (picked.status === 'chosen') return { offerId: offer.id, notices: [] };
		if (offer.status !== 'open') throw new Refused("Rouvrez d'abord l'offre pour choisir quelqu'un.");
		if (picked.status !== 'sent') throw new Refused('Cette personne a retiré sa candidature.');
		await refuseIfBlocked(tx, authorId, picked.userId);
		const others = list.filter((a) => a.status === 'sent' && a.id !== picked.id);
		await tx.update(applications).set({ status: 'chosen', decidedAt: now }).where(eq(applications.id, picked.id));
		if (others.length) await tx.update(applications).set({ status: 'rejected', decidedAt: now }).where(inArray(applications.id, others.map((a) => a.id)));
		await tx.update(offers).set({ status: 'filled' }).where(eq(offers.id, offer.id));
		const about = (a: typeof picked, kind: Notice['kind']): Notice => ({ userId: a.userId, kind, data: { offerId: offer.id, conversationId: a.conversationId, title: offer.title } });
		return { offerId: offer.id, notices: await addNotices(tx, [about(picked, 'chosen'), ...others.map((a) => about(a, 'rejected'))], now) };
	});
}

export async function withdraw(db: Db, userId: string, applicationId: string, now = new Date()): Promise<Notice[]> {
	return db.transaction(async (tx) => {
		const [found] = await tx.select({ offerId: applications.offerId }).from(applications).where(and(eq(applications.id, applicationId), eq(applications.userId, userId)));
		if (!found) throw new Forbidden();
		const offer = await lockOffer(tx, found.offerId);
		const [gone] = await tx
			.update(applications)
			.set({ status: 'withdrawn', decidedAt: now })
			.where(and(eq(applications.id, applicationId), inArray(applications.status, ['sent', 'chosen'])))
			.returning();
		if (!gone || offer.status === 'removed') return [];
		return addNotices(tx, [{ userId: offer.authorId, kind: 'withdrawn', data: { offerId: offer.id, conversationId: gone.conversationId, title: offer.title, name: await nameOf(tx, userId) } }], now);
	});
}

export const applicantsOf = (db: Db, offerId: string) =>
	db
		.select({ id: applications.id, message: applications.message, status: applications.status, createdAt: applications.createdAt, conversationId: applications.conversationId, person: { id: users.id, name: users.name, photo: users.photo, city: users.city, district: users.district, deletedAt: users.deletedAt } })
		.from(applications)
		.innerJoin(users, eq(users.id, applications.userId))
		.where(eq(applications.offerId, offerId))
		.orderBy(applications.createdAt);

export const applicationsOf = (db: Db, userId: string) =>
	db
		.select({ id: applications.id, status: applications.status, createdAt: applications.createdAt, conversationId: applications.conversationId, offer: { id: offers.id, title: offers.title, price: offers.price, city: offers.city, district: offers.district, status: offers.status } })
		.from(applications)
		.innerJoin(offers, eq(offers.id, applications.offerId))
		.where(eq(applications.userId, userId))
		.orderBy(desc(applications.createdAt));

export const myApplication = async (db: Db, userId: string, offerId: string) =>
	(await db.select().from(applications).where(and(eq(applications.offerId, offerId), eq(applications.userId, userId))))[0] ?? null;

/** Nombre de candidatures en cours par offre de cette personne. */
export async function applicantCounts(db: Db, authorId: string): Promise<Map<string, number>> {
	const rows = await db
		.select({ id: applications.offerId, n: count() })
		.from(applications)
		.innerJoin(offers, eq(offers.id, applications.offerId))
		.where(and(eq(offers.authorId, authorId), ne(applications.status, 'withdrawn')))
		.groupBy(applications.offerId);
	return new Map(rows.map((r) => [r.id, r.n]));
}
