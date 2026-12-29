import { eq, sql } from 'drizzle-orm';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { account, approve, codesSent, findAccounts, journal, setRole, startPartnership } from '../../src/lib/server/admin';
import { createSession, requestCode, userFromSession } from '../../src/lib/server/auth';
import { getBusiness, saveBusiness, searchBusinesses, type BusinessInput } from '../../src/lib/server/businesses';
import { contact, getConversation, sendMessage } from '../../src/lib/server/chat';
import { createDb, type Db } from '../../src/lib/server/db';
import { adminActions, categories, reports, users } from '../../src/lib/server/db/schema';
import { addCategory, addCity, categoriesOf, editCategory, editCity, isCity, lists } from '../../src/lib/server/lists';
import { noticesOf } from '../../src/lib/server/notices';
import { createOffer, Forbidden, getOffer, validateOffer, type OfferInput } from '../../src/lib/server/offers';
import { setPin } from '../../src/lib/server/pin';
import { codesOf, createPromo, openPromos, takeCode } from '../../src/lib/server/promos';
import { Refused } from '../../src/lib/server/refused';
import { createReport, decide, openReportCount, openReports, readReport, strikes } from '../../src/lib/server/reports';
import { searchOffers } from '../../src/lib/server/search';
import { channels, devInbox, onScreen, sendCode } from '../../src/lib/server/sms';
import { reactivate, suspend, suspensionOf } from '../../src/lib/server/suspension';
import { adminVerified, newKey, unseal, verifyAdmin } from '../../src/lib/server/totp';
import { createUser, deleteAccount, publicProfile } from '../../src/lib/server/users';
import { stepAt, toBase32, totpCode } from '../../src/lib/totp';

let db: Db, chance: string, grace: string, patrick: string, awa: string;
const T0 = new Date('2026-12-22T10:00:00Z');
const after = (s: number) => new Date(T0.getTime() + s * 1000);
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.append(k, v); return f; };
const person = (phone: string, name: string) => createUser(db, phone, { name, city: 'Brazzaville', district: 'Bacongo', trades: [] });
const kinds = async (u: string) => (await noticesOf(db, u)).map((n) => n.kind);
const input: OfferInput = { type: 'request', category: 'plomberie', title: 'Plombier pour une fuite', description: 'Une fuite sous un évier.', price: 10000, priceUnit: 'mission', duration: 'hours', city: 'Brazzaville', district: 'Bacongo' };
const offer = (author = grace, changes: Partial<OfferInput> = {}) => createOffer(db, author, { ...input, ...changes }, crypto.randomUUID(), T0);
const salon: BusinessInput = { name: 'Salon Grâce', category: 'salon', city: 'Brazzaville', district: 'Bacongo', landmark: null, description: 'Tresses et coupes.', prices: [], week: Array(7).fill(null) };
async function partnerShop() {
	const id = await saveBusiness(db, grace, salon, T0);
	await approve(db, chance, id, T0);
	await startPartnership(db, chance, id, form({ startsOn: '2026-12-22', endsOn: '2027-01-20', amount: '0' }), T0);
	const promo = await createPromo(db, grace, { service: 'Coupe', normalPrice: 2000, ttPrice: 1500, conditions: null, maxCodes: null, endsAt: after(86_400 * 20) }, T0);
	return { id, promo: typeof promo === 'string' ? promo : (await openPromos(db, { city: 'Brazzaville', limit: 10 }, T0))[0].id };
}
const accuse = (who: string, type: Parameters<typeof createReport>[2], id: string, raison = 'scam', details = '') => createReport(db, who, type, id, form({ raison, details }), T0);

