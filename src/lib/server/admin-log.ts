import { and, eq, isNull } from 'drizzle-orm';
import type { Db } from './db';
import { adminActions, users } from './db/schema';
import { Forbidden } from './refused';

export const log = (tx: Db, adminId: string, action: string, targetTable: string, targetId: string, details: Record<string, unknown>, now: Date) =>
	tx.insert(adminActions).values({ adminId, action, targetTable, targetId, details, createdAt: now });
/** Le rôle est relu dans la base à chaque action. */
export async function guard(tx: Db, adminId: string) {
	const [admin] = await tx.select({ role: users.role }).from(users).where(and(eq(users.id, adminId), isNull(users.deletedAt), isNull(users.suspendedAt)));
	if (admin?.role !== 'admin') throw new Forbidden();
}
export function readReason(raw: unknown) {
	const reason = String(raw ?? '').trim().replace(/\s+/g, ' ');
	return reason.length >= 5 && reason.length <= 300 ? reason : null;
}
