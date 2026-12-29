import { lt, sql } from 'drizzle-orm';
import type { Db } from './db';
import { rateLimits } from './db/schema';

/** Compte une action et dit si elle reste sous la limite de la période. */
export async function allow(db: Db, key: string, limit: number, period: number, now = new Date()): Promise<boolean> {
	const windowStart = new Date(Math.floor(now.getTime() / period) * period);
	const [{ count }] = await db
		.insert(rateLimits)
		.values({ key, windowStart, count: 1 })
		.onConflictDoUpdate({ target: [rateLimits.key, rateLimits.windowStart], set: { count: sql`${rateLimits.count} + 1` } })
		.returning({ count: rateLimits.count });
	if (count === 1) await db.delete(rateLimits).where(lt(rateLimits.windowStart, new Date(now.getTime() - 2 * 86_400_000)));
	return count <= limit;
}
