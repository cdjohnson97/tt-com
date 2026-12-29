import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { eq, inArray } from 'drizzle-orm';
import sharp from 'sharp';
import { getDb } from './db';
import { photos } from './db/schema';

/** Sans disque durable, les photos vont dans la base. */
const inDb = () => process.env.PHOTOS_EN_BASE === '1';
const dir = () => process.env.UPLOADS_DIR ?? 'data/uploads';
export const MAX_PHOTO = 8 * 1024 * 1024;
const THUMB_MAX = 40 * 1024;

export class BadPhoto extends Error {}

/** Réencode la photo : seule l'image est gardée, pas la position GPS ni les autres métadonnées. */
export async function savePhoto(file: File): Promise<string> {
	if (file.size > MAX_PHOTO) throw new BadPhoto('Cette photo est trop lourde (8 Mo au maximum).');
	const source = Buffer.from(await file.arrayBuffer());
	const name = randomUUID();
	let large: Buffer, small: Buffer = Buffer.alloc(0);
	try {
		const format = (await sharp(source).metadata()).format as string;
		if (!['jpeg', 'png', 'webp', 'heif', 'avif'].includes(format)) throw new Error(format);
		const base = () => sharp(source, { limitInputPixels: 50_000_000 }).rotate();
		large = await base().resize(1080, 1080, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 72 }).toBuffer();
		for (const quality of [70, 50, 30, 15]) {
			small = await base().resize(240, 240, { fit: 'cover' }).webp({ quality }).toBuffer();
			if (small.length < THUMB_MAX) break;
		}
	} catch {
		throw new BadPhoto("Ce fichier n'est pas une photo lisible. Essayez une image JPG ou PNG.");
	}
	if (inDb()) await (await getDb()).insert(photos).values([{ name, data: large }, { name: `${name}-s`, data: small }]);
	else {
		await mkdir(/*turbopackIgnore: true*/ dir(), { recursive: true });
		await Promise.all([writeFile(join(/*turbopackIgnore: true*/ dir(), `${name}.webp`), large), writeFile(join(/*turbopackIgnore: true*/ dir(), `${name}-s.webp`), small)]);
	}
	return name;
}

export async function readPhoto(name: string): Promise<Buffer | null> {
	if (!/^[0-9a-f-]{36}(-s)?$/.test(name)) return null;
	if (inDb()) {
		const [row] = await (await getDb()).select({ data: photos.data }).from(photos).where(eq(photos.name, name));
		return row ? Buffer.from(row.data) : null;
	}
	return readFile(join(/*turbopackIgnore: true*/ dir(), `${name}.webp`)).catch(() => null);
}

export async function dropPhoto(name: string) {
	if (!/^[0-9a-f-]{36}$/.test(name)) return;
	if (inDb()) {
		await (await getDb()).delete(photos).where(inArray(photos.name, [name, `${name}-s`]));
		return;
	}
	await Promise.all(['', '-s'].map((size) => rm(join(/*turbopackIgnore: true*/ dir(), `${name}${size}.webp`), { force: true })));
}
