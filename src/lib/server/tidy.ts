import { and, eq, isNotNull } from 'drizzle-orm';
import type { Db } from './db';
import { businesses, businessPhotos, offers, users } from './db/schema';
import { dropPhoto } from './photos';

async function photosOf(db: Db, userId: string): Promise<string[]> {
	const rows = await Promise.all([
		db.select({ photo: users.photo }).from(users).where(eq(users.id, userId)),
		db.select({ photo: offers.photo }).from(offers).where(and(eq(offers.authorId, userId), isNotNull(offers.photo))),
		db.select({ photo: businessPhotos.photo }).from(businessPhotos).innerJoin(businesses, eq(businesses.id, businessPhotos.businessId)).where(eq(businesses.ownerId, userId))
	]);
	return rows.flat().flatMap((r) => r.photo ?? []);
}
/** Fait une opération, puis efface les fichiers des photos que la personne n'utilise plus : leur ancienne adresse ne marche plus. */
export async function tidyPhotos<T>(db: Db, userId: string, work: () => Promise<T>): Promise<T> {
	const before = await photosOf(db, userId);
	const result = await work();
	const kept = new Set(await photosOf(db, userId));
	// L'opération est déjà faite : un fichier impossible à effacer est signalé, sans la faire échouer.
	for (const name of before) if (!kept.has(name)) await dropPhoto(name).catch((e) => console.error('Photo non effacée', name, e));
	return result;
}
