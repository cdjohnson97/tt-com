import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { isOpen, readWeek, toSlots, toWeek, type Day } from '../../src/lib/hours';
import { actionsOn, adminList, approve, reject, removeBusiness, removePromo, setRole, startPartnership, stopPartnership, toReview } from '../../src/lib/server/admin';
import { addBusinessPhoto, businessOf, countVisit, currentPartnership, getBusiness, partnershipsOf, removeBusinessPhoto, report, saveBusiness, searchBusinesses, validateBusiness, type BusinessInput } from '../../src/lib/server/businesses';
import { blockState, contactBusiness, conversationsOf, getConversation, sendMessage, setBlock } from '../../src/lib/server/chat';
import { createDb, type Db } from '../../src/lib/server/db';
import { businesses } from '../../src/lib/server/db/schema';
import { addExamples, addExampleShops } from '../../src/lib/server/examples';
import { noticesOf } from '../../src/lib/server/notices';
import { Forbidden } from '../../src/lib/server/offers';
import { checkPromoCode, codesOf, createPromo, getPromo, openPromos, promosOf, readyCodes, stopPromo, takeCode, usePromoCode, validatePromo, type PromoInput } from '../../src/lib/server/promos';
import { Refused } from '../../src/lib/server/refused';
import { tidyPhotos } from '../../src/lib/server/tidy';
import { createUser, deleteAccount } from '../../src/lib/server/users';

let db: Db, chance: string, grace: string, patrick: string, awa: string;
const DAY = 86_400;
const T0 = new Date('2026-12-22T10:00:00Z');
const after = (s: number) => new Date(T0.getTime() + s * 1000);
const form = (o: Record<string, string | string[]>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) for (const x of [v].flat()) f.append(k, x); return f; };
const week: Day[] = [...Array(6).fill({ opens: '08:00', closes: '18:00' }), null];
const salon: BusinessInput = { name: 'Salon Grâce', category: 'salon', city: 'Brazzaville', district: 'Bacongo', landmark: 'En face du marché', description: 'Tresses et coupes.', prices: [{ service: 'Coupe', price: 2000 }], week };
const person = (phone: string, name: string) => createUser(db, phone, { name, city: 'Brazzaville', district: 'Bacongo', trades: [] });
const kinds = async (u: string) => (await noticesOf(db, u)).map((n) => n.kind);
const partner = (id: string, from = '2026-12-22', to = '2027-01-20', at = T0) => startPartnership(db, chance, id, form({ startsOn: from, endsOn: to, amount: '15000', paymentRef: 'MTN 123' }), at);
async function shop(owner: string, changes: Partial<BusinessInput> = {}, paid = false) {
	const id = await saveBusiness(db, owner, { ...salon, ...changes }, T0);
	await approve(db, chance, id, T0);
	if (paid) await partner(id);
	return id;
}
const promo: PromoInput = { service: 'Coupe', normalPrice: 2000, ttPrice: 1500, conditions: null, maxCodes: null, endsAt: after(20 * DAY) };

beforeAll(async () => { db = await createDb(); }, 60_000);
beforeEach(async () => {
	await db.execute(sql`truncate users, rate_limits cascade`);
	chance = await person('+242060', 'Chance');
	await setRole(db, chance, 'admin');
	grace = await person('+242061', 'Grace');
	patrick = await person('+242062', 'Patrick');
	awa = await person('+242063', 'Awa');
});
afterEach(() => { vi.unstubAllEnvs(); });

describe('horaires', () => {
	it('gardent la nuit et le jour et nuit', () => {
		const w: Day[] = [{ opens: '18:00', closes: '02:00' }, { opens: '08:00', closes: '18:00' }, { opens: '00:00', closes: '00:00' }, null, { opens: '20:00', closes: '00:00' }, null, { opens: '22:00', closes: '05:00' }];
		const slots = toSlots(w);
		expect(slots.every((s) => s.opens < s.closes)).toBe(true);
		expect(slots).toContainEqual({ weekday: 1, opens: '00:00', closes: '05:00' });
		expect(toWeek(slots)).toEqual(w);
	});
	it('disent si c’est ouvert à l’heure du Congo', () => {
		const slots = toSlots(week);
		expect(isOpen(slots, new Date('2026-12-22T07:00:00Z'))).toBe(true);
		expect(isOpen(slots, new Date('2026-12-22T06:59:00Z'))).toBe(false);
		expect(isOpen(slots, new Date('2026-12-22T17:00:00Z'))).toBe(false);
		expect(isOpen(slots, new Date('2026-12-27T10:00:00Z'))).toBe(false);
	});
	it('refusent une heure manquante ou impossible', () => {
		expect(readWeek(form({ ouvre1: '08:00' }))).toBeNull();
		expect(readWeek(form({ ouvre1: '08:00', ferme1: '25:00' }))).toBeNull();
		expect(readWeek(form({}))).toEqual(Array(7).fill(null));
	});
});

