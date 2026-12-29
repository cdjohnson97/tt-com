import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSession, endSession } from '../../src/lib/server/auth';
import { applicantsOf, applicationsOf, apply, choose, withdraw } from '../../src/lib/server/applications';
import { blockState, cleanMessage, contact, conversationsOf, getConversation, lastMessages, markRead, sendMessage, setBlock, unreadConversations } from '../../src/lib/server/chat';
import { createDb, type Db } from '../../src/lib/server/db';
import { applications, blocks, conversations, messages, notifications, offers, rateLimits, users } from '../../src/lib/server/db/schema';
import { addExamples } from '../../src/lib/server/examples';
import { markNoticesRead, noticesOf, sweep, unreadNotices } from '../../src/lib/server/notices';
import { closeOffer, createOffer, Forbidden, renewOffer, updateOffer, type OfferInput } from '../../src/lib/server/offers';
import { deliver, hasPush, readSubscription, savePush } from '../../src/lib/server/push';
import { Refused } from '../../src/lib/server/refused';
import { createUser, deleteAccount } from '../../src/lib/server/users';

let db: Db, grace: string, patrick: string, chancelvie: string, offer: string;
const T0 = new Date('2026-12-22T10:00:00Z');
const after = (s: number) => new Date(T0.getTime() + s * 1000);
const base: OfferInput = { type: 'request', category: 'plomberie', title: 'Plombier pour une fuite', description: 'Une fuite sous un évier.', price: 10000, priceUnit: 'mission', duration: 'hours', city: 'Brazzaville', district: 'Bacongo' };
const person = (phone: string, name: string) => createUser(db, phone, { name, city: 'Brazzaville', district: 'Bacongo', trades: [] });
const statuses = async () => Object.fromEntries((await applicantsOf(db, offer)).map((a) => [a.person.name, a.status]));
const offerStatus = async () => (await db.select().from(offers).where(eq(offers.id, offer)))[0].status;
const kinds = async (user: string) => (await noticesOf(db, user)).map((n) => n.kind);
const applyAs = async (user: string, at = after(10)) => {
	const r = await apply(db, user, offer, 'Je suis disponible.', crypto.randomUUID(), at);
	const id = (await applicationsOf(db, user)).find((a) => a.offer.id === offer)!.id;
	return { ...r, id };
};

beforeAll(async () => { db = await createDb(); }, 60_000);
beforeEach(async () => {
	for (const t of [applications, messages, conversations, notifications, blocks, rateLimits, offers, users]) await db.delete(t);
	grace = await person('+242061', 'Grace');
	patrick = await person('+242062', 'Patrick');
	chancelvie = await person('+242063', 'Chancelvie');
	offer = await createOffer(db, grace, base, 'k', T0);
});

