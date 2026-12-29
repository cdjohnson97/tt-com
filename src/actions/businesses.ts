'use server';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { forbidden, notFound, redirect } from 'next/navigation';
import { after } from 'next/server';
import type { FormState } from '@/lib/form-state';
import { readWeek } from '@/lib/hours';
import type { Notice } from '@/lib/notices';
import { approve, reject, removeBusiness, removePromo, startPartnership, setRole, stopPartnership } from '@/lib/server/admin';
import { addBusinessPhoto, businessOf, removeBusinessPhoto, saveBusiness, validateBusiness } from '@/lib/server/businesses';
import { cleanMessage, contactBusiness } from '@/lib/server/chat';
import { getDb } from '@/lib/server/db';
import { live } from '@/lib/server/live';
import { BadPhoto, dropPhoto, savePhoto } from '@/lib/server/photos';
import { checkPromoCode, createPromo, stopPromo, takeCode, usePromoCode, validatePromo, type CodeCheck } from '@/lib/server/promos';
import { deliver } from '@/lib/server/push';
import { Refused } from '@/lib/server/refused';
import { getMe, isId, requireAdmin, requireUser } from '@/lib/server/session';
import { openAdmin } from '@/lib/server/totp';
import { tidyPhotos } from '@/lib/server/tidy';

const push = (notices: Notice[]) => after(async () => deliver(await getDb(), notices));
const idFrom = (form: FormData, key = 'id') => {
	const id = String(form.get(key));
	if (!isId(id)) forbidden();
	return id;
};
/** Une raison de refus devient un message dans la page ; toute autre erreur reste une erreur. */
async function told(work: () => Promise<unknown>, field = 'form'): Promise<FormState> {
	try {
		await work();
	} catch (e) {
		if (e instanceof Refused || e instanceof BadPhoto) return { errors: { [field]: e.message } };
		throw e;
	}
	revalidatePath('/', 'layout');
	return null;
}

export async function saveShop(_: FormState, form: FormData): Promise<FormState> {
	const me = await requireUser('/mon-commerce/fiche');
	const result = validateBusiness(form, readWeek(form));
	if (!result.ok) return { errors: result.errors };
	const db = await getDb();
	const first = !(await businessOf(db, me.id));
	const failed = await told(() => saveBusiness(db, me.id, result.value));
	if (failed) return failed;
	redirect(first ? '/mon-commerce/photos?nouveau=1' : '/mon-commerce');
}
export async function addPhoto(_: FormState, form: FormData): Promise<FormState> {
	const me = await requireUser('/mon-commerce/photos');
	const file = form.get('photo');
	if (!(file instanceof File) || !file.size) return { errors: { photo: 'Choisissez une photo.' } };
	return told(async () => {
		const db = await getDb();
		// On vérifie la fiche avant d'enregistrer un fichier.
		if (!(await businessOf(db, me.id))) throw new Refused('Créez d’abord la fiche de votre commerce.');
		const photo = await savePhoto(file);
		try {
			await addBusinessPhoto(db, me.id, photo);
		} catch (e) {
			await dropPhoto(photo);
			throw e;
		}
	}, 'photo');
}
export async function deletePhoto(form: FormData) {
	const me = await requireUser('/mon-commerce/photos');
	const db = await getDb();
	await tidyPhotos(db, me.id, () => removeBusinessPhoto(db, me.id, idFrom(form)));
	revalidatePath('/', 'layout');
}

export async function publishPromo(_: FormState, form: FormData): Promise<FormState> {
	const me = await requireUser('/mon-commerce/promos');
	const result = validatePromo(form);
	if (!result.ok) return { errors: result.errors };
	const failed = await told(async () => createPromo(await getDb(), me.id, result.value));
	if (failed) return failed;
	redirect('/mon-commerce/promos?publiee=1');
}
export async function endPromo(_: FormState, form: FormData): Promise<FormState> {
	const me = await requireUser('/mon-commerce/promos');
	return told(async () => stopPromo(await getDb(), me.id, idFrom(form)));
}
export async function getCode(_: FormState, form: FormData): Promise<FormState> {
	const id = idFrom(form);
	const me = await requireUser(`/promos/${id}`);
	const failed = await told(async () => takeCode(await getDb(), me.id, id));
	if (failed) return failed;
	redirect('/profil/codes');
}

/** Page du commerce : lire un code, puis confirmer qu'il est utilisé. */
export async function readPromoCode(code: string, use: boolean): Promise<{ ok: true; found: CodeCheck } | { ok: false; reason: string }> {
	const me = await getMe();
	if (!me) return { ok: false, reason: 'Reconnectez-vous pour valider un code.' };
	try {
		return { ok: true, found: await (use ? usePromoCode : checkPromoCode)(await getDb(), me.id, code) };
	} catch (e) {
		if (e instanceof Refused) return { ok: false, reason: e.message };
		throw e;
	}
}

export async function contactShop(_: FormState, form: FormData): Promise<FormState> {
	const id = idFrom(form, 'offre');
	const me = await requireUser(`/commerces/${id}/contacter`);
	let to = '';
	const failed = await told(async () => {
		const { conversationId, notices } = await contactBusiness(await getDb(), me.id, id, cleanMessage(form.get('message')), String(form.get('cle') ?? '').slice(0, 64) || crypto.randomUUID());
		push(notices);
		live.emit(conversationId);
		to = conversationId;
	}, 'message');
	if (failed) return failed;
	redirect(`/messages/${to}`);
}

export async function adminAct(_: FormState, form: FormData): Promise<FormState> {
	const me = await requireAdmin();
	const id = idFrom(form), db = await getDb(), reason = form.get('raison');
	return told(async () => {
		switch (form.get('faire')) {
			case 'valider': return push(await approve(db, me.id, id));
			case 'refuser': return push(await reject(db, me.id, id, reason));
			case 'retirer': return push(await removeBusiness(db, me.id, id, reason));
			case 'partenaire': return startPartnership(db, me.id, id, form);
			case 'arreter': return stopPartnership(db, me.id, id, idFrom(form, 'partenariat'));
			case 'promo': return push(await removePromo(db, me.id, id, idFrom(form, 'promo'), reason));
			default: throw new Refused('Action inconnue.');
		}
	});
}
/** Seulement sur l'ordinateur de développement, pour essayer l'administration sans application d'authentification. */
export async function becomeAdmin() {
	if (process.env.NODE_ENV !== 'development') notFound();
	const me = await requireUser('/profil'), db = await getDb();
	await setRole(db, me.id, 'admin');
	await openAdmin(db, (await cookies()).get('session')!.value);
	redirect('/admin');
}
