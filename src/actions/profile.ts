'use server';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import type { FormState } from '@/lib/form-state';
import type { Notice } from '@/lib/notices';
import { getDb } from '@/lib/server/db';
import { isCity } from '@/lib/server/lists';
import { BadPhoto, savePhoto } from '@/lib/server/photos';
import { deliver } from '@/lib/server/push';
import { Refused } from '@/lib/server/refused';
import { cookie, requireUser } from '@/lib/server/session';
import { tidyPhotos } from '@/lib/server/tidy';
import { deleteAccount, updateProfile, validateProfile } from '@/lib/server/users';

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
	const me = await requireUser('/profil/modifier');
	const result = validateProfile(form);
	if (!result.ok) return { errors: result.errors };
	const file = form.get('photo');
	let photo: string | undefined;
	try {
		if (file instanceof File && file.size) photo = await savePhoto(file);
	} catch (e) {
		if (e instanceof BadPhoto) return { errors: { photo: e.message } };
		throw e;
	}
	const db = await getDb();
	await tidyPhotos(db, me.id, () => updateProfile(db, me.id, { ...result.value, ...(photo && { photo }) }));
	revalidatePath('/', 'layout');
	redirect('/profil');
}

export async function removeAccount(_: FormState, form: FormData): Promise<FormState> {
	const me = await requireUser('/profil/modifier');
	if (form.get('confirme') !== 'on') return { errors: { confirme: 'Cochez la case pour confirmer.' } };
	const db = await getDb();
	let notices: Notice[];
	try {
		notices = await tidyPhotos(db, me.id, () => deleteAccount(db, me.id));
	} catch (e) {
		if (e instanceof Refused) return { errors: { form: e.message } };
		throw e;
	}
	after(() => deliver(db, notices));
	(await cookies()).delete('session');
	revalidatePath('/', 'layout');
	redirect('/');
}

export async function choosePlace(form: FormData) {
	await getDb();
	const city = String(form.get('city'));
	const district = String(form.get('district') ?? '').replace(/\|/g, ' ').trim().slice(0, 60);
	if (isCity(city)) (await cookies()).set('lieu', `${city}|${district}`, cookie(31_536_000));
	redirect('/');
}