describe('fiche', () => {
	it('ne se voit qu’après validation', async () => {
		const id = await saveBusiness(db, grace, salon, T0);
		expect(await getBusiness(db, id)).toBeNull();
		expect(await getBusiness(db, id, { id: patrick, role: 'user' })).toBeNull();
		expect(await getBusiness(db, id, { id: grace, role: 'user' })).not.toBeNull();
		expect((await searchBusinesses(db, { city: 'Brazzaville' }, T0)).others).toEqual([]);
		expect(await toReview(db)).toBe(1);
		await approve(db, chance, id, T0);
		const seen = (await getBusiness(db, id, null, T0))!;
		expect(seen).toMatchObject({ partner: false, prices: [{ service: 'Coupe', price: 2000 }] });
		expect(toWeek(seen.hours)).toEqual(week);
		expect(await kinds(grace)).toEqual(['approved']);
	});
	it('un compte n’a qu’un commerce, et l’enregistrer deux fois le met à jour', async () => {
		const a = await saveBusiness(db, grace, salon, T0), b = await saveBusiness(db, grace, { ...salon, name: 'Salon Neuf', prices: [] }, T0);
		expect(a).toBe(b);
		expect((await getBusiness(db, a, { id: grace, role: 'user' }))!.prices).toEqual([]);
	});
	it('refusée, elle montre la raison et repart en validation une fois corrigée', async () => {
		const id = await saveBusiness(db, grace, salon, T0);
		await expect(reject(db, chance, id, 'non')).rejects.toThrow('raison');
		await reject(db, chance, id, 'Le quartier est faux.');
		expect(await businessOf(db, grace)).toMatchObject({ status: 'rejected', rejectionReason: 'Le quartier est faux.' });
		await saveBusiness(db, grace, salon, after(10));
		expect(await businessOf(db, grace)).toMatchObject({ status: 'pending', rejectionReason: null });
	});
	it('validée puis modifiée, elle reste visible et est signalée à l’administration', async () => {
		const id = await shop(grace);
		await saveBusiness(db, grace, { ...salon, description: 'Tout autre chose.' }, after(10));
		expect(await getBusiness(db, id)).not.toBeNull();
		expect((await adminList(db))[0].edited).toBe(true);
		await approve(db, chance, id, after(20));
		expect(await toReview(db)).toBe(0);
		expect(await kinds(grace)).toEqual(['approved']);
	});
	it('retirée, elle ne revient pas', async () => {
		const id = await shop(grace, {}, true);
		await removeBusiness(db, chance, id, 'Commerce inexistant');
		expect(await getBusiness(db, id, { id: grace, role: 'user' })).toBeNull();
		expect(await currentPartnership(db, id, T0)).toBeNull();
		await expect(saveBusiness(db, grace, salon)).rejects.toThrow(Refused);
	});
	it('accepte cinq photos, même ajoutées ensemble, et on ne retire que les siennes', async () => {
		const id = await shop(grace);
		const results = await Promise.allSettled(Array.from({ length: 6 }, (_, i) => addBusinessPhoto(db, grace, `p${i}`)));
		expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(5);
		const [first] = (await getBusiness(db, id))!.photos;
		await removeBusinessPhoto(db, patrick, first.id);
		expect((await getBusiness(db, id))!.photos).toHaveLength(5);
		await removeBusinessPhoto(db, grace, first.id);
		await addBusinessPhoto(db, grace, 'neuve');
		expect((await getBusiness(db, id))!.photos[0].photo).toBe('neuve');
	});
	it('refuse une ligne de prix incomplète et ignore les lignes vides', () => {
		const ok = { name: 'Salon', category: 'salon', city: 'Brazzaville', district: 'Bacongo', description: 'Tresses et coupes.' };
		expect(validateBusiness(form({ ...ok, service: ['Coupe', ''], prix: ['2 000', ''] }), week)).toMatchObject({ ok: true, value: { prices: [{ service: 'Coupe', price: 2000 }] } });
		expect(validateBusiness(form({ ...ok, service: ['Coupe'], prix: [''] }), week)).toMatchObject({ ok: false, errors: { prices: expect.any(String) } });
		expect(validateBusiness(form({ ...ok, category: 'menage' }), null)).toMatchObject({ ok: false, errors: { category: expect.any(String), hours: expect.any(String) } });
	});
});

