import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { CodeForm } from '@/components/AccountForms';
import { Header } from '@/components/Header';
import { displayPhone } from '@/lib/phone';
import { safeReturn } from '@/lib/server/auth';
import { channels, devInbox, onScreen } from '@/lib/server/sms';
export const metadata: Metadata = { title: 'Code reçu' };
export default async function Code({ searchParams }: { searchParams: Promise<{ suite?: string }> }) {
	const phone = (await cookies()).get('numero')?.value;
	if (!phone) redirect('/connexion/numero');
	const trial = process.env.NODE_ENV === 'development' || onScreen() ? devInbox.get(phone) : undefined;
	return (
		<><Header title="Connexion" back="/connexion/numero" narrow />
			<main className="page tight wrap narrow">
				<h2>{onScreen() ? 'Entrez le code affiché' : 'Entrez le code reçu'}</h2>
				<p className="soft">{onScreen() ? 'Pour le' : 'Envoyé au'} {displayPhone(phone)}. Il est valable 10 minutes.</p>
				{trial && <p className="notice"><strong>Essai, aucun message envoyé.</strong><br />{trial}</p>}
				<CodeForm next={safeReturn(String((await searchParams).suite ?? ''))} sms={channels().includes('sms')} screen={onScreen()} />
			</main></>
	);
}