beforeAll(async () => { db = await createDb(); }, 60_000);
beforeEach(async () => {
	await db.execute(sql`truncate users, rate_limits, login_codes cascade`);
	chance = await person('+242060000001', 'Chance');
	await setRole(db, chance, 'admin');
	grace = await person('+242060000002', 'Grace');
	patrick = await person('+242060000003', 'Patrick');
	awa = await person('+242060000004', 'Awa');
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('double vérification', () => {
	it('suit la norme des applications d’authentification', () => {
		const key = toBase32(Buffer.from('12345678901234567890'));
		expect(key).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
		expect([59, 1111111109, 1234567890, 20000000000].map((s) => totpCode(key, stepAt(new Date(s * 1000))))).toEqual(['287082', '081804', '005924', '353130']);
	});
	it('enregistre une clé chiffrée, puis demande un nouveau code à chaque fois', async () => {
		await setPin(db, chance, '730184', T0);
		const token = await createSession(db, chance, T0);
		const { key, sealed } = newKey(chance, T0);
		const code = totpCode(key, stepAt(T0));
		await expect(verifyAdmin(db, chance, token, form({ code, cle: sealed, pin: '111222' }), T0)).rejects.toThrow('code secret TT.com');
		expect((await userFromSession(db, token, T0))!.adminVerifiedAt).toBeNull();
		await verifyAdmin(db, chance, token, form({ code, cle: sealed, pin: '730184' }), T0);
		const me = (await userFromSession(db, token, T0))!;
		expect(me.totpSecret).not.toContain(key);
		expect(adminVerified(me.adminVerifiedAt, after(11 * 3600))).toBe(true);
		expect(adminVerified(me.adminVerifiedAt, after(13 * 3600))).toBe(false);

		const other = await createSession(db, chance, T0);
		await expect(verifyAdmin(db, chance, other, form({ code }), after(5))).rejects.toThrow('déjà servi');
		expect((await userFromSession(db, other, T0))!.adminVerifiedAt).toBeNull();
		await verifyAdmin(db, chance, other, form({ code: totpCode(key, stepAt(after(60))) }), after(60));
		expect((await userFromSession(db, other, after(60)))!.adminVerifiedAt).toEqual(after(60));
	});
	it('refuse la clé d’une autre personne, une clé expirée et trop d’essais', async () => {
		await setPin(db, chance, '730184', T0);
		const token = await createSession(db, chance, T0);
		const theirs = newKey(grace, T0), mine = newKey(chance, T0);
		expect(unseal(chance, theirs.sealed)).toBeNull();
		await expect(verifyAdmin(db, chance, token, form({ code: totpCode(theirs.key, stepAt(T0)), cle: theirs.sealed, pin: '730184' }), T0)).rejects.toThrow('expiré');
		await expect(verifyAdmin(db, chance, token, form({ code: totpCode(mine.key, stepAt(after(1900))), cle: mine.sealed, pin: '730184' }), after(1900))).rejects.toThrow('expiré');
		const real = totpCode(mine.key, stepAt(T0)), wrong = real === '000000' ? '111111' : '000000';
		for (let i = 0; i < 9; i++) await expect(verifyAdmin(db, chance, token, form({ code: wrong, cle: mine.sealed, pin: '730184' }), T0)).rejects.toThrow("n'est pas le bon");
		await expect(verifyAdmin(db, chance, token, form({ code: real, cle: mine.sealed, pin: '730184' }), T0)).rejects.toThrow('Trop d');
	});
	it('empêche de contourner la clé en supprimant puis recréant le compte', async () => {
		await db.update(users).set({ totpSecret: 'x' }).where(eq(users.id, chance));
		await expect(deleteAccount(db, chance, T0)).rejects.toBeInstanceOf(Refused);
		expect(await account(db, chance)).not.toBeNull();
	});
});

describe('signalements', () => {
	it('regroupe les signalements du même contenu et n’en garde qu’un par personne', async () => {
		const id = await offer();
		await accuse(patrick, 'offre', id);
		await accuse(patrick, 'offre', id);
		await accuse(awa, 'offre', id, 'fake');
		expect(await openReportCount(db)).toBe(2);
		expect(await openReports(db)).toMatchObject([{ type: 'offre', title: input.title, times: 2, reason: 'scam' }]);
	});
	it('refuse son propre contenu, une raison vide et les abus', async () => {
		await expect(accuse(grace, 'offre', await offer())).rejects.toThrow('vous-même');
		await expect(accuse(patrick, 'offre', await offer(), 'autre')).rejects.toThrow('raison');
		await expect(accuse(patrick, 'offre', await offer(), 'other')).rejects.toThrow('Expliquez');
		const ids = await Promise.all(Array.from({ length: 11 }, () => offer()));
		for (const id of ids.slice(0, 10)) await accuse(patrick, 'offre', id);
		await expect(accuse(patrick, 'offre', ids[10])).rejects.toThrow('demain');
	});
	it('retire l’offre, prévient son auteur et les personnes qui ont signalé', async () => {
		const id = await offer();
		await accuse(patrick, 'offre', id);
		const [{ id: report }] = await openReports(db);
		await expect(decide(db, chance, report, 'retirer', '', T0)).rejects.toBeInstanceOf(Refused);
		expect(await openReportCount(db)).toBe(1);
		await decide(db, chance, report, 'retirer', 'Demande de l’argent d’avance.', T0);
		expect(await getOffer(db, id)).toBeNull();
		expect(await kinds(grace)).toEqual(['offer_removed']);
		expect(await kinds(patrick)).toEqual(['report_done']);
		expect(await strikes(db, grace)).toBe(1);
		await expect(decide(db, chance, report, 'classer', '', T0)).rejects.toThrow('déjà traité');
		expect((await journal(db)).map((a) => a.action).sort()).toEqual(['offre retirée', 'signalement justifié']);
	});
	it('retire un faux prix réservé', async () => {
		const { promo } = await partnerShop();
		await takeCode(db, awa, promo, T0);
		await accuse(patrick, 'promo', promo, 'fake');
		await decide(db, chance, (await openReports(db))[0].id, 'retirer', 'Prix non respecté.', T0);
		expect(await openPromos(db, { city: 'Brazzaville', limit: 10 }, T0)).toEqual([]);
		expect(await kinds(awa)).toContain('promo_cancelled');
	});
	it('n’ouvre une discussion que si un participant la signale, et le note', async () => {
		const { conversationId } = await contact(db, patrick, await offer(), 'Envoyez 5 000 F d’abord', 'k1', T0);
		await expect(accuse(awa, 'discussion', conversationId)).rejects.toBeInstanceOf(Refused);
		await accuse(grace, 'discussion', conversationId);
		const [{ id }] = await openReports(db);
		await expect(readReport(db, awa, id, T0)).rejects.toBeInstanceOf(Forbidden);
		const seen = (await readReport(db, chance, id, T0))!;
		expect(seen.owner.id).toBe(patrick);
		expect(seen.talk).toMatchObject([{ name: 'Patrick', body: 'Envoyez 5 000 F d’abord' }]);
		await readReport(db, chance, id, T0);
		expect((await db.select().from(adminActions)).map((a) => a.action)).toEqual(['discussion signalée lue']);
		await decide(db, chance, id, 'classer', '', T0);
		expect((await readReport(db, chance, id, T0))!.talk).toEqual([]);
		expect(await strikes(db, patrick)).toBe(0);
	});
	it('ne laisse décider que l’administration', async () => {
		await accuse(patrick, 'offre', await offer());
		const [{ id }] = await openReports(db);
		await expect(decide(db, patrick, id, 'classer', '', T0)).rejects.toBeInstanceOf(Forbidden);
		await setRole(db, chance, 'user');
		await expect(decide(db, chance, id, 'classer', '', T0)).rejects.toBeInstanceOf(Forbidden);
		expect((await db.select().from(reports))[0].status).toBe('open');
	});
});

describe('suspension', () => {
	it('cache tout, déconnecte et annule les codes, puis tout revient sauf les codes', async () => {
		const { id: shop, promo } = await partnerShop();
		await takeCode(db, awa, promo, T0);
		const job = await offer();
		const { conversationId } = await contact(db, patrick, job, 'Bonjour', 'k1', T0);
		const token = await createSession(db, grace, T0);
		await expect(suspend(db, chance, grace, 'non', T0)).rejects.toBeInstanceOf(Refused);
		await suspend(db, chance, grace, 'Fausses annonces répétées.', T0);

		expect(await userFromSession(db, token, T0)).toBeNull();
		expect(await suspensionOf(db, grace)).toContain('Fausses annonces');
		expect(await getOffer(db, job)).toBeNull();
		expect(await searchOffers(db, { city: 'Brazzaville' }, T0)).toEqual([]);
		expect(await getBusiness(db, shop, undefined, T0)).toBeNull();
		expect(await getBusiness(db, shop, { id: chance, role: 'admin' }, T0)).not.toBeNull();
		expect(await searchBusinesses(db, { city: 'Brazzaville' }, T0)).toEqual({ featured: [], others: [] });
		expect(await openPromos(db, { city: 'Brazzaville', limit: 10 }, T0)).toEqual([]);
		await expect(takeCode(db, patrick, promo, T0)).rejects.toBeInstanceOf(Refused);
		expect(await publicProfile(db, grace)).toBeNull();
		await expect(sendMessage(db, patrick, conversationId, 'Allô ?', 'k2', T0)).rejects.toThrow('suspendu');
		expect((await getConversation(db, patrick, conversationId))!.other.suspendedAt).toEqual(T0);
		expect(await kinds(awa)).toContain('promo_cancelled');

		await reactivate(db, chance, grace, T0);
		expect(await suspensionOf(db, grace)).toBeNull();
		expect(await getOffer(db, job)).not.toBeNull();
		expect(await getBusiness(db, shop, undefined, T0)).not.toBeNull();
		expect((await codesOf(db, awa)).length).toBe(1);
	});
	it('ne touche ni un compte d’administration ni sans en avoir le droit', async () => {
		await expect(suspend(db, chance, chance, 'Pour essayer.', T0)).rejects.toThrow('administration');
		await expect(suspend(db, grace, patrick, 'Je ne l’aime pas.', T0)).rejects.toBeInstanceOf(Forbidden);
	});
	it('retrouve un compte par numéro ou par nom', async () => {
		expect((await findAccounts(db, '06 000 00 02')).map((u) => u.name)).toEqual(['Grace']);
		expect((await findAccounts(db, 'patr')).map((u) => u.name)).toEqual(['Patrick']);
		expect(await findAccounts(db, '%')).toEqual([]);
		expect(await findAccounts(db, '')).toEqual([]);
		await suspend(db, chance, awa, 'Compte volé.', T0);
		expect((await findAccounts(db, '')).map((u) => u.name)).toEqual(['Awa']);
	});
});

describe('listes modifiables', () => {
	it('ajoute une ville utilisable aussitôt, avec ses quartiers', async () => {
		await addCity(db, chance, form({ nom: ' Loango ', quartiers: 'Plage\n Centre \n\nplage' }), T0);
		expect(lists().cities.at(-1)).toEqual({ name: 'Loango', active: true, districts: ['plage', 'Centre'] });
		expect(isCity('Loango')).toBe(true);
		await expect(addCity(db, chance, form({ nom: 'loango' }), T0)).rejects.toThrow('existe déjà');
		await expect(addCity(db, chance, form({ nom: 'A|B' }), T0)).rejects.toBeInstanceOf(Refused);
		await expect(addCity(db, grace, form({ nom: 'Mvouti' }), T0)).rejects.toBeInstanceOf(Forbidden);
		expect(isCity('Mvouti')).toBe(false);
	});
	it('masque une ville sans perdre ses annonces, et en garde une visible', async () => {
		const id = await offer(grace, { city: 'Sibiti' });
		await editCity(db, chance, form({ ville: 'Sibiti', quartiers: '' }), T0);
		expect(lists().cities.find((c) => c.name === 'Sibiti')!.active).toBe(false);
		expect(await getOffer(db, id)).not.toBeNull();
		for (const c of lists().cities.filter((c) => c.active && c.name !== 'Brazzaville')) await editCity(db, chance, form({ ville: c.name, quartiers: c.districts.join('\n') }), T0);
		await expect(editCity(db, chance, form({ ville: 'Brazzaville', quartiers: '' }), T0)).rejects.toThrow('au moins une ville');
		for (const c of lists().cities) await editCity(db, chance, form({ ville: c.name, quartiers: c.districts.join('\n'), visible: 'on' }), T0);
	});
	it('ajoute une catégorie avant « Autre » et l’accepte dans une offre', async () => {
		await addCategory(db, chance, form({ nom: 'Jardinage', genre: 'service', dessin: 'home', mots: 'Pelouse, arbre' }), T0);
		const names = categoriesOf('service').map((c) => c.slug);
		expect(names.indexOf('jardinage')).toBe(names.length - 2);
		expect(validateOffer(form({ ...input, price: '5000', category: 'jardinage' })).ok).toBe(true);
		await expect(addCategory(db, chance, form({ nom: 'jardinage', genre: 'service', dessin: 'home' }), T0)).rejects.toThrow('existe déjà');
		await expect(addCategory(db, chance, form({ nom: 'Autre chose', genre: 'service', dessin: 'inconnu' }), T0)).rejects.toThrow('dessin');
	});
	it('renomme une catégorie et retrouve les annonces avec les nouveaux mots', async () => {
		await offer();
		const before = (await db.select().from(categories).where(eq(categories.slug, 'plomberie')))[0];
		expect(await searchOffers(db, { text: 'sanitaire' }, T0)).toEqual([]);
		await editCategory(db, chance, form({ categorie: 'plomberie', nom: before.label, dessin: before.icon, mots: 'sanitaire', visible: 'on' }), T0);
		expect((await searchOffers(db, { text: 'sanitaire' }, T0)).length).toBe(1);
	});
});

describe('envoi des codes', () => {
	const ask = (n: number, at = T0) => requestCode(db, `+24206${String(n).padStart(7, '0')}`, at, undefined, async () => {});
	it('prévient à 80 % du plafond, une seule fois, puis s’arrête', async () => {
		vi.stubEnv('CODES_PAR_JOUR', '5');
		for (let i = 0; i < 3; i++) expect(await ask(i)).toEqual({ ok: true, notices: [] });
		expect((await ask(3) as { notices: unknown[] }).notices).toHaveLength(1);
		expect(await ask(4)).toEqual({ ok: true, notices: [] });
		expect(await ask(5)).toEqual({ ok: false, reason: 'full' });
		expect(await codesSent(db, T0)).toBe(5);
		expect(await kinds(chance)).toEqual(['codes_alert']);
		expect((await ask(5, after(86_401))).ok).toBe(true);
	});
	it('envoie par WhatsApp au bon format, et refuse le SMS en ligne', async () => {
		const calls: { url: string; init: RequestInit }[] = [];
		vi.stubGlobal('fetch', async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response('{}', { status: calls.length > 1 ? 500 : 200 }); });
		vi.stubEnv('NODE_ENV', 'production');
		vi.stubEnv('TT_LOCAL', '');
		expect(channels()).toEqual([]);
		await expect(sendCode('+242060000009', 'votre code est 123456.', 'whatsapp')).rejects.toThrow('fournisseur');
		// Codes à l'écran : seulement sur un site d'essai, et plus dès que WhatsApp est là.
		vi.stubEnv('CODES_A_L_ECRAN', '1');
		expect(onScreen()).toBe(false);
		vi.stubEnv('SITE_ESSAI', '1');
		expect(onScreen()).toBe(true);
		await sendCode('+242060000009', 'votre code est 654321.', 'whatsapp');
		expect(devInbox.get('+242060000009')).toContain('654321');
		for (const [k, v] of [['WHATSAPP_URL', 'https://whatsapp.test/messages'], ['WHATSAPP_TOKEN', 'jeton'], ['WHATSAPP_TEMPLATE', 'code']]) vi.stubEnv(k, v);
		expect(channels()).toEqual(['whatsapp']);
		expect(onScreen()).toBe(false);
		await sendCode('+242060000009', 'votre code est 123456.', 'whatsapp');
		const body = JSON.parse(String(calls[0].init.body));
		expect(body).toMatchObject({ to: '242060000009', template: { name: 'code', language: { code: 'fr' } } });
		expect(body.template.components.map((c: { parameters: { text: string }[] }) => c.parameters[0].text)).toEqual(['123456', '123456']);
		const failed = await sendCode('+242060000009', 'votre code est 123456.', 'whatsapp').catch((e: Error) => e.message);
		expect(failed).toContain('500');
		expect(failed).not.toMatch(/123456|242060000009/);
		await expect(sendCode('+242060000009', 'votre code est 123456.', 'sms')).rejects.toThrow('fournisseur');
	});
});
