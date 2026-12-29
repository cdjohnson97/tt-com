import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSession, devicesOf, endOtherSessions, endSession, readVerifiedPhone, requestCode, safeReturn, signVerifiedPhone, userFromSession, verifyCode } from '../../src/lib/server/auth';
import { createDb, type Db } from '../../src/lib/server/db';
import { applications, conversations, loginCodes, messages, notifications, offers, rateLimits, sessions, users } from '../../src/lib/server/db/schema';
import { addExamples } from '../../src/lib/server/examples';
import { closeOffer, createOffer, Forbidden, getOffer, offerState, renewOffer, updateOffer, validateOffer, type OfferInput } from '../../src/lib/server/offers';
import { allow } from '../../src/lib/server/limits';
import { checkPin, isWeakPin, setPin, signInWithPin, validatePin } from '../../src/lib/server/pin';
import { BadPhoto, dropPhoto, MAX_PHOTO, readPhoto, savePhoto } from '../../src/lib/server/photos';
import { searchOffers } from '../../src/lib/server/search';
import { deviceName } from '../../src/lib/server/session';
import { createUser, deleteAccount, publicProfile } from '../../src/lib/server/users';

let db: Db;
let grace: string;
let patrick: string;
const T0 = new Date('2026-12-22T10:00:00Z');
const after = (seconds: number) => new Date(T0.getTime() + seconds * 1000);
const PHONE = '+242066124589';
const profile = { name: 'Grace Moukoko', city: 'Brazzaville', district: 'Bacongo', trades: ['menage'] };
const base: OfferInput = {
	type: 'request', category: 'plomberie', title: 'Plombier pour une fuite', description: 'Une fuite sous un évier.',
	price: 10000, priceUnit: 'mission', duration: 'hours', city: 'Brazzaville', district: 'Bacongo'
};

beforeAll(async () => { db = await createDb(); }, 60_000);
beforeEach(async () => {
	for (const t of [applications, messages, conversations, notifications, offers, sessions, loginCodes, rateLimits, users]) await db.delete(t);
	grace = await createUser(db, PHONE, profile);
	patrick = await createUser(db, '+242055550000', { ...profile, name: 'Patrick Ngoma' });
});

describe('code reçu', () => {
	let sent: string[] = [];
	const ask = (at = T0, phone = PHONE) => requestCode(db, phone, at, undefined, async (_, text) => { sent.push(text.match(/\d{6}/)![0]); });
	const wrong = () => (sent.at(-1) === '000000' ? '111111' : '000000');
	beforeEach(() => { sent = []; });

	it('connecte une seule fois avec le bon code', async () => {
		await ask();
		expect(await verifyCode(db, PHONE, sent[0], after(5))).toEqual({ ok: true, userId: grace });
		expect(await verifyCode(db, PHONE, sent[0], after(6))).toEqual({ ok: false, reason: 'expired' });
	});
	it('reconnaît un nouveau numéro', async () => {
		await ask(T0, '+242061111111');
		expect(await verifyCode(db, '+242061111111', sent[0], after(5))).toEqual({ ok: true, userId: null });
	});
	it('expire après 10 minutes', async () => {
		await ask();
		expect(await verifyCode(db, PHONE, sent[0], after(601))).toEqual({ ok: false, reason: 'expired' });
	});
	it('bloque au sixième essai, même avec le bon code', async () => {
		await ask();
		for (let i = 0; i < 5; i++) expect(await verifyCode(db, PHONE, wrong(), after(5))).toEqual({ ok: false, reason: 'wrong' });
		expect(await verifyCode(db, PHONE, sent[0], after(6))).toEqual({ ok: false, reason: 'too_many' });
	});
	it('attend 60 secondes entre deux envois', async () => {
		await ask();
		expect(await ask(after(59))).toEqual({ ok: false, reason: 'too_soon' });
		expect(await ask(after(60))).toEqual({ ok: true, notices: [] });
	});
	it('refuse un sixième envoi dans la journée', async () => {
		for (let i = 0; i < 5; i++) expect((await ask(after(i * 60))).ok).toBe(true);
		expect(await ask(after(300))).toEqual({ ok: false, reason: 'daily_limit' });
	});
	it("n'enregistre ni le code ni le jeton en clair", async () => {
		await ask();
		const token = await createSession(db, grace);
		expect(JSON.stringify(await db.select().from(loginCodes))).not.toContain(`"${sent[0]}"`);
		expect(JSON.stringify(await db.select().from(sessions))).not.toContain(token);
	});
});

