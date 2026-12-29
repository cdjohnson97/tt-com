'use server';
import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { forbidden, redirect } from 'next/navigation';
import { after } from 'next/server';
import type { FormState } from '@/lib/form-state';
import { getDb } from '@/lib/server/db';
import { closeOffer, createOffer, Forbidden, renewOffer, updateOffer, validateOffer, type OfferInput } from '@/lib/server/offers';
import { BadPhoto, savePhoto } from '@/lib/server/photos';
import { deliver } from '@/lib/server/push';
import { Refused } from '@/lib/server/refused';
import { isId, requireUser } from '@/lib/server/session';
import { tidyPhotos } from '@/lib/server/tidy';

type Read = { ok: true; value: OfferInput & { photo?: string } } | { ok: false; errors: Record<string, string> };

async function read(form: FormData): Promise<Read> {
	const result = validateOffer(form);
	const file = form.get('photo');
	if (!result.ok || !(file instanceof File) || !file.size) return result;
	try {
		return { ok: true, value: { ...result.value, photo: await savePhoto(file) } };
	} catch (e) {
		if (e instanceof BadPhoto) return { ok: false, errors: { photo: e.message } };
		throw e;
	}
}

const orForbidden = (e: unknown): never => {
	if (e instanceof Forbidden) forbidden();
	throw e;
};

export async function publishOffer(_: FormState, form: FormData): Promise<FormState> {
	const me = await requireUser('/publier');
	const result = await read(form);
	if (!result.ok) return { errors: result.errors };
	const key = String(form.get('submissionKey') ?? '').slice(0, 64) || randomUUID();
	const id = await createOffer(await getDb(), me.id, result.value, key);
	revalidatePath('/', 'layout');
	redirect(`/offres/${id}?publiee=1`);
}

export async function editOffer(_: FormState, form: FormData): Promise<FormState> {
	const id = String(form.get('id'));
	const me = await requireUser('/profil/offres');
	if (!isId(id)) forbidden();
	const result = await read(form);
	if (!result.ok) return { errors: result.errors };
	const db = await getDb();
	try {
		const notices = await tidyPhotos(db, me.id, () => updateOffer(db, me.id, id, result.value));
		after(() => deliver(db, notices));
	} catch (e) {
		if (e instanceof Refused) return { errors: { form: e.message } };
		orForbidden(e);
	}
	revalidatePath('/', 'layout');
	redirect(`/offres/${id}`);
}

export async function changeOffer(form: FormData) {
	const id = String(form.get('id'));
	const me = await requireUser('/profil/offres');
	if (!isId(id)) forbidden();
	const db = await getDb();
	if (form.get('faire') === 'fermer') await closeOffer(db, me.id, id).catch(orForbidden);
	else {
		const notices = await renewOffer(db, me.id, id).catch(orForbidden);
		after(() => deliver(db, notices));
	}
	revalidatePath('/', 'layout');
}