describe('candidature', () => {
	it('ouvre une discussion et prévient l’auteur, une seule fois', async () => {
		const [a, b] = await Promise.all([applyAs(patrick), applyAs(patrick)]);
		expect(a.conversationId).toBe(b.conversationId);
		expect((await lastMessages(db, a.conversationId)).map((m) => m.body)).toEqual(['Je suis disponible.']);
		expect(await applicantsOf(db, offer)).toHaveLength(1);
		expect(await kinds(grace)).toEqual(['applied']);
	});
	it('refuse sa propre offre, un service, une offre fermée ou expirée', async () => {
		await expect(applyAs(grace)).rejects.toThrow('propre offre');
		await expect(applyAs(patrick, after(31 * 86400))).rejects.toThrow('plus disponible');
		await closeOffer(db, grace, offer);
		await expect(applyAs(patrick)).rejects.toThrow('plus disponible');
		const service = await createOffer(db, grace, { ...base, type: 'service' }, 's', T0);
		await expect(apply(db, patrick, service, 'Bonjour', 'x', after(1))).rejects.toThrow('propose un service');
	});
	it('choisir pourvoit l’offre et prévient chacun', async () => {
		const p = await applyAs(patrick);
		await applyAs(chancelvie);
		await choose(db, grace, p.id, after(20));
		expect(await statuses()).toEqual({ Patrick: 'chosen', Chancelvie: 'rejected' });
		expect(await offerStatus()).toBe('filled');
		expect(await kinds(patrick)).toEqual(['chosen']);
		expect(await kinds(chancelvie)).toEqual(['rejected']);
	});
	it('deux choix en même temps : un seul est retenu', async () => {
		const p = await applyAs(patrick), c = await applyAs(chancelvie);
		const results = await Promise.allSettled([choose(db, grace, p.id), choose(db, grace, c.id)]);
		expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
		expect(Object.values(await statuses()).sort()).toEqual(['chosen', 'rejected']);
	});
	it('seul l’auteur choisit, seul le candidat se retire', async () => {
		const p = await applyAs(patrick);
		await expect(choose(db, patrick, p.id)).rejects.toThrow(Forbidden);
		await expect(withdraw(db, chancelvie, p.id)).rejects.toThrow(Forbidden);
		await expect(withdraw(db, grace, p.id)).rejects.toThrow(Forbidden);
		expect(await statuses()).toEqual({ Patrick: 'sent' });
	});
	it('après un désistement, l’auteur rouvre et peut choisir une autre personne', async () => {
		const p = await applyAs(patrick), c = await applyAs(chancelvie);
		await choose(db, grace, p.id, after(20));
		await withdraw(db, patrick, p.id, after(30));
		expect((await kinds(grace))[0]).toBe('withdrawn');
		await expect(choose(db, grace, c.id)).rejects.toThrow('Rouvrez');
		await renewOffer(db, grace, offer, after(40));
		expect(await statuses()).toEqual({ Patrick: 'withdrawn', Chancelvie: 'sent' });
		expect((await kinds(chancelvie))[0]).toBe('reopened');
		await choose(db, grace, c.id, after(50));
		expect(await statuses()).toEqual({ Patrick: 'withdrawn', Chancelvie: 'chosen' });
	});
	it('rouvrir sans désistement libère la personne choisie et la prévient', async () => {
		const p = await applyAs(patrick);
		await choose(db, grace, p.id, after(20));
		await renewOffer(db, grace, offer, after(30));
		expect(await statuses()).toEqual({ Patrick: 'rejected' });
		expect((await kinds(patrick))[0]).toBe('unchosen');
	});
	it('on peut postuler de nouveau après un retrait, dans la même discussion', async () => {
		const p = await applyAs(patrick);
		await withdraw(db, patrick, p.id);
		const again = await applyAs(patrick, after(60));
		expect(again.conversationId).toBe(p.conversationId);
		expect(await statuses()).toEqual({ Patrick: 'sent' });
	});
	it('prévient les candidats si le prix change, pas pour une faute corrigée', async () => {
		await applyAs(patrick);
		await updateOffer(db, grace, offer, { ...base, title: 'Plombier pour une fuite d’eau' });
		expect(await kinds(patrick)).toEqual([]);
		await updateOffer(db, grace, offer, { ...base, price: 8000 });
		expect(await kinds(patrick)).toEqual(['changed']);
		await expect(updateOffer(db, grace, offer, { ...base, type: 'service' })).rejects.toThrow(Refused);
		await expect(updateOffer(db, patrick, offer, base)).rejects.toThrow(Forbidden);
	});
});

describe('discussion', () => {
	const ask = () => contact(db, patrick, offer, 'Bonjour, toujours libre ?', 'q1', after(5));
	it('poser une question ne crée pas de candidature', async () => {
		const { conversationId, notices } = await ask();
		expect(notices).toEqual([{ userId: grace, kind: 'message', data: { conversationId, name: 'Patrick' } }]);
		expect(await applicantsOf(db, offer)).toEqual([]);
		expect((await applyAs(patrick)).conversationId).toBe(conversationId);
	});
	it('un message renvoyé après une coupure n’apparaît qu’une fois', async () => {
		const { conversationId } = await ask();
		await Promise.all([1, 2, 3].map(() => sendMessage(db, grace, conversationId, 'Oui.', 'r1', after(6))));
		expect((await lastMessages(db, conversationId)).map((m) => m.body)).toEqual(['Bonjour, toujours libre ?', 'Oui.']);
	});
	it('reste invisible aux autres', async () => {
		const { conversationId } = await ask();
		expect(await getConversation(db, chancelvie, conversationId)).toBeNull();
		await expect(sendMessage(db, chancelvie, conversationId, 'Coucou', 'z')).rejects.toThrow(Refused);
		await expect(setBlock(db, chancelvie, conversationId, true)).rejects.toThrow(Refused);
		expect(await conversationsOf(db, chancelvie)).toEqual([]);
	});
	it('compte les discussions non lues de chacun', async () => {
		const { conversationId } = await ask();
		expect(await unreadConversations(db, grace)).toBe(1);
		expect(await unreadConversations(db, patrick)).toBe(0);
		await markRead(db, grace, conversationId, after(6));
		expect(await unreadConversations(db, grace)).toBe(0);
		await sendMessage(db, grace, conversationId, 'Oui.', 'r1', after(7));
		await sendMessage(db, grace, conversationId, 'Venez samedi.', 'r2', after(8));
		expect((await conversationsOf(db, patrick))[0]).toMatchObject({ name: 'Grace', unread: 2, preview: 'Venez samedi.', title: base.title });
	});
	it('bloquer coupe les messages et candidatures dans les deux sens, jusqu’au déblocage', async () => {
		const { conversationId } = await ask();
		await setBlock(db, grace, conversationId, true);
		expect([await blockState(db, grace, patrick), await blockState(db, patrick, grace)]).toEqual(['mine', 'theirs']);
		for (const who of [grace, patrick]) await expect(sendMessage(db, who, conversationId, 'Allô', `b${who}`)).rejects.toThrow(Refused);
		await expect(applyAs(patrick)).rejects.toThrow(Refused);
		await setBlock(db, patrick, conversationId, false);
		expect(await blockState(db, patrick, grace)).toBe('theirs');
		await setBlock(db, grace, conversationId, false);
		await sendMessage(db, patrick, conversationId, 'Merci', 'ok');
	});
	it('refuse un message vide, trop long, ou envoyé trop vite', async () => {
		expect(() => cleanMessage('  \n ')).toThrow(Refused);
		expect(() => cleanMessage('a'.repeat(2001))).toThrow(Refused);
		expect(cleanMessage(' Oui\r\nmerci ')).toBe('Oui\nmerci');
		const { conversationId } = await ask();
		for (let i = 0; i < 29; i++) await sendMessage(db, patrick, conversationId, 'm', `m${i}`, after(6));
		await expect(sendMessage(db, patrick, conversationId, 'm', 'trop', after(6))).rejects.toThrow('trop vite');
		await sendMessage(db, patrick, conversationId, 'm', 'plus tard', after(70));
	});
	it('un compte supprimé garde ses messages sans son nom et ne reçoit plus rien', async () => {
		const p = await applyAs(patrick);
		await deleteAccount(db, patrick);
		expect((await getConversation(db, grace, p.conversationId))!.other.name).toBe('Compte supprimé');
		expect(Object.values(await statuses())).toEqual(['withdrawn']);
		await expect(sendMessage(db, grace, p.conversationId, 'Allô', 'q')).rejects.toThrow('supprimé son compte');
	});
});