describe('session', () => {
	it('retrouve la personne puis se ferme', async () => {
		const token = await createSession(db, grace);
		expect((await userFromSession(db, token))?.id).toBe(grace);
		await endSession(db, token);
		expect(await userFromSession(db, token)).toBeNull();
	});
	it('refuse une preuve de numéro modifiée ou trop ancienne', () => {
		const proof = signVerifiedPhone(PHONE, T0);
		expect(readVerifiedPhone(proof, after(60))).toBe(PHONE);
		expect(readVerifiedPhone(proof.replace('066124589', '066124580'), after(60))).toBeNull();
		expect(readVerifiedPhone(proof, after(1801))).toBeNull();
	});
	it.each(['//mal.com', '/\\mal.com', 'https://mal.com', '', null])('ne renvoie pas vers « %s »', (p) => {
		expect(safeReturn(p)).toBe('/');
	});
	it('garde un chemin interne', () => expect(safeReturn('/publier?a=1')).toBe('/publier?a=1'));
});

describe('code secret', () => {
	const PIN = '730184';
	const login = (pin = PIN, at = after(60), phone = PHONE, ip?: string) => signInWithPin(db, phone, pin, at, ip);
	const wrong = { ok: false, reason: 'wrong' };
	beforeEach(() => setPin(db, grace, PIN, T0));

	it('connecte avec le bon code et remet les essais à zéro', async () => {
		for (let i = 0; i < 4; i++) expect(await login('918273')).toEqual(wrong);
		expect(await login()).toEqual({ ok: true, userId: grace });
		for (let i = 0; i < 4; i++) await login('918273');
		expect(await login()).toEqual({ ok: true, userId: grace });
	});
	it('bloque après 5 erreurs, même envoyées ensemble, jusqu’à un nouveau code', async () => {
		await Promise.all(Array.from({ length: 5 }, () => login('918273')));
		expect(await login()).toEqual(wrong);
		expect(await checkPin(db, grace, PIN)).toBe(false);
		await setPin(db, grace, '640917', T0);
		expect(await login('640917')).toEqual({ ok: true, userId: grace });
		expect(await login()).toEqual(wrong);
	});
	it('répond pareil pour un numéro inconnu ou sans code secret', async () => {
		expect(await login(PIN, after(60), '+242069999999')).toEqual(wrong);
		expect(await login(PIN, after(60), '+242055550000')).toEqual(wrong);
	});
	it('demande de prouver le numéro après six mois d’absence', async () => {
		expect(await login(PIN, after(179 * 86400))).toEqual({ ok: true, userId: grace });
		expect(await login(PIN, after(181 * 86400))).toEqual({ ok: false, reason: 'stale' });
	});
	it('limite les essais venant d’une même adresse', async () => {
		await db.insert(rateLimits).values({ key: 'x', windowStart: T0, count: 1 });
		expect(await allow(db, 'x', 2, 3_600_000, T0)).toBe(true);
		expect(await allow(db, 'x', 2, 3_600_000, after(5))).toBe(false);
		expect(await allow(db, 'x', 2, 3_600_000, after(3600))).toBe(true);
	});
	it('n’est jamais enregistré en clair et part avec le compte', async () => {
		const stored = async () => (await db.select().from(users)).find((u) => u.id === grace)!.pinHash;
		expect(await stored()).not.toContain(PIN);
		await deleteAccount(db, grace);
		expect(await stored()).toBeNull();
		expect(await login()).toEqual(wrong);
	});
	it('garde l’appareil où l’on change son code', async () => {
		const here = await createSession(db, grace), there = await createSession(db, grace);
		await setPin(db, grace, '640917', new Date(), here);
		expect(await userFromSession(db, here)).not.toBeNull();
		expect(await userFromSession(db, there)).toBeNull();
	});
	it('déconnecte tous les appareils quand il change', async () => {
		const token = await createSession(db, grace);
		await setPin(db, grace, '640917');
		expect(await userFromSession(db, token)).toBeNull();
	});
	it.each(['000000', '123456', '654321', '890123', '121212', '123123', '112233', '124589'])('refuse le code facile %s', (pin) => {
		expect(isWeakPin(pin, PHONE)).toBe(true);
	});
	it('accepte un code ordinaire et vérifie la répétition', () => {
		const form = (pin: string, pin2 = pin) => { const f = new FormData(); f.set('pin', pin); f.set('pin2', pin2); return f; };
		expect(validatePin(form(PIN), PHONE)).toEqual({ ok: true, pin: PIN });
		expect(validatePin(form(PIN, '730185'), PHONE)).toMatchObject({ ok: false, errors: { pin2: expect.any(String) } });
		for (const bad of ['', '12345', '7301849', '73018a', '٧٣٠١٨٤']) expect(validatePin(form(bad), PHONE)).toMatchObject({ ok: false, errors: { pin: expect.any(String) } });
	});
});

