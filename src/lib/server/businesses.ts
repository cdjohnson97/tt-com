import { and, asc, count, desc, eq, gte, inArray, isNull, lte, ne, notInArray, sql, type SQL } from 'drizzle-orm';
import { SERVICE_TO_BUSINESS } from '../catalog';
import { congoDate } from '../format';
import { toSlots, type Day } from '../hours';
import { normalizeText } from '../text';
import type { Db } from './db';
import { businesses, businessHours, businessPhotos, businessPrices, businessVisits, conversations, partnerships, promoCodes, promotions } from './db/schema';
import { notSuspended, whole } from './db/whole';
import { examplesOn } from './examples';
import { businessCategory, isCity } from './lists';
import { Refused } from './refused';
import { searchWords, wordMatch } from './search';

export const MAX_PHOTOS = 5;
const MAX_PRICES = 20;
export type BusinessInput = { name: string; category: string; city: string; district: string; landmark: string | null; description: string; prices: { service: string; price: number }[]; week: Day[] };

export const readPrice = (raw: unknown) => {
	const s = String(raw ?? '').replace(/\s/g, '');
	const n = /^\d{1,9}$/.test(s) ? Number(s) : 0;
	return n >= 1 && n <= 100_000_000 ? n : null;
};

export function validateBusiness(form: FormData, week: Day[] | null): { ok: true; value: BusinessInput } | { ok: false; errors: Record<string, string> } {
	const line = (k: string) => String(form.get(k) ?? '').trim().replace(/\s+/g, ' ');
	const errors: Record<string, string> = {};
	const name = line('name'), city = line('city'), district = line('district'), landmark = line('landmark'), description = String(form.get('description') ?? '').trim();
	const category = businessCategory(line('category'));
	if (name.length < 2 || name.length > 80) errors.name = 'Indiquez le nom du commerce (2 à 80 lettres).';
	if (!category) errors.category = 'Choisissez une catégorie.';
	if (!isCity(city)) errors.city = 'Choisissez une ville.';
	if (district.length < 2 || district.length > 60) errors.district = 'Indiquez le quartier.';
	if (landmark.length > 120) errors.landmark = 'Le repère est trop long (120 caractères au maximum).';
	if (description.length < 10 || description.length > 1000) errors.description = 'Présentez votre commerce (10 à 1 000 caractères).';
	if (!week) errors.hours = 'Pour chaque jour ouvert, indiquez l’ouverture et la fermeture.';
	const services = form.getAll('service').map((s) => String(s).trim().replace(/\s+/g, ' ')), amounts = form.getAll('prix').map(String);
	const prices: BusinessInput['prices'] = [];
	services.forEach((service, i) => {
		if (!service && !(amounts[i] ?? '').trim()) return;
		const price = readPrice(amounts[i]);
		if (!service || service.length > 80 || !price) errors.prices = 'Chaque ligne de prix a besoin d’un service et d’un montant en FCFA.';
		else prices.push({ service, price });
	});
	if (prices.length > MAX_PRICES) errors.prices = `${MAX_PRICES} prix au maximum.`;
	if (Object.keys(errors).length) return { ok: false, errors };
	return { ok: true, value: { name, category: category!.slug, city, district, landmark: landmark || null, description, prices, week: week! } };
}

