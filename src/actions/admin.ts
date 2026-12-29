'use server';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { forbidden, notFound, redirect } from 'next/navigation';
import { after } from 'next/server';
import type { FormState } from '@/lib/form-state';
import type { Notice } from '@/lib/notices';
import { TARGETS, type TargetType } from '@/lib/reports';
import { getDb } from '@/lib/server/db';
import { addCategory, addCity, editCategory, editCity } from '@/lib/server/lists';
import { deliver } from '@/lib/server/push';
import { Refused } from '@/lib/server/refused';
import { createReport, decide, type Decision } from '@/lib/server/reports';
import { getCandidate, isId, requireAdmin, requireUser } from '@/lib/server/session';
import { reactivate, suspend } from '@/lib/server/suspension';
import { verifyAdmin } from '@/lib/server/totp';

const push = (notices: Notice[]) => after(async () => deliver(await getDb(), notices));
const idFrom = (form: FormData) => {
	const id = String(form.get('id'));
	if (!isId(id)) forbidden();
	return id;
};
async function told(work: () => Promise<unknown>): Promise<FormState> {
	try {
		await work();
	} catch (e) {
		if (e instanceof Refused) return { errors: { form: e.message } };
		throw e;
	}
	revalidatePath('/', 'layout');
	return null;
}

export async function unlockAdmin(_: FormState, form: FormData): Promise<FormState> {
	const me = await getCandidate(), token = (await cookies()).get('session')?.value;
	if (!me || !token) notFound();
	const failed = await told(async () => verifyAdmin(await getDb(), me.id, token, form));
	if (failed) return failed;
	redirect('/admin');
}
export async function moderate(_: FormState, form: FormData): Promise<FormState> {
	const me = await requireAdmin(), id = idFrom(form), db = await getDb(), reason = form.get('raison'), what = String(form.get('faire'));
	if (what === 'suspendre-compte') return told(async () => push(await suspend(db, me.id, id, reason)));
	if (what === 'retablir') return told(() => reactivate(db, me.id, id));
	if (!['classer', 'justifie', 'retirer', 'suspendre'].includes(what)) return { errors: { form: 'Action inconnue.' } };
	const failed = await told(async () => push(await decide(db, me.id, id, what as Decision, reason)));
	if (failed) return failed;
	redirect('/admin/signalements');
}
export async function changeLists(_: FormState, form: FormData): Promise<FormState> {
	const me = await requireAdmin(), db = await getDb();
	const work = { 'ajouter-ville': addCity, ville: editCity, 'ajouter-categorie': addCategory, categorie: editCategory }[String(form.get('faire'))];
	if (!work) return { errors: { form: 'Action inconnue.' } };
	return (await told(() => work(db, me.id, form))) ?? { info: 'Enregistré.' };
}
export async function sendReport(_: FormState, form: FormData): Promise<FormState> {
	const type = String(form.get('type')) as TargetType, id = idFrom(form);
	if (!Object.hasOwn(TARGETS, type)) forbidden();
	const me = await requireUser(`/signaler/${type}/${id}`);
	const failed = await told(async () => createReport(await getDb(), me.id, type, id, form));
	if (failed) return failed;
	redirect(`/signaler/${type}/${id}?envoye=1`);
}
