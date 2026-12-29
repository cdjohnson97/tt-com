import type { Metadata } from 'next';
import { PhoneForm } from '@/components/AccountForms';
import { Header } from '@/components/Header';
import { safeReturn } from '@/lib/server/auth';
import { channels, onScreen } from '@/lib/server/sms';
export const metadata: Metadata = { title: 'Votre numéro' };
export default async function PhonePage({ searchParams }: { searchParams: Promise<{ suite?: string; oubli?: string }> }) {
	const { suite, oubli } = await searchParams;
	const next = safeReturn(String(suite ?? ''));
	return (
		<><Header title={oubli ? 'Code secret oublié' : 'Créer un compte'} back={`/connexion?suite=${encodeURIComponent(next)}`} narrow />
			<main className="page tight wrap narrow">
				<h2>Entrez votre numéro</h2>
				<p className="soft">{onScreen() ? "Version d'essai : le code s'affichera à l'écran, aucun message n'est envoyé." : oubli ? 'Nous vous envoyons un code, puis vous choisirez un nouveau code secret.' : 'Nous vous envoyons un code pour le vérifier. Votre numéro ne sera jamais montré aux autres.'}</p>
				<PhoneForm next={next} sms={channels().includes('sms')} screen={onScreen()} />
			</main></>
	);
}
