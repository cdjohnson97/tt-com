import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SignInForm } from '@/components/AccountForms';
import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
import { safeReturn } from '@/lib/server/auth';
import { getMe } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Connexion' };
export default async function SignIn({ searchParams }: { searchParams: Promise<{ suite?: string }> }) {
	const next = safeReturn(String((await searchParams).suite ?? ''));
	if (await getMe()) redirect(next);
	const suite = `suite=${encodeURIComponent(next)}`;
	return (
		<><Header title="Connexion" back="/" narrow />
			<main className="page wrap narrow">
				<section className="stack">
					<SignInForm next={next} />
					<Link className="link" href={`/connexion/numero?oubli=1&${suite}`}>Code secret oublié</Link>
				</section>
				<section className="card roomy stack">
					<h2>Première fois sur TT.com ?</h2>
					<p className="soft">Il suffit d'un numéro de téléphone. C'est gratuit.</p>
					<Link className="btn" href={`/connexion/numero?${suite}`}>Créer un compte</Link>
				</section>
			</main></>
	);
}
