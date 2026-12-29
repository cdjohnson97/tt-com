import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { eq, inArray } from 'drizzle-orm';
import * as webpush from 'web-push';
import { noticeText, type Notice } from '../notices';
import { hash } from './auth';
import type { Db } from './db';
import { pushSubscriptions } from './db/schema';

type Keys = { publicKey: string; privateKey: string };
const store = globalThis as unknown as { ttPush?: Keys | null };

/** Clés qui signent les envois. Sans clés en ligne, les notifications sur téléphone sont simplement absentes. */
export function pushKeys(): Keys | null {
	if (store.ttPush !== undefined) return store.ttPush;
	const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT } = process.env;
	if (publicKey && privateKey && VAPID_SUBJECT) return (store.ttPush = { publicKey, privateKey });
	if (process.env.NODE_ENV === 'production') return (store.ttPush = null);
	const file = 'data/notifications.json';
	if (existsSync(file)) return (store.ttPush = JSON.parse(readFileSync(file, 'utf8')) as Keys);
	const keys = webpush.generateVAPIDKeys();
	mkdirSync('data', { recursive: true });
	writeFileSync(file, JSON.stringify(keys));
	return (store.ttPush = keys);
}

// Le serveur écrit à l'adresse donnée par le navigateur : seuls les services connus sont acceptés.
const SERVICES = /^(fcm\.googleapis\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*notify\.windows\.com)$/;
export function readSubscription(value: unknown): { endpoint: string; p256dh: string; auth: string } | null {
	const v = value as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
	const endpoint = String(v?.endpoint ?? '');
	const p256dh = String(v?.keys?.p256dh ?? ''), auth = String(v?.keys?.auth ?? '');
	if (!URL.canParse(endpoint) || endpoint.length > 1000 || !/^[\w-]{80,100}={0,2}$/.test(p256dh) || !/^[\w-]{20,30}={0,2}$/.test(auth)) return null;
	const url = new URL(endpoint);
	return url.protocol === 'https:' && !url.port && !url.username && SERVICES.test(url.hostname) ? { endpoint, p256dh, auth } : null;
}

export async function savePush(db: Db, userId: string, token: string, sub: { endpoint: string; p256dh: string; auth: string }) {
	const owner = { userId, sessionHash: hash('session', token) };
	await db.insert(pushSubscriptions).values({ ...sub, ...owner }).onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { ...sub, ...owner } });
}
export const removePush = (db: Db, token: string) => db.delete(pushSubscriptions).where(eq(pushSubscriptions.sessionHash, hash('session', token)));
export const hasPush = async (db: Db, token: string) =>
	(await db.select({ id: pushSubscriptions.id }).from(pushSubscriptions).where(eq(pushSubscriptions.sessionHash, hash('session', token))).limit(1)).length > 0;

type Send = (sub: webpush.PushSubscription, payload: string) => Promise<unknown>;
const sendReal: Send = (sub, payload) => {
	const keys = pushKeys()!;
	return webpush.sendNotification(sub, payload, { TTL: 86_400, timeout: 10_000, vapidDetails: { subject: process.env.VAPID_SUBJECT ?? 'mailto:essai@example.com', ...keys } });
};

/** Prévient les téléphones. Le texte d'un message privé n'est jamais envoyé, il s'afficherait sur l'écran verrouillé. */
export async function deliver(db: Db, notices: Notice[], send: Send = sendReal) {
	if (!notices.length || !pushKeys()) return;
	const subs = await db.select().from(pushSubscriptions).where(inArray(pushSubscriptions.userId, [...new Set(notices.map((n) => n.userId))]));
	await Promise.all(
		subs.flatMap((s) =>
			notices.filter((n) => n.userId === s.userId).map(async (n) => {
				try {
					await send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(noticeText(n)));
				} catch (e) {
					const code = (e as { statusCode?: number }).statusCode;
					if (code === 404 || code === 410) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
					else console.error('Notification non envoyée', code ?? (e as Error).message);
				}
			})
		)
	);
}
