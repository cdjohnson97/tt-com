import { and, desc, eq, gt, isNull, lte, ne, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { normalizeText } from '../text';
import type { Db } from './db';
import { examplesOn } from './examples';
import { offers, users } from './db/schema';

export type OfferQuery = {
	text?: string;
	city?: string;
	district?: string;
	category?: string;
	maxPrice?: number;
	kind?: 'mission' | 'cdi';
	limit?: number;
};

const EMPTY_WORDS = new Set('a au aux avec ou cherche chercher d de des du en et il je j l la le les pour pres un une'.split(' '));

export const searchWords = (text = '') => normalizeText(text).split(' ').filter((w) => w && !EMPTY_WORDS.has(w)).slice(0, 8);
// normalizeText ne laisse que lettres et chiffres : « % » et « _ » n'arrivent jamais jusqu'au LIKE.
export const wordMatch = (w: string, column: AnyPgColumn) => sql`(${column} like ${`%${w}%`} or word_similarity(${w}, ${column}) >= 0.5)`;

export async function searchOffers(db: Db, q: OfferQuery, now = new Date()) {
	const where: (SQL | undefined)[] = [eq(offers.status, 'open'), gt(offers.expiresAt, now), isNull(users.suspendedAt)];
	if (!examplesOn()) where.push(eq(offers.example, false));
	if (q.city) where.push(eq(offers.city, q.city));
	if (q.category) where.push(eq(offers.category, q.category));
	if (q.maxPrice) where.push(lte(offers.price, q.maxPrice));
	if (q.kind === 'cdi') where.push(eq(offers.duration, 'cdi'));
	if (q.kind === 'mission') where.push(ne(offers.duration, 'cdi'));
	for (const w of searchWords(q.text)) where.push(wordMatch(w, offers.searchText));

	const order = [desc(offers.createdAt)];
	if (q.district) order.unshift(sql`case when lower(${offers.district}) = lower(${q.district}) then 0 else 1 end`);
	return db
		.select({
			id: offers.id,
			type: offers.type,
			category: offers.category,
			title: offers.title,
			price: offers.price,
			priceUnit: offers.priceUnit,
			duration: offers.duration,
			city: offers.city,
			district: offers.district,
			photo: offers.photo,
			createdAt: offers.createdAt,
			example: offers.example,
			author: users.name
		})
		.from(offers)
		.innerJoin(users, eq(users.id, offers.authorId))
		.where(and(...where))
		.orderBy(...order)
		.limit(q.limit ?? 50);
}
export type OfferSummary = Awaited<ReturnType<typeof searchOffers>>[number];