describe('avis', () => {
	it('rappelle une seule fois qu’une offre expire, et de nouveau après renouvellement', async () => {
		expect(await sweep(db, after(20 * 86400))).toEqual([]);
		expect(await sweep(db, after(28 * 86400))).toHaveLength(1);
		expect(await sweep(db, after(28 * 86400 + 3600))).toEqual([]);
		await renewOffer(db, grace, offer, after(29 * 86400));
		expect(await sweep(db, after(57 * 86400))).toHaveLength(1);
	});
	it('se lisent et s’effacent après 90 jours', async () => {
		await applyAs(patrick);
		expect(await unreadNotices(db, grace)).toBe(1);
		await markNoticesRead(db, grace);
		expect(await unreadNotices(db, grace)).toBe(0);
		await sweep(db, after(91 * 86400));
		expect(await noticesOf(db, grace)).toEqual([]);
	});
});

it('redémarrer le serveur d’essai garde les discussions avec les exemples', async () => {
	vi.stubEnv('NODE_ENV', 'development');
	await addExamples(db, T0);
	const sample = (await db.select().from(offers)).find((o) => o.example && o.type === 'request')!;
	const { conversationId } = await apply(db, patrick, sample.id, 'Bonjour', 'e', after(1));
	await addExamples(db, after(86400));
	expect(await getConversation(db, patrick, conversationId)).not.toBeNull();
	expect((await db.select().from(offers)).filter((o) => o.example)).toHaveLength(10);
	vi.unstubAllEnvs();
});

describe('notifications sur téléphone', () => {
	const sub = (endpoint: string) => ({ endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } });
	it('n’écrit qu’aux services de notification connus', () => {
		for (const ok of ['https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/a', 'https://web.push.apple.com/a'])
			expect(readSubscription(sub(ok))).toMatchObject({ endpoint: ok });
		for (const bad of ['http://fcm.googleapis.com/a', 'https://localhost/a', 'https://169.254.169.254/', 'https://fcm.googleapis.com.pirate.cg/a', 'https://fcm.googleapis.com:8443/a', 'https://moi@fcm.googleapis.com/a', 'rien'])
			expect(readSubscription(sub(bad)), bad).toBeNull();
		expect(readSubscription(null)).toBeNull();
	});
	it('prévient le bon téléphone, sans le texte du message, et oublie un téléphone disparu', async () => {
		vi.stubEnv('VAPID_PUBLIC_KEY', 'p'); vi.stubEnv('VAPID_PRIVATE_KEY', 'k'); vi.stubEnv('VAPID_SUBJECT', 'https://exemple.test');
		const token = await createSession(db, grace), other = await createSession(db, patrick);
		await savePush(db, grace, token, readSubscription(sub('https://fcm.googleapis.com/g'))!);
		await savePush(db, patrick, other, readSubscription(sub('https://fcm.googleapis.com/p'))!);
		const { conversationId, notices } = await contact(db, patrick, offer, 'Mon texte privé', 'q', after(5));
		const sent: [string, string][] = [];
		await deliver(db, notices, async (s, payload) => { sent.push([s.endpoint, payload]); });
		expect(sent).toEqual([['https://fcm.googleapis.com/g', JSON.stringify({ text: 'Patrick vous a écrit', href: `/messages/${conversationId}` })]]);
		expect(await hasPush(db, token)).toBe(true);
		await deliver(db, notices, () => Promise.reject(Object.assign(new Error(), { statusCode: 410 })));
		expect(await hasPush(db, token)).toBe(false);
		await endSession(db, other);
		expect(await hasPush(db, other)).toBe(false);
		vi.unstubAllEnvs();
	});
});
