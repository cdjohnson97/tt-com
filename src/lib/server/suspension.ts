import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import type { Notice } from '../notices';
import { guard, log, readReason } from './admin-log';
import type { Db } from './db';
import { businesses, promotions, sessions, users } from './db/schema';
import { cancelCodes } from './promos';
import { Refused } from './refused';

export async function suspensionOf(db: Db, userId: string): Promise<string | null> {
	const [u] = await db.select({ reason: users.suspendedReason }).from(users).where(and(eq(users.id, userId), isNotNull(users.suspendedAt)));
	return u ? `Votre compte est suspendu par TT.com. Raison : ${u.reason}` : null;
}

/** Déconnecte partout, cache les annonces et la fiche, et annule les codes que le commerce ne pourrait plus valider. */
export async function suspend(tx: Db, adminId: string, userId: string, raw: unknown, now = new Date()): Promise<Notice[]> {
	const reason = readReason(raw);
	if (!reason) throw new Refused('Donnez une raison claire (5 à 300 caractères). La personne la verra.');
	return tx.transaction(async (t) => {
		await guard(t, adminId);
		const [u] = await t.select().from(users).where(and(eq(users.id, userId), isNull(users.deletedAt))).for('update');
		if (!u) throw new Refused("Ce compte n'existe plus.");
		if (u.role === 'admin') throw new Refused("Un compte d'administration ne peut pas être suspendu ici.");
		if (u.suspendedAt) return [];
		await t.update(users).set({ suspendedAt: now, suspendedReason: reason }).where(eq(users.id, userId));
		await t.delete(sessions).where(eq(sessions.userId, userId));
		await log(t, adminId, 'compte suspendu', 'users', userId, { raison: reason }, now);
		const promos = await t.select({ id: promotions.id }).from(promotions).innerJoin(businesses, eq(businesses.id, promotions.businessId)).where(eq(businesses.ownerId, userId));
		return cancelCodes(t, promos.map((p) => p.id), now);
	});
}
export const reactivate = (db: Db, adminId: string, userId: string, now = new Date()) =>
	db.transaction(async (tx) => {
		await guard(tx, adminId);
		const [back] = await tx.update(users).set({ suspendedAt: null, suspendedReason: null }).where(and(eq(users.id, userId), isNotNull(users.suspendedAt))).returning({ id: users.id });
		if (back) await log(tx, adminId, 'compte rétabli', 'users', userId, {}, now);
	});