/** Crée ou modifie la fiche d'une personne. Une fiche refusée puis corrigée repart en validation. */
export async function saveBusiness(db: Db, ownerId: string, v: BusinessInput, now = new Date()): Promise<string> {
	const { prices, week, ...fields } = v;
	const kind = businessCategory(v.category)!;
	const values = { ...fields, searchText: normalizeText([v.name, kind.label, kind.words, v.description, ...prices.map((p) => p.service)].join(' ')), updatedAt: now };
	return db.transaction(async (tx) => {
		const [saved] = await tx
			.insert(businesses)
			.values({ ...values, ownerId, createdAt: now })
			.onConflictDoUpdate({
				target: businesses.ownerId,
				set: { ...values, status: sql`case when ${businesses.status} = 'rejected' then 'pending' else ${businesses.status} end`, rejectionReason: null },
				setWhere: ne(businesses.status, 'removed')
			})
			.returning({ id: businesses.id });
		if (!saved) throw new Refused('Cette fiche a été retirée par TT.com. Elle ne peut plus être modifiée.');
		await tx.delete(businessPrices).where(eq(businessPrices.businessId, saved.id));
		await tx.delete(businessHours).where(eq(businessHours.businessId, saved.id));
		if (prices.length) await tx.insert(businessPrices).values(prices.map((p, position) => ({ ...p, position, businessId: saved.id })));
		const slots = toSlots(week);
		if (slots.length) await tx.insert(businessHours).values(slots.map((s) => ({ ...s, businessId: saved.id })));
		return saved.id;
	});
}
export async function addBusinessPhoto(db: Db, ownerId: string, photo: string, now = new Date()) {
	await db.transaction(async (tx) => {
		const [b] = await tx.select().from(businesses).where(eq(businesses.ownerId, ownerId)).for('update');
		if (!b || b.status === 'removed') throw new Refused('Créez d’abord la fiche de votre commerce.');
		const taken = (await tx.select({ n: businessPhotos.position }).from(businessPhotos).where(eq(businessPhotos.businessId, b.id))).map((p) => p.n);
		const position = [1, 2, 3, 4, 5].find((n) => !taken.includes(n));
		if (!position) throw new Refused('Vous avez déjà 5 photos. Retirez-en une pour en ajouter une autre.');
		await tx.insert(businessPhotos).values({ businessId: b.id, photo, position });
		await tx.update(businesses).set({ updatedAt: now }).where(eq(businesses.id, b.id));
	});
}
export async function removeBusinessPhoto(db: Db, ownerId: string, photoId: string) {
	await db.delete(businessPhotos).where(and(eq(businessPhotos.id, photoId), inArray(businessPhotos.businessId, db.select({ id: businesses.id }).from(businesses).where(eq(businesses.ownerId, ownerId)))));
}

export const businessOf = async (db: Db, ownerId: string) => (await db.select().from(businesses).where(eq(businesses.ownerId, ownerId)))[0] ?? null;

const partnerOn = (today: string) => and(isNull(partnerships.stoppedAt), lte(partnerships.startsOn, today), gte(partnerships.endsOn, today));
/** Vrai si un partenariat payé est en cours aujourd'hui, à l'heure du Congo. */
export const isPartner = (now: Date) => whole(sql<boolean>`exists (select 1 from ${partnerships} where ${partnerships.businessId} = ${businesses.id} and ${partnerOn(congoDate(now))})`);
export async function currentPartnership(db: Db, businessId: string, now = new Date()) {
	return (await db.select().from(partnerships).where(and(eq(partnerships.businessId, businessId), partnerOn(congoDate(now)))))[0] ?? null;
}
export const partnershipsOf = (db: Db, businessId: string) => db.select().from(partnerships).where(eq(partnerships.businessId, businessId)).orderBy(desc(partnerships.startsOn));

/** Une fiche se voit une fois validée. Avant, seuls son propriétaire et l'administration la voient. */
export async function getBusiness(db: Db, id: string, viewer?: { id: string; role: string } | null, now = new Date()) {
	const [row] = await db.select({ business: businesses, partner: isPartner(now), shown: notSuspended(businesses.ownerId) }).from(businesses).where(eq(businesses.id, id));
	if (!row || (row.business.example && !examplesOn())) return null;
	const b = row.business;
	if (!row.shown && viewer?.role !== 'admin') return null;
	if (b.status !== 'approved' && viewer?.role !== 'admin' && !(viewer?.id === b.ownerId && b.status !== 'removed')) return null;
	const [photos, prices, hours] = await Promise.all([
		db.select().from(businessPhotos).where(eq(businessPhotos.businessId, id)).orderBy(asc(businessPhotos.position)),
		db.select().from(businessPrices).where(eq(businessPrices.businessId, id)).orderBy(asc(businessPrices.position)),
		db.select().from(businessHours).where(eq(businessHours.businessId, id)).orderBy(asc(businessHours.weekday), asc(businessHours.opens))
	]);
	return { business: b, partner: row.partner && b.status === 'approved', photos, prices, hours };
}

