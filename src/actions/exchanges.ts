'use server';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { forbidden, redirect } from 'next/navigation';
import { after } from 'next/server';
import type { FormState } from '@/lib/form-state';
import type { Notice } from '@/lib/notices';
import { apply, choose, withdraw } from '@/lib/server/applications';
import { cleanMessage, contact, markRead, sendMessage, setBlock } from '@/lib/server/chat';
import { getDb } from '@/lib/server/db';
import { live } from '@/lib/server/live';
import { Forbidden } from '@/lib/server/offers';
import { deliver, readSubscription, removePush, savePush } from '@/lib/server/push';
import { Refused } from '@/lib/server/refused';
import { getMe, isId, requireUser } from '@/lib/server/session';

const push = (notices: Notice[]) => after(async () => deliver(await getDb(), notices));
const key = (v: unknown) => String(v ?? '').slice(0, 64) || crypto.randomUUID();

async function firstMessage(form: FormData, way: 'postuler' | 'contacter'): Promise<FormState> {
	const offerId = String(form.get('offre'));
	if (!isId(offerId)) forbidden();
	const me = await requireUser(`/offres/${offerId}/${way}`);
	let to: string;
	try {
		const act = way === 'postuler' ? apply : contact;
		const { conversationId, notices } = await act(await getDb(), me.id, offerId, cleanMessage(form.get('message')), key(form.get('cle')));
		push(notices);
		live.emit(conversationId);
		to = conversationId;
	} catch (e) {
		if (e instanceof Refused) return { errors: { message: e.message } };
		throw e;
	}
	revalidatePath('/', 'layout');
	redirect(`/messages/${to}`);
}
export const applyToOffer = async (_: FormState, form: FormData) => firstMessage(form, 'postuler');
export const askAboutOffer = async (_: FormState, form: FormData) => firstMessage(form, 'contacter');

export async function chooseApplicant(_: FormState, form: FormData): Promise<FormState> {
	const me = await requireUser('/profil/offres');
	const id = String(form.get('id'));
	if (!isId(id)) forbidden();
	try {
		push((await choose(await getDb(), me.id, id)).notices);
	} catch (e) {
		if (e instanceof Refused) return { errors: { form: e.message } };
		if (e instanceof Forbidden) forbidden();
		throw e;
	}
	revalidatePath('/', 'layout');
	return null;
}

export async function withdrawApplication(_: FormState, form: FormData): Promise<FormState> {
	const me = await requireUser('/profil/candidatures');
	const id = String(form.get('id'));
	if (!isId(id)) forbidden();
	try {
		push(await withdraw(await getDb(), me.id, id));
	} catch (e) {
		if (e instanceof Forbidden) forbidden();
		throw e;
	}
	revalidatePath('/', 'layout');
	return null;
}

export async function blockPerson(_: FormState, form: FormData): Promise<FormState> {
	const id = String(form.get('id'));
	if (!isId(id)) forbidden();
	const me = await requireUser(`/messages/${id}`);
	try {
		await setBlock(await getDb(), me.id, id, form.get('faire') === 'bloquer');
	} catch (e) {
		if (e instanceof Refused) return { errors: { form: e.message } };
		throw e;
	}
	revalidatePath('/', 'layout');
	return null;
}

/** Appelé par la page de discussion : la réponse dit si le message est gardé, ou pourquoi il est refusé. */
export async function sendChat(conversationId: string, body: string, clientKey: string): Promise<{ ok: true } | { ok: false; reason: string }> {
	const me = await getMe();
	if (!me) return { ok: false, reason: 'Reconnectez-vous pour écrire.' };
	if (!isId(conversationId)) return { ok: false, reason: "Cette discussion n'existe pas." };
	try {
		const { notices } = await sendMessage(await getDb(), me.id, conversationId, cleanMessage(body), key(clientKey));
		push(notices);
		live.emit(conversationId);
		return { ok: true };
	} catch (e) {
		if (e instanceof Refused) return { ok: false, reason: e.message };
		throw e;
	}
}

export async function readChat(conversationId: string) {
	const me = await getMe();
	if (me && isId(conversationId)) await markRead(await getDb(), me.id, conversationId);
}

export async function setPush(subscription: unknown): Promise<boolean> {
	const me = await getMe();
	const token = (await cookies()).get('session')?.value;
	if (!me || !token) return false;
	const db = await getDb();
	if (!subscription) {
		await removePush(db, token);
		return true;
	}
	const sub = readSubscription(subscription);
	if (sub) await savePush(db, me.id, token, sub);
	return !!sub;
}
