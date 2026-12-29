import { and, asc, count, desc, eq, gt, inArray, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Notice } from '../notices';
import type { Db } from './db';
import { applications, blocks, businesses, conversations, messages, offers, users } from './db/schema';
import { allow } from './limits';
import { Refused } from './refused';

export const MAX_MESSAGE = 2000;
export function cleanMessage(value: unknown): string {
	const text = String(value ?? '').replace(/\r\n/g, '\n').replace(/\0/g, '').trim();
	if (!text) throw new Refused('Écrivez votre message.');
	if (text.length > MAX_MESSAGE) throw new Refused('Votre message est trop long (2 000 caractères au maximum).');
	return text;
}

export type BlockState = 'none' | 'mine' | 'theirs';
export async function blockState(db: Db, me: string, other: string): Promise<BlockState> {
	const rows = await db
		.select({ by: blocks.blockerId })
		.from(blocks)
		.where(or(and(eq(blocks.blockerId, me), eq(blocks.blockedId, other)), and(eq(blocks.blockerId, other), eq(blocks.blockedId, me))));
	return rows.some((r) => r.by === me) ? 'mine' : rows.length ? 'theirs' : 'none';
}
export async function refuseIfBlocked(db: Db, me: string, other: string) {
	const [person] = await db.select({ suspendedAt: users.suspendedAt }).from(users).where(eq(users.id, other));
	if (person?.suspendedAt) throw new Refused('Le compte de cette personne est suspendu.');
	const state = await blockState(db, me, other);
	if (state === 'mine') throw new Refused('Vous avez bloqué cette personne. Débloquez-la depuis votre discussion pour lui écrire.');
	if (state === 'theirs') throw new Refused('Vous ne pouvez pas écrire à cette personne.');
}

/** Le sujet d'une discussion : une offre ou un commerce. */
export type Subject = { offerId: string } | { businessId: string };
const about = (s: Subject) => ('offerId' in s ? eq(conversations.offerId, s.offerId) : eq(conversations.businessId, s.businessId));

/** Retrouve ou ouvre la discussion d'une personne sur un sujet. */
export async function openConversation(db: Db, subject: Subject, ownerId: string, starterId: string, now: Date): Promise<string> {
	await db.insert(conversations).values({ ...subject, starterId, ownerId, lastMessageAt: now, createdAt: now }).onConflictDoNothing();
	const [c] = await db.select({ id: conversations.id }).from(conversations).where(and(about(subject), eq(conversations.starterId, starterId)));
	return c.id;
}

/** Écrit un message. Le même message renvoyé après une coupure (même clé) n'est gardé qu'une fois. */
export async function addMessage(db: Db, conversationId: string, author: { id: string; side: 'starter' | 'owner' }, body: string, key: string, now: Date) {
	const [added] = await db
		.insert(messages)
		.values({ conversationId, authorId: author.id, body, clientKey: key, createdAt: now })
		.onConflictDoNothing()
		.returning();
	if (!added) return null;
	await db
		.update(conversations)
		.set({ lastMessageAt: now, ...(author.side === 'starter' ? { starterReadAt: now } : { ownerReadAt: now }) })
		.where(eq(conversations.id, conversationId));
	return added;
}

/** Pose une question sur une offre, sans postuler. */
export async function contact(db: Db, userId: string, offerId: string, body: string, key: string, now = new Date()): Promise<{ conversationId: string; notices: Notice[] }> {
	const [offer] = await db.select().from(offers).where(eq(offers.id, offerId));
	if (!offer || offer.status !== 'open' || offer.expiresAt <= now) throw new Refused("Cette offre n'est plus disponible.");
	if (offer.authorId === userId) throw new Refused("C'est votre propre offre.");
	return start(db, userId, { offerId }, offer.authorId, body, key, now);
}

export async function contactBusiness(db: Db, userId: string, businessId: string, body: string, key: string, now = new Date()) {
	const [b] = await db.select().from(businesses).where(eq(businesses.id, businessId));
	if (!b || b.status !== 'approved') throw new Refused("Ce commerce n'est plus disponible.");
	if (b.ownerId === userId) throw new Refused("C'est votre propre commerce.");
	return start(db, userId, { businessId }, b.ownerId, body, key, now);
}

async function start(db: Db, userId: string, subject: Subject, ownerId: string, body: string, key: string, now: Date) {
	await refuseIfBlocked(db, userId, ownerId);
	if (!(await allow(db, `contact:${userId}`, 20, 3_600_000, now))) throw new Refused('Vous avez écrit à beaucoup de personnes. Réessayez dans une heure.');
	const conversationId = await db.transaction((tx) => openConversation(tx, subject, ownerId, userId, now));
	return { conversationId, notices: (await sendMessage(db, userId, conversationId, body, key, now)).notices };
}

const participant = (userId: string) => or(eq(conversations.starterId, userId), eq(conversations.ownerId, userId));