export type BusinessQuery = { text?: string; city?: string; district?: string; category?: string; limit?: number };
/**
 * Commerces d'une ville. Au plus deux partenaires passent en tête, et seulement pour une vraie recherche :
 * même quartier d'abord, puis chacun son tour. Les autres résultats suivent l'ordre normal.
 */
export async function searchBusinesses(db: Db, q: BusinessQuery, now = new Date()) {
	const where: (SQL | undefined)[] = [eq(businesses.status, 'approved'), notSuspended(businesses.ownerId)];
	if (!examplesOn()) where.push(eq(businesses.example, false));
	if (q.city) where.push(eq(businesses.city, q.city));
	const category = q.category && (SERVICE_TO_BUSINESS[q.category] ?? q.category);
	if (category) where.push(eq(businesses.category, category));
	const words = searchWords(q.text);
	for (const w of words) where.push(wordMatch(w, businesses.searchText));
	const near = q.district ? [sql`case when lower(${businesses.district}) = lower(${q.district}) then 0 else 1 end`] : [];
	const fields = {
		id: businesses.id, name: businesses.name, category: businesses.category, city: businesses.city, district: businesses.district, example: businesses.example, partner: isPartner(now),
		photo: whole(sql<string | null>`(select ${businessPhotos.photo} from ${businessPhotos} where ${businessPhotos.businessId} = ${businesses.id} order by ${businessPhotos.position} limit 1)`)
	};
	const turn = String(Math.floor(now.getTime() / 600_000));
	const featured = words.length || category
		? await db.select(fields).from(businesses).where(and(...where, isPartner(now))).orderBy(...near, sql`md5(${businesses.id}::text || ${turn})`).limit(2)
		: [];
	const others = await db
		.select(fields)
		.from(businesses)
		.where(and(...where, featured.length ? notInArray(businesses.id, featured.map((b) => b.id)) : undefined))
		.orderBy(...near, desc(businesses.createdAt))
		.limit(q.limit ?? 50);
	return { featured, others };
}
export type BusinessSummary = Awaited<ReturnType<typeof searchBusinesses>>['others'][number];

export async function countVisit(db: Db, businessId: string, visitorHash: string, viewerId?: string, now = new Date()) {
	const [b] = await db.select({ ownerId: businesses.ownerId }).from(businesses).where(and(eq(businesses.id, businessId), eq(businesses.status, 'approved')));
	if (!b || b.ownerId === viewerId) return;
	await db.insert(businessVisits).values({ businessId, day: congoDate(now), visitorHash }).onConflictDoNothing();
}

/** Les quatre chiffres du bilan, depuis un jour donné (compris). */
export async function report(db: Db, businessId: string, since: string) {
	const from = new Date(`${since}T00:00:00+01:00`);
	const codes = (at: typeof promoCodes.createdAt | typeof promoCodes.usedAt) =>
		db.select({ n: count() }).from(promoCodes).innerJoin(promotions, eq(promotions.id, promoCodes.promotionId)).where(and(eq(promotions.businessId, businessId), gte(at, from)));
	const [[views], [contacts], [asked], [used]] = await Promise.all([
		db.select({ n: count() }).from(businessVisits).where(and(eq(businessVisits.businessId, businessId), gte(businessVisits.day, since))),
		db.select({ n: count() }).from(conversations).where(and(eq(conversations.businessId, businessId), gte(conversations.createdAt, from))),
		codes(promoCodes.createdAt),
		codes(promoCodes.usedAt)
	]);
	return { views: views.n, contacts: contacts.n, asked: asked.n, used: used.n };
}
