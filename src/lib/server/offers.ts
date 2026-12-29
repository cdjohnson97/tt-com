import { and, desc, eq, inArray, isNull, ne } from 'drizzle-orm';
import { DURATIONS, PRICE_UNITS, type Duration, type OfferType, type PriceUnit } from '../catalog';
import type { Notice } from '../notices';
import { normalizeText } from '../text';
import type { Db } from './db';
import { examplesOn } from './examples';
import { applications, offers, users } from './db/schema';
import { categoryBySlug, isCity } from './lists';
import { addNotices } from './notices';
import { Forbidden, Refused } from './refused';
export { Forbidden } from './refused';

const LIFE = 30 * 86_400_000;

export type OfferInput = {
	type: OfferType;
	category: string;
	title: string;
	description: string;
	price: number;
	priceUnit: PriceUnit;
	duration: Duration;
	city: string;
	district: string;
};

export function validateOffer(
	form: FormData
): { ok: true; value: OfferInput } | { ok: false; errors: Record<string, string> } {
	const s = (k: string) => String(form.get(k) ?? '').trim();
	const line = (k: string) => s(k).replace(/\s+/g, ' ');
	const errors: Record<string, string> = {};
	const type = s('type');
	const title = line('title');
	const description = s('description');
	const category = categoryBySlug(s('category'));
	const duration = s('duration');
	const priceUnit = s('priceUnit');
	const city = s('city');
	const district = line('district');
	const rawPrice = s('price').replace(/\s/g, '');
	const price = /^\d{1,9}$/.test(rawPrice) ? Number(rawPrice) : 0;

	if (type !== 'request' && type !== 'service') errors.type = 'Dites si vous proposez ou si vous cherchez.';
	if (title.length < 4 || title.length > 80) errors.title = 'Donnez un titre de 4 à 80 caractères.';
	if (description.length < 10 || description.length > 1000)
		errors.description = 'Décrivez en quelques mots (10 à 1 000 caractères).';
	if (price < 1 || price > 100_000_000) errors.price = 'Indiquez un prix en FCFA, par exemple 10 000.';
	if (!Object.hasOwn(PRICE_UNITS, priceUnit)) errors.priceUnit = 'Choisissez à quoi correspond le prix.';
	if (!isCity(city)) errors.city = 'Choisissez une ville.';
	if (district.length < 2 || district.length > 60) errors.district = 'Indiquez le quartier.';
	if (!Object.hasOwn(DURATIONS, duration)) errors.duration = 'Choisissez une durée.';
	else if (duration === 'cdi' && type === 'service')
		errors.duration = "Un poste CDI se publie avec « Je cherche quelqu'un ».";
	if (!category) errors.category = 'Choisissez une catégorie.';
	else if (category.kind === 'job' && duration !== 'cdi')
		errors.category = 'Cette catégorie est réservée aux postes CDI.';

	if (Object.keys(errors).length) return { ok: false, errors };
	return {
		ok: true,
		value: {
			type: type as OfferType,
			category: category!.slug,
			title,
			description,
			price,
			priceUnit: priceUnit as PriceUnit,
			duration: duration as Duration,
			city,
			district
		}
	};
}

const searchText = (o: OfferInput) =>
	normalizeText([o.title, categoryBySlug(o.category)?.label, categoryBySlug(o.category)?.words, o.description, o.duration === 'cdi' ? 'emploi cdi' : ''].join(' '));

export async function createOffer(
	db: Db,
	userId: string,
	input: OfferInput & { photo?: string | null },
	submissionKey: string,
	now = new Date()
): Promise<string> {
	const [created] = await db
		.insert(offers)
		.values({
			...input,
			authorId: userId,
			searchText: searchText(input),
			submissionKey,
			createdAt: now,
			expiresAt: new Date(now.getTime() + LIFE)
		})
		.onConflictDoNothing({ target: [offers.authorId, offers.submissionKey] })
		.returning({ id: offers.id });
	if (created) return created.id;
	const [existing] = await db
		.select({ id: offers.id })
		.from(offers)
		.where(and(eq(offers.authorId, userId), eq(offers.submissionKey, submissionKey)));
	return existing.id;
}

