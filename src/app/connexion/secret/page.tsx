import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { startOver } from '@/actions/auth';
import { NewPinForm } from '@/components/AccountForms';
import { Confirm } from '@/components/Confirm';
import { Header } from '@/components/Header';
import { readVerifiedPhone, safeReturn } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { isStale } from '@/lib/server/pin';
import { userByPhone } from '@/lib/server/users';
export const metadata: Metadata = { title: 'Nouveau code secret' };
export default async function SecretPage({ searchParams }: { searchParams: Promise<{ suite?: string }> }) {
	const phone = readVerifiedPhone((await cookies()).get('preuve')?.value);
	const user = phone && (await userByPhone(await getDb(), phone));
	if (!user) redirect('/connexion/numero');
	const old = isStale(user.lastActiveAt);
	const suite = safeReturn(String((await searchParams).suite ?? ''));
	return (
		<><Header title={old ? 'Compte ancien' : 'Nouveau code secret'} back="/connexion" narrow />
			<main className="page tight wrap narrow">
				{old ? <><h2>Ce numéro a déjà un compte</h2><p className="soft">Il n'a pas servi depuis plus de 6 mois. Les opérateurs redonnent parfois un numéro à une autre personne : tapez l'ancien code secret pour retrouver ce compte.</p></>
					: <><h2>Bonjour {user.name}</h2><p className="soft">Choisissez un code secret. Vos autres appareils seront déconnectés.</p></>}
				<NewPinForm next={suite} old={old} />
				{user.role !== 'admin' && <Confirm danger action={startOver} fields={{ suite }} label={old ? "Ce n'est pas mon compte, ou je n'ai plus le code" : "Ce n'est pas mon compte"} text="L'ancien compte de ce numéro sera supprimé avec ses offres et son commerce, et vous créerez le vôtre. On ne peut pas revenir en arrière." yes="Supprimer et créer mon compte" />}
			</main></>
	);
}
