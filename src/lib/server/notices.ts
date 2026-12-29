import { and, count, desc, eq, gt, isNull, lt, lte } from 'drizzle-orm';
import type { Notice } from '../notices';
import type { Db } from './db';
import { notifications, offers } from './db/schema';

const DAY = 86_400_000;

/** Enregistre des avis et les rend, pour les envoyer ensuite aux téléphones. */
export async function addNotices(db: Db, list: Notice[], now: Date): Promise<Notice[]> {
	if (list.length) await db.insert(notifications).values(list.map((n) => ({ ...n, createdAt: now })));
	return list;
}
export const noticesOf = (db: Db, userId: string) =>
	db.select().from(notifications).where(eq(notifications.userId, userId)).orderBy(desc(notifications.createdAt)).limit(50);
export async function unreadNotices(db: Db, userId: string): Promise<number> {
	const [r] = await db.select({ n: count() }).from(notifications).where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
	return r.n;
}
export async function markNoticesRead(db: Db, userId: string, now = new Date()) {
	await db.update(notifications).set({ readAt: now }).where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
}

/** Passage régulier : prévient avant la fin d'une offre et efface les avis de plus de 90 jours. */
export async function sweep(db: Db, now = new Date()): Promise<Notice[]> {
	await db.delete(notifications).where(lt(notifications.createdAt, new Date(now.getTime() - 90 * DAY)));
	const soon = await db
		.select({ id: offers.id, userId: offers.authorId, title: offers.title, until: offers.expiresAt })
		.from(offers)
		.where(and(eq(offers.status, 'open'), eq(offers.example, false), gt(offers.expiresAt, now), lte(offers.expiresAt, new Date(now.getTime() + 3 * DAY))));
	if (!soon.length) return [];
	return db
		.insert(notifications)
		.values(soon.map((o) => ({ userId: o.userId, kind: 'expiring' as const, data: { offerId: o.id, title: o.title, until: o.until.toISOString() }, createdAt: now })))
		.onConflictDoNothing()
		.returning({ userId: notifications.userId, kind: notifications.kind, data: notifications.data });
}