describe('appareils', () => {
	it('prolonge la connexion quand on s’en sert, sinon elle finit après 90 jours', async () => {
		const day = 86400, used = await createSession(db, grace, T0), idle = await createSession(db, grace, T0);
		expect(await userFromSession(db, used, after(80 * day))).not.toBeNull();
		expect(await userFromSession(db, used, after(160 * day))).not.toBeNull();
		expect(await userFromSession(db, idle, after(91 * day))).toBeNull();
	});
	it('liste les appareils et déconnecte les autres, sans toucher aux autres comptes', async () => {
		const here = await createSession(db, grace, T0, 'Android, Chrome'), there = await createSession(db, grace, after(60), 'Windows, Edge');
		const someone = await createSession(db, patrick, T0);
		expect((await devicesOf(db, grace, here, after(90))).map((d) => [d.device, d.current])).toEqual([['Android, Chrome', true], ['Windows, Edge', false]]);
		await endOtherSessions(db, grace, here);
		expect(await userFromSession(db, there, after(90))).toBeNull();
		expect(await userFromSession(db, here, after(90))).not.toBeNull();
		expect(await userFromSession(db, someone, after(90))).not.toBeNull();
	});
	it('nomme l’appareil simplement', () => {
		expect(deviceName('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/141.0 Mobile Safari/537.36')).toBe('Android, Chrome');
		expect(deviceName('')).toBe('Appareil inconnu');
	});
});

describe('profil', () => {
	it('ne montre jamais le numéro', async () => {
		const p = await publicProfile(db, grace);
		expect(p?.name).toBe('Grace Moukoko');
		expect(JSON.stringify(p)).not.toContain('066124589');
	});
	it('efface tout à la suppression et libère le numéro', async () => {
		const token = await createSession(db, grace);
		const id = await createOffer(db, grace, base, 'a', T0);
		await deleteAccount(db, grace);
		expect(await publicProfile(db, grace)).toBeNull();
		expect(await getOffer(db, id)).toBeNull();
		expect(await userFromSession(db, token)).toBeNull();
		expect(JSON.stringify(await db.select().from(users))).not.toContain('Grace');
		expect(await createUser(db, PHONE, profile)).not.toBe(grace);
	});
});