async function change(db: Db, userId: string, offerId: string, values: Partial<typeof offers.$inferInsert>) {
	const [changed] = await db
		.update(offers)
		.set(values)
		.where(and(eq(offers.id, offerId), eq(offers.authorId, userId), ne(offers.status, 'removed')))
		.returning({ id: offers.id });
	if (!changed) throw new Forbidden();
}

/** Les candidats sont prévenus si ce qu'ils ont accepté change. */
export async function updateOffer(db: Db, userId: string, offerId: string, input: OfferInput & { photo?: string | null }, now = new Date()): Promise<Notice[]> {
	return db.transaction(async (tx) => {
		const [before] = await tx.select().from(offers).where(eq(offers.id, offerId)).for('update');
		const candidates = before ? await tx.select().from(applications).where(and(eq(applications.offerId, offerId), inArray(applications.status, ['sent', 'chosen']))) : [];
		if (before?.authorId === userId && candidates.length && before.type !== input.type) throw new Refused('Des personnes ont déjà postulé : gardez « Je cherche quelqu’un ».');
		await change(tx, userId, offerId, { ...input, searchText: searchText(input) });
		if (!(['price', 'priceUnit', 'duration', 'city', 'district'] as const).some((k) => before[k] !== input[k])) return [];
		return addNotices(tx, candidates.map((a) => ({ userId: a.userId, kind: 'changed', data: { offerId, title: input.title } })), now);
	});
}
export const closeOffer = (db: Db, userId: string, offerId: string) => change(db, userId, offerId, { status: 'closed' });
/** Remet en ligne pour 30 jours. Les candidats écartés par un choix précédent redeviennent possibles. */
export async function renewOffer(db: Db, userId: string, offerId: string, now = new Date()): Promise<Notice[]> {
	return db.transaction(async (tx) => {
		await change(tx, userId, offerId, { status: 'open', expiresAt: new Date(now.getTime() + LIFE) });
		const [offer] = await tx.select({ title: offers.title }).from(offers).where(eq(offers.id, offerId));
		const move = (from: 'rejected' | 'chosen', to: 'sent' | 'rejected') =>
			tx.update(applications).set({ status: to, decidedAt: to === 'sent' ? null : now }).where(and(eq(applications.offerId, offerId), eq(applications.status, from))).returning({ userId: applications.userId });
		const back = await move('rejected', 'sent');
		const dropped = await move('chosen', 'rejected');
		const notice = (kind: 'reopened' | 'unchosen') => (a: { userId: string }): Notice => ({ userId: a.userId, kind, data: { offerId, title: offer.title } });
		return addNotices(tx, [...back.map(notice('reopened')), ...dropped.map(notice('unchosen'))], now);
	});
}

export type OfferState = 'open' | 'filled' | 'closed' | 'expired' | 'removed';
export const offerState = (o: { status: Exclude<OfferState, 'expired'>; expiresAt: Date }, now = new Date()): OfferState =>
	o.status === 'open' && o.expiresAt <= now ? 'expired' : o.status;

export async function getOffer(db: Db, id: string) {
	const [row] = await db
		.select({
			offer: offers,
			author: { id: users.id, name: users.name, city: users.city, district: users.district, photo: users.photo }
		})
		.from(offers)
		.innerJoin(users, eq(users.id, offers.authorId))
		.where(and(eq(offers.id, id), ne(offers.status, 'removed'), isNull(users.suspendedAt)));
	return row && (!row.offer.example || examplesOn()) ? row : null;
}

export const offersOf = (db: Db, userId: string) =>
	db
		.select()
		.from(offers)
		.where(and(eq(offers.authorId, userId), ne(offers.status, 'removed')))
		.orderBy(desc(offers.createdAt));