it('effacer une photo garde les autres et supprime les fichiers inutiles', async () => {
	const folder = await mkdtemp(join(tmpdir(), 'tt-photos-'));
	vi.stubEnv('UPLOADS_DIR', folder);
	try {
		await shop(grace);
		const names = [randomUUID(), randomUUID()];
		for (const n of names) {
			for (const f of [n, `${n}-s`]) await writeFile(join(folder, `${f}.webp`), 'x');
			await addBusinessPhoto(db, grace, n);
		}
		const { photos } = (await getBusiness(db, (await businessOf(db, grace))!.id))!;
		await tidyPhotos(db, grace, () => removeBusinessPhoto(db, grace, photos[0].id));
		expect((await readdir(folder)).sort()).toEqual([`${names[1]}-s.webp`, `${names[1]}.webp`]);
		await tidyPhotos(db, grace, () => deleteAccount(db, grace));
		expect(await readdir(folder)).toEqual([]);
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
});

describe('administration', () => {
	it('est fermée aux autres comptes', async () => {
		const id = await saveBusiness(db, grace, salon, T0);
		await expect(approve(db, grace, id)).rejects.toThrow(Forbidden);
		await expect(startPartnership(db, patrick, id, form({ startsOn: '2026-12-22', endsOn: '2027-01-01', amount: '0' }), T0)).rejects.toThrow(Forbidden);
		await expect(removeBusiness(db, patrick, id, 'Pour embêter')).rejects.toThrow(Forbidden);
		expect(await businessOf(db, grace)).toMatchObject({ status: 'pending' });
	});
	it('garde la trace de chaque action', async () => {
		const id = await shop(grace, {}, true);
		await stopPartnership(db, chance, id, (await partnershipsOf(db, id))[0].id, after(5));
		expect((await actionsOn(db, id)).map((a) => a.action).sort()).toEqual(['fiche validée', 'partenariat activé', 'partenariat arrêté']);
	});
});

describe('partenariat', () => {
	it('commence et finit au bon jour du Congo', async () => {
		const id = await shop(grace, {}, true);
		const at = async (iso: string) => !!(await currentPartnership(db, id, new Date(iso)));
		expect(await at('2026-12-21T22:59:00Z')).toBe(false);
		expect(await at('2026-12-21T23:00:00Z')).toBe(true);
		expect(await at('2027-01-20T22:59:00Z')).toBe(true);
		expect(await at('2027-01-20T23:00:00Z')).toBe(false);
	});
	it('se prolonge sans se chevaucher', async () => {
		const id = await shop(grace, {}, true);
		await expect(partner(id, '2027-01-20', '2027-02-20')).rejects.toThrow('couvre déjà');
		await partner(id, '2027-01-21', '2027-02-20');
		await expect(partner(id, '2027-03-10', '2027-03-01')).rejects.toThrow('dates');
		await expect(partner(id, '2027-02-30', '2027-03-01')).rejects.toThrow('dates');
	});
	it('demande une fiche validée', async () => {
		await expect(partner(await saveBusiness(db, grace, salon, T0))).rejects.toThrow('Validez');
	});
});

describe('recherche', () => {
	it('les listes montrent la photo, le badge et le nombre de codes', async () => {
		const id = await shop(grace, {}, true);
		await shop(patrick, { name: 'Simple' });
		await addBusinessPhoto(db, grace, 'devanture');
		const { featured, others } = await searchBusinesses(db, { text: 'coiffure', city: 'Brazzaville' }, T0);
		expect(featured[0]).toMatchObject({ name: 'Salon Grâce', partner: true, photo: 'devanture' });
		expect(others[0]).toMatchObject({ name: 'Simple', partner: false, photo: null });
		expect((await getBusiness(db, id, null, T0))!.partner).toBe(true);
		const p = await createPromo(db, grace, promo, T0);
		await usePromoCode(db, grace, await takeCode(db, patrick, p, T0), T0);
		await takeCode(db, awa, p, T0);
		expect((await promosOf(db, id))[0]).toMatchObject({ given: 2, spent: 1 });
	});
	it('« où dormir » mène aux hôtels, et la coiffure aux salons', async () => {
		await shop(grace);
		await shop(patrick, { name: 'Auberge du Fleuve', category: 'hotel', description: 'Chambres calmes.', prices: [] });
		const names = async (q: object) => (await searchBusinesses(db, { city: 'Brazzaville', ...q }, T0)).others.map((b) => b.name);
		expect(await names({ text: 'où dormir' })).toEqual(['Auberge du Fleuve']);
		expect(await names({ category: 'coiffure' })).toEqual(['Salon Grâce']);
		expect(await names({ category: 'plomberie' })).toEqual([]);
		expect(await names({ text: 'dormir', city: 'Dolisie' })).toEqual([]);
	});
	it('met au plus deux partenaires en tête, le quartier d’abord, chacun son tour', async () => {
		const owners = await Promise.all([1, 2, 3].map((i) => person(`+24207${i}`, `P${i}`)));
		for (const [i, o] of owners.entries()) await shop(o, { name: `Partenaire ${i}`, district: 'Moungali' }, true);
		await shop(grace, { name: 'Voisin' });
		await shop(patrick, { name: 'Partenaire voisin' }, true);
		const seen = new Set<string>();
		for (let i = 0; i < 40; i++) {
			const { featured, others } = await searchBusinesses(db, { text: 'coiffure', city: 'Brazzaville', district: 'Bacongo' }, after(i * 600));
			expect(featured).toHaveLength(2);
			expect(featured[0].name).toBe('Partenaire voisin');
			expect(others[0].name).toBe('Voisin');
			expect(others).toHaveLength(3);
			seen.add(featured[1].name);
		}
		expect(seen.size).toBe(3);
		expect((await searchBusinesses(db, { city: 'Brazzaville' }, T0)).featured).toEqual([]);
		expect((await searchBusinesses(db, { text: 'coiffure', city: 'Brazzaville' }, after(60 * DAY))).featured).toEqual([]);
	});
});

describe('prix réservés à TT.com', () => {
	it('sont ouverts aux seuls partenaires', async () => {
		await expect(createPromo(db, grace, promo, T0)).rejects.toThrow('partenaires');
		await shop(grace);
		await expect(createPromo(db, grace, promo, T0)).rejects.toThrow('partenaires');
	});
	it('refusent un prix qui ne baisse pas, une date passée ou trop lointaine', () => {
		const ok = { service: 'Coupe', normalPrice: '2 000', ttPrice: '1500', endsOn: '2027-01-10' };
		expect(validatePromo(form(ok), T0)).toMatchObject({ ok: true, value: { maxCodes: null, endsAt: new Date('2027-01-10T22:59:59Z') } });
		for (const [bad, key] of [[{ ttPrice: '2000' }, 'ttPrice'], [{ endsOn: '2026-12-21' }, 'endsOn'], [{ endsOn: '2027-03-23' }, 'endsOn'], [{ endsOn: '' }, 'endsOn'], [{ maxCodes: '0' }, 'maxCodes']] as const)
			expect(validatePromo(form({ ...ok, ...bad }), T0), key).toMatchObject({ ok: false, errors: { [key]: expect.any(String) } });
	});
	it('donnent un code valable 7 jours, le même si on le redemande', async () => {
		await shop(grace, {}, true);
		const id = await createPromo(db, grace, promo, T0);
		const code = await takeCode(db, patrick, id, T0);
		expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
		expect(await takeCode(db, patrick, id, after(60))).toBe(code);
		expect((await codesOf(db, patrick))[0].expiresAt).toEqual(after(7 * DAY));
		const late = await takeCode(db, awa, id, after(18 * DAY));
		expect((await codesOf(db, awa))[0]).toMatchObject({ code: late, expiresAt: promo.endsAt });
		await expect(takeCode(db, grace, id, T0)).rejects.toThrow('propre commerce');
	});
	it('un code expiré sans servir se redemande', async () => {
		await shop(grace, {}, true);
		const id = await createPromo(db, grace, { ...promo, maxCodes: 1 }, T0);
		const code = await takeCode(db, patrick, id, T0);
		await expect(checkPromoCode(db, grace, code, after(8 * DAY))).rejects.toThrow('expiré');
		const fresh = await takeCode(db, patrick, id, after(8 * DAY));
		expect(fresh).not.toBe(code);
		expect(await checkPromoCode(db, grace, fresh, after(9 * DAY))).toMatchObject({ state: 'valid' });
	});
	it('le dernier code ne part qu’une fois', async () => {
		await shop(grace, {}, true);
		const id = await createPromo(db, grace, { ...promo, maxCodes: 1 }, T0);
		const r = await Promise.allSettled([takeCode(db, patrick, id, T0), takeCode(db, awa, id, T0)]);
		expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
		expect(await openPromos(db, { city: 'Brazzaville', limit: 5 }, T0)).toEqual([]);
	});
	it('un code sert une seule fois, même présenté sur deux téléphones', async () => {
		await shop(grace, {}, true);
		await shop(awa, { name: 'Autre' }, true);
		const id = await createPromo(db, grace, promo, T0);
		const code = await takeCode(db, patrick, id, T0);
		await expect(usePromoCode(db, awa, code, T0)).rejects.toThrow('autre commerce');
		await expect(checkPromoCode(db, grace, 'ZZZZZZ', T0)).rejects.toThrow("n'existe pas");
		await expect(checkPromoCode(db, grace, 'ABC', T0)).rejects.toThrow('6 lettres');
		expect(await checkPromoCode(db, grace, ` ${code.toLowerCase().slice(0, 3)}-${code.slice(3)}`, T0)).toMatchObject({ state: 'valid', ttPrice: 1500 });
		expect(await readyCodes(db, patrick, T0)).toBe(code);
		const r = await Promise.allSettled([usePromoCode(db, grace, code, T0), usePromoCode(db, grace, code, T0)]);
		expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
		await expect(usePromoCode(db, grace, code, T0)).rejects.toThrow(/déjà été utilisé le .+ à \d\d:\d\d/);
		expect(await readyCodes(db, patrick, T0)).toBe('');
		await expect(takeCode(db, patrick, id, T0)).rejects.toThrow('déjà utilisé');
	});
	it('à la fin du partenariat ou de la promo, les codes déjà donnés restent valables', async () => {
		const b = await shop(grace, {}, true);
		const id = await createPromo(db, grace, promo, T0), second = await createPromo(db, grace, { ...promo, service: 'Soin' }, T0);
		const code = await takeCode(db, patrick, id, T0), other = await takeCode(db, patrick, second, T0);
		await stopPromo(db, awa, id);
		expect((await getPromo(db, id, T0))!.open).toBe(true);
		await stopPromo(db, grace, id);
		await expect(takeCode(db, awa, id, T0)).rejects.toThrow('plus disponible');
		await stopPartnership(db, chance, b, (await partnershipsOf(db, b))[0].id, T0);
		expect((await getPromo(db, second, T0))!.open).toBe(false);
		await expect(takeCode(db, awa, second, T0)).rejects.toThrow('plus disponible');
		for (const c of [code, other]) expect(await usePromoCode(db, grace, c, after(DAY))).toMatchObject({ state: 'done' });
	});
	it('une fausse promo retirée annule les codes et prévient les clients', async () => {
		const b = await shop(grace, {}, true);
		const id = await createPromo(db, grace, promo, T0);
		const code = await takeCode(db, patrick, id, T0);
		await usePromoCode(db, grace, await takeCode(db, awa, id, T0), T0);
		await removePromo(db, chance, b, id, 'Prix normal inventé', after(5));
		expect(await getPromo(db, id, T0)).toBeNull();
		expect(await kinds(patrick)).toEqual(['promo_cancelled']);
		expect(await kinds(awa)).toEqual([]);
		await expect(usePromoCode(db, grace, code, after(6))).rejects.toThrow('annulé');
		await expect(takeCode(db, patrick, id, after(6))).rejects.toThrow('plus disponible');
	});
	it('empêchent de deviner des codes au hasard', async () => {
		await shop(grace, {}, true);
		for (let i = 0; i < 60; i++) await expect(checkPromoCode(db, grace, 'ZZZZZZ', T0)).rejects.toThrow("n'existe pas");
		await expect(checkPromoCode(db, grace, 'ZZZZZZ', T0)).rejects.toThrow('Trop de codes');
	});
});

describe('contacts et bilan', () => {
	it('compte chaque personne une fois par jour, sans le propriétaire', async () => {
		const b = await shop(grace, {}, true);
		await countVisit(db, b, 'x', patrick, T0);
		await countVisit(db, b, 'x', patrick, after(60));
		await countVisit(db, b, 'x', patrick, after(DAY));
		await countVisit(db, b, 'y', undefined, T0);
		await countVisit(db, b, 'z', grace, T0);
		const id = await createPromo(db, grace, promo, T0);
		await usePromoCode(db, grace, await takeCode(db, patrick, id, T0), after(DAY));
		await takeCode(db, awa, id, T0);
		await contactBusiness(db, awa, b, 'Bonjour', 'k', T0);
		expect(await report(db, b, '2026-12-22')).toEqual({ views: 3, contacts: 1, asked: 2, used: 1 });
		expect(await report(db, b, '2026-12-23')).toEqual({ views: 1, contacts: 0, asked: 0, used: 1 });
	});
	it('écrire à un commerce ouvre une seule discussion, avec le blocage', async () => {
		const b = await shop(grace);
		const { conversationId } = await contactBusiness(db, patrick, b, 'Bonjour', 'a', T0);
		expect((await contactBusiness(db, patrick, b, 'Encore', 'b', T0)).conversationId).toBe(conversationId);
		expect((await conversationsOf(db, grace))[0]).toMatchObject({ title: 'Salon Grâce', name: 'Patrick', unread: 2 });
		expect((await getConversation(db, patrick, conversationId))!.business!.name).toBe('Salon Grâce');
		await setBlock(db, grace, conversationId, true);
		expect(await blockState(db, patrick, grace)).toBe('theirs');
		await expect(sendMessage(db, patrick, conversationId, 'Allô', 'c', T0)).rejects.toThrow(Refused);
		await expect(contactBusiness(db, grace, b, 'Moi', 'd', T0)).rejects.toThrow('propre commerce');
	});
	it('supprimer son compte retire la fiche, annule les codes et garde les paiements', async () => {
		const b = await shop(grace, {}, true);
		const id = await createPromo(db, grace, promo);
		await takeCode(db, patrick, id);
		const notices = await deleteAccount(db, grace);
		expect(notices.map((n) => [n.userId, n.kind])).toEqual([[patrick, 'promo_cancelled']]);
		expect(await getBusiness(db, b)).toBeNull();
		expect((await db.select().from(businesses).where(eq(businesses.id, b)))[0]).toMatchObject({ description: '', landmark: null });
		expect(await partnershipsOf(db, b)).toHaveLength(1);
	});
});

it('les commerces d’exemple ne se voient que pendant les essais', async () => {
	await addExamples(db, T0);
	await addExampleShops(db, T0);
	await addExampleShops(db, after(DAY));
	expect((await searchBusinesses(db, { text: 'dormir', city: 'Brazzaville' }, after(DAY)))).toEqual({ featured: [], others: [] });
	expect(await openPromos(db, { city: 'Brazzaville', limit: 5 }, after(DAY))).toEqual([]);
	vi.stubEnv('NODE_ENV', 'development');
	expect((await searchBusinesses(db, { text: 'dormir', city: 'Brazzaville' }, after(DAY))).featured).toHaveLength(1);
	expect(await openPromos(db, { city: 'Brazzaville', limit: 5 }, after(DAY))).toHaveLength(2);
	expect(await toReview(db)).toBe(0);
});