describe('formulaire d’offre', () => {
	const form = (changes: Record<string, string> = {}) => {
		const f = new FormData();
		for (const [k, v] of Object.entries({ ...base, price: '10 000', ...changes })) f.set(k, String(v));
		return f;
	};
	it('lit un prix avec espaces', () => {
		expect(validateOffer(form())).toEqual({ ok: true, value: base });
		expect(validateOffer(form({ price: '10\u00a0000' }))).toMatchObject({ ok: true, value: { price: 10000 } });
	});
	it.each(['0', '', '-500', '12,5', 'gratuit'])('refuse le prix « %s »', (price) => {
		expect(validateOffer(form({ price }))).toMatchObject({ ok: false, errors: { price: expect.any(String) } });
	});
	it('refuse un service proposé en CDI', () => {
		expect(validateOffer(form({ type: 'service', duration: 'cdi' }))).toMatchObject({ ok: false, errors: { duration: expect.any(String) } });
	});
	it('refuse des valeurs inventées', () => {
		expect(validateOffer(form({ city: 'constructor', category: 'x', priceUnit: 'toString' }))).toMatchObject({
			ok: false, errors: { city: expect.any(String), category: expect.any(String), priceUnit: expect.any(String) }
		});
	});
});

describe('offre', () => {
	it('un double appui ne publie qu’une offre', async () => {
		const ids = await Promise.all([createOffer(db, grace, base, 'k', T0), createOffer(db, grace, base, 'k', T0)]);
		expect(ids[0]).toBe(ids[1]);
		expect(await db.select().from(offers)).toHaveLength(1);
	});
	it('expire à 30 jours et se renouvelle', async () => {
		const id = await createOffer(db, grace, base, 'k', T0);
		const day30 = after(30 * 86400);
		expect(offerState((await getOffer(db, id))!.offer, after(30 * 86400 - 1))).toBe('open');
		expect(offerState((await getOffer(db, id))!.offer, day30)).toBe('expired');
		await renewOffer(db, grace, id, day30);
		expect(offerState((await getOffer(db, id))!.offer, after(60 * 86400 - 1))).toBe('open');
	});
	it('seul son auteur la change', async () => {
		const id = await createOffer(db, grace, base, 'k', T0);
		await expect(updateOffer(db, patrick, id, { ...base, price: 1 })).rejects.toThrow(Forbidden);
		await expect(closeOffer(db, patrick, id)).rejects.toThrow(Forbidden);
		await expect(renewOffer(db, patrick, id)).rejects.toThrow(Forbidden);
		expect((await getOffer(db, id))!.offer).toMatchObject({ price: 10000, status: 'open' });
	});
});

describe('recherche', () => {
	const add = (changes: Partial<OfferInput>, at = T0) => createOffer(db, grace, { ...base, ...changes }, crypto.randomUUID(), at);
	const titles = async (q: Parameters<typeof searchOffers>[1], at = after(10)) => (await searchOffers(db, q, at)).map((o) => o.title);
	it('ignore les accents et supporte une faute', async () => {
		await add({});
		await add({ title: 'Ménage complet', category: 'menage', description: 'Trois pièces à nettoyer.' });
		expect(await titles({ text: 'menage' })).toEqual(['Ménage complet']);
		expect(await titles({ text: 'je cherche un plombié' })).toEqual(['Plombier pour une fuite']);
		expect(await titles({ text: 'plonbier' })).toEqual(['Plombier pour une fuite']);
	});
	it('met le quartier d’abord et reste dans la ville', async () => {
		await add({ title: 'A Bacongo' });
		await add({ title: 'A Moungali', district: 'Moungali' }, after(5));
		await add({ title: 'A Pointe-Noire', city: 'Pointe-Noire', district: 'Tié-Tié' }, after(6));
		expect(await titles({ city: 'Brazzaville', district: 'Bacongo' })).toEqual(['A Bacongo', 'A Moungali']);
	});
	it('cache les offres fermées et expirées', async () => {
		const id = await add({});
		expect(await titles({}, after(30 * 86400))).toEqual([]);
		await closeOffer(db, grace, id);
		expect(await titles({})).toEqual([]);
	});
	it('filtre par prix et par type', async () => {
		await add({});
		await add({ title: 'Vendeur en boutique', category: 'vente', duration: 'cdi', price: 110000, priceUnit: 'month' });
		expect(await titles({ maxPrice: 10000 })).toEqual(['Plombier pour une fuite']);
		expect(await titles({ kind: 'cdi' })).toEqual(['Vendeur en boutique']);
		expect(await titles({ kind: 'mission' })).toEqual(['Plombier pour une fuite']);
	});
	it('traite % et _ comme du texte', async () => {
		await add({});
		expect(await titles({ text: 'zzz%' })).toEqual([]);
		expect(await titles({ text: 'pl_mbier zzz' })).toEqual([]);
	});
});

