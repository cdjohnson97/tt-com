import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SignUpForm } from '@/components/AccountForms';
import { Header } from '@/components/Header';
import { readVerifiedPhone, safeReturn } from '@/lib/server/auth';
import { getPlace } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Créer mon compte' };
export default async function SignUp({ searchParams }: { searchParams: Promise<{ suite?: string }> }) {
	if (!readVerifiedPhone((await cookies()).get('preuve')?.value)) redirect('/connexion/numero');
	return (
		<><Header title="Créer mon compte" back="/connexion/numero" narrow />
			<main className="page tight wrap narrow"><p className="soft">Encore quelques mots sur vous, et c'est fini.</p><SignUpForm next={safeReturn(String((await searchParams).suite ?? ''))} place={await getPlace()} /></main></>
	);
}