export async function sendMessage(db: Db, userId: string, conversationId: string, body: string, key: string, now = new Date()): Promise<{ notices: Notice[] }> {
	const [c] = await db.select().from(conversations).where(and(eq(conversations.id, conversationId), participant(userId)));
	if (!c) throw new Refused("Cette discussion n'existe pas.");
	const side = c.starterId === userId ? 'starter' : 'owner';
	const otherId = side === 'starter' ? c.ownerId : c.starterId;
	const people = await db.select({ id: users.id, name: users.name, deletedAt: users.deletedAt }).from(users).where(inArray(users.id, [userId, otherId]));
	if (people.find((p) => p.id === otherId)?.deletedAt) throw new Refused('Cette personne a supprimé son compte.');
	await refuseIfBlocked(db, userId, otherId);
	if (!(await allow(db, `message:${userId}`, 30, 60_000, now))) throw new Refused('Vous écrivez trop vite. Attendez une minute.');
	const added = await db.transaction((tx) => addMessage(tx, conversationId, { id: userId, side }, body, key, now));
	return { notices: added ? [{ userId: otherId, kind: 'message', data: { conversationId, name: people.find((p) => p.id === userId)!.name } }] : [] };
}

const other = alias(users, 'other');
const otherJoin = (userId: string) => sql`${other.id} = case when ${conversations.starterId} = ${userId} then ${conversations.ownerId} else ${conversations.starterId} end`;
const unread = (userId: string) => sql<number>`(select count(*)::int from ${messages} where ${messages.conversationId} = ${conversations.id} and ${messages.authorId} <> ${userId}
	and ${messages.createdAt} > coalesce(case when ${conversations.starterId} = ${userId} then ${conversations.starterReadAt} else ${conversations.ownerReadAt} end, '-infinity'::timestamptz))`;

export const conversationsOf = (db: Db, userId: string) =>
	db
		.select({
			id: conversations.id,
			title: sql<string>`coalesce(${offers.title}, ${businesses.name}, '')`,
			name: other.name,
			photo: other.photo,
			lastMessageAt: conversations.lastMessageAt,
			preview: sql<string>`coalesce((select left(${messages.body}, 120) from ${messages} where ${messages.conversationId} = ${conversations.id} order by ${messages.createdAt} desc limit 1), '')`,
			unread: unread(userId)
		})
		.from(conversations)
		.innerJoin(other, otherJoin(userId))
		.leftJoin(offers, eq(offers.id, conversations.offerId))
		.leftJoin(businesses, eq(businesses.id, conversations.businessId))
		.where(participant(userId))
		.orderBy(desc(conversations.lastMessageAt))
		.limit(100);
export type ConversationSummary = Awaited<ReturnType<typeof conversationsOf>>[number];

/** Nombre de discussions avec du nouveau. */
export async function unreadConversations(db: Db, userId: string): Promise<number> {
	const [r] = await db.select({ n: count() }).from(conversations).where(and(participant(userId), gt(unread(userId), 0)));
	return r.n;
}

/** Rien n'est rendu à une personne qui ne participe pas à la discussion. */
export async function getConversation(db: Db, userId: string, id: string) {
	const [row] = await db
		.select({ conversation: conversations, offer: offers, business: businesses, other: { id: other.id, name: other.name, photo: other.photo, deletedAt: other.deletedAt, suspendedAt: other.suspendedAt }, application: applications.status })
		.from(conversations)
		.innerJoin(other, otherJoin(userId))
		.leftJoin(offers, eq(offers.id, conversations.offerId))
		.leftJoin(businesses, eq(businesses.id, conversations.businessId))
		.leftJoin(applications, eq(applications.conversationId, conversations.id))
		.where(and(eq(conversations.id, id), participant(userId)));
	return row ?? null;
}

export const conversationAbout = async (db: Db, userId: string, subject: Subject): Promise<string | null> =>
	(await db.select({ id: conversations.id }).from(conversations).where(and(about(subject), eq(conversations.starterId, userId))))[0]?.id ?? null;

/** Les derniers messages, du plus ancien au plus récent. */
export async function lastMessages(db: Db, conversationId: string, limit = 60) {
	return (await db.select().from(messages).where(eq(messages.conversationId, conversationId)).orderBy(desc(messages.createdAt), desc(messages.id)).limit(limit)).reverse();
}
export const messagesSince = (db: Db, conversationId: string, since: Date) =>
	db.select().from(messages).where(and(eq(messages.conversationId, conversationId), gt(messages.createdAt, since))).orderBy(asc(messages.createdAt), asc(messages.id)).limit(200);

export async function markRead(db: Db, userId: string, conversationId: string, now = new Date()) {
	await db.update(conversations).set({ starterReadAt: now }).where(and(eq(conversations.id, conversationId), eq(conversations.starterId, userId)));
	await db.update(conversations).set({ ownerReadAt: now }).where(and(eq(conversations.id, conversationId), eq(conversations.ownerId, userId)));
}

/** On bloque depuis une discussion : la personne visée est forcément l'autre participant. */
export async function setBlock(db: Db, userId: string, conversationId: string, on: boolean) {
	const found = await getConversation(db, userId, conversationId);
	if (!found) throw new Refused("Cette discussion n'existe pas.");
	if (on) await db.insert(blocks).values({ blockerId: userId, blockedId: found.other.id }).onConflictDoNothing();
	else await db.delete(blocks).where(and(eq(blocks.blockerId, userId), eq(blocks.blockedId, found.other.id)));
}