describe('photo', () => {
	const uploads = mkdtempSync(join(tmpdir(), 'tt-photos-'));
	beforeAll(() => { process.env.UPLOADS_DIR = uploads; });
	it('refuse un faux JPG et un fichier trop lourd', async () => {
		await expect(savePhoto(new File(['bonjour'], 'photo.jpg', { type: 'image/jpeg' }))).rejects.toThrow(BadPhoto);
		await expect(savePhoto(new File([new Uint8Array(MAX_PHOTO + 1)], 'a.jpg'))).rejects.toThrow(/trop lourde/);
	});
	it('allège la photo et retire ses métadonnées', async () => {
		const noise = Buffer.from(Array.from({ length: 900 * 900 * 3 }, (_, i) => (i * 7919) % 256));
		const jpg = await sharp(noise, { raw: { width: 900, height: 900, channels: 3 } })
			.withExif({ IFD3: { GPSLatitude: '4/1 15/1 0/1', GPSLatitudeRef: 'S' } }).jpeg().toBuffer();
		expect((await sharp(jpg).metadata()).exif).toBeDefined();
		const name = await savePhoto(new File([new Uint8Array(jpg)], 'a.jpg'));
		const small = readFileSync(join(uploads, `${name}-s.webp`));
		expect(small.length).toBeLessThan(40 * 1024);
		for (const f of [small, readFileSync(join(uploads, `${name}.webp`))]) expect((await sharp(f).metadata()).exif).toBeUndefined();
	});
	it('garde les photos dans la base quand l’hébergeur n’a pas de disque', async () => {
		const store = globalThis as unknown as { ttDb?: Promise<Db> };
		vi.stubEnv('PHOTOS_EN_BASE', '1');
		store.ttDb = Promise.resolve(db);
		try {
			const jpg = await sharp({ create: { width: 300, height: 300, channels: 3, background: '#fdb600' } }).jpeg().toBuffer();
			const name = await savePhoto(new File([new Uint8Array(jpg)], 'a.jpg'));
			expect((await sharp((await readPhoto(name))!).metadata()).width).toBe(300);
			expect((await sharp((await readPhoto(`${name}-s`))!).metadata()).width).toBe(240);
			await dropPhoto(name);
			expect([await readPhoto(name), await readPhoto(`${name}-s`)]).toEqual([null, null]);
		} finally { store.ttDb = undefined; vi.unstubAllEnvs(); }
	});
});

describe('exemples', () => {
	afterEach(() => { vi.unstubAllEnvs(); });
	it('ne se voient que pendant les essais, sans toucher aux vraies offres', async () => {
		const real = await createOffer(db, grace, base, 'vraie', T0);
		await addExamples(db, after(5));
		await addExamples(db, after(6));
		const sample = (await db.select().from(offers)).find((o) => o.example)!;
		expect((await searchOffers(db, {}, after(10))).map((o) => o.id)).toEqual([real]);
		expect(await getOffer(db, sample.id)).toBeNull();
		expect(await publicProfile(db, sample.authorId)).toBeNull();
		vi.stubEnv('NODE_ENV', 'development');
		expect(await searchOffers(db, {}, after(10))).toHaveLength(11);
		expect(await getOffer(db, sample.id)).not.toBeNull();
		vi.stubEnv('NODE_ENV', 'production');
		expect(await searchOffers(db, {}, after(10))).toHaveLength(1);
	});
});
