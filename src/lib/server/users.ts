import { and, eq, inArray, isNull, or } from 'drizzle-orm';
import type { Notice } from '../notices';
import { closeBusiness } from './admin';
import type { Db } from './db';
import { examplesOn } from './examples';
import { categoryBySlug, isCity } from './lists';
import { Refused } from './refused';
import { applications, blocks, businesses, businessHours, businessPhotos, businessPrices, notifications, offers, sessions, users } from './db/schema';

export type ProfileInput = { name: string; city: string; district: string; trades: string[] };
export type PublicProfile = {
	id: string;
	name: string;
	city: string;
	district: string;
	trades: string[];
	photo: string | null;
	createdAt: Date;
	example: boolean;
};

export function validateProfile(form: FormData) {
	const s = (k: string) => String(form.get(k) ?? '').trim().replace(/\s+/g, ' ');
	const value: ProfileInput = {
		name: s('name'),
		city: s('city'),
		district: s('district'),
		trades: [...new Set(form.getAll('trades').map(String))].filter((t) => categoryBySlug(t)).slice(0, 5)
	};
	const errors: Record<string, string> = {};
	if (value.name.length < 2 || value.name.length > 60) errors.name = 'Indiquez votre nom (2 à 60 lettres).';
	if (!isCity(value.city)) errors.city = 'Choisissez votre ville.';
	if (value.district.length < 2 || value.district.length > 60) errors.district = 'Indiquez votre quartier.';
	return Object.keys(errors).length ? { ok: false as const, errors } : { ok: true as const, value };
}

export async function createUser(db: Db, phone: string, input: ProfileInput): Promise<string> {
	const [created] = await db
		.insert(users)
		.values({ phone, ...input, adult: true })
		.onConflictDoNothing({ target: users.phone })
		.returning({ id: users.id });
	if (created) return created.id;
	const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.phone, phone));
	return existing.id;
}

export async function updateProfile(db: Db, userId: string, input: ProfileInput & { photo?: string }) {
	await db.update(users).set(input).where(eq(users.id, userId));
}

export async function publicProfile(db: Db, id: string): Promise<PublicProfile | null> {
	const [u] = await db
		.select({
			id: users.id,
			name: users.name,
			city: users.city,
			district: users.district,
			trades: users.trades,
			photo: users.photo,
			createdAt: users.createdAt,
			example: users.example
		})
		.from(users)
		.where(and(eq(users.id, id), isNull(users.deletedAt), isNull(users.suspendedAt)));
	return u && (!u.example || examplesOn()) ? u : null;
}

export async function deleteAccount(db: Db, userId: string, now = new Date()): Promise<Notice[]> {
	return db.transaction(async (tx) => {
		const [me] = await tx.select({ role: users.role, totp: users.totpSecret }).from(users).where(eq(users.id, userId));
		// Sinon, une personne qui aurait volé la carte SIM effacerait le compte pour enregistrer sa propre application.
		if (me?.role === 'admin' && me.totp) throw new Refused("Un compte d'administration ne se supprime pas ici. Voir le mode d'emploi.");
		const [shop] = await tx.select({ id: businesses.id }).from(businesses).where(eq(businesses.ownerId, userId));
		// Le nom et l'historique des paiements restent ; tout ce qui décrit le commerce est effacé.
		const notices = shop ? await closeBusiness(tx, shop.id, now) : [];
		if (shop) {
			for (const t of [businessPhotos, businessPrices, businessHours]) await tx.delete(t).where(eq(t.businessId, shop.id));
			await tx.update(businesses).set({ description: '', landmark: null, district: '', searchText: '' }).where(eq(businesses.id, shop.id));
		}
		await tx.update(offers).set({ status: 'removed', photo: null }).where(eq(offers.authorId, userId));
		await tx.update(applications).set({ status: 'withdrawn', decidedAt: now }).where(and(eq(applications.userId, userId), inArray(applications.status, ['sent', 'chosen'])));
		await tx.delete(notifications).where(eq(notifications.userId, userId));
		await tx.delete(blocks).where(or(eq(blocks.blockerId, userId), eq(blocks.blockedId, userId)));
		await tx.delete(sessions).where(eq(sessions.userId, userId));
		await tx
			.update(users)
			.set({ phone: null, name: 'Compte supprimé', city: '', district: '', trades: [], photo: null, pinHash: null, role: 'user', deletedAt: now })
			.where(eq(users.id, userId));
		return notices;
	});
}

export async function userByPhone(db: Db, phone: string) {
	const [u] = await db.select({ id: users.id, name: users.name, role: users.role, lastActiveAt: users.lastActiveAt }).from(users).where(and(eq(users.phone, phone), isNull(users.deletedAt)));
	return u ?? null;
}
