import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { unlockAdmin } from '@/actions/admin';
import { ActionForm } from '@/components/ActionForm';
import { Field } from '@/components/Field';
import { Header } from '@/components/Header';
import { QrCode } from '@/components/QrCode';
import { drawQr } from '@/lib/qr';
import { getAdmin, getCandidate } from '@/lib/server/session';
import { newKey } from '@/lib/server/totp';
export const metadata: Metadata = { title: 'Double vérification', robots: { index: false } };
export default async function Verification() {
	const me = await getCandidate();
	if (!me) notFound();
	if (await getAdmin()) redirect('/admin');
	const fresh = me.totpSecret ? null : newKey(me.id);
	const code = <Field label="Code de l'application"><input className="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required /></Field>;
	return (
		<><Header title="Double vérification" back="/profil" narrow />
			<main className="page tight wrap narrow">
				{fresh ? <>
					<h2>Protégez l'administration</h2>
					<ol className="steps">
						<li>Installez une application d'authentification, par exemple Google Authenticator.</li>
						<li>Lisez ce QR code avec elle.<QrCode {...drawQr(fresh.uri)} label="QR code à lire avec l'application d'authentification" /><span className="small soft">Sur ce téléphone, <a className="link" href={fresh.uri}>ouvrez l'application</a> ou tapez cette clé :</span><code className="key">{fresh.key.match(/.{4}/g)!.join(' ')}</code></li>
						<li>Tapez le code à 6 chiffres qu'elle affiche.</li>
					</ol>
					<ActionForm action={unlockAdmin} submit="Protéger et ouvrir">
						<input type="hidden" name="cle" value={fresh.sealed} />{code}
						<Field label="Votre code secret TT.com"><input className="code" name="pin" type="password" inputMode="numeric" autoComplete="current-password" maxLength={6} required /></Field>
					</ActionForm>
				</> : <>
					<p className="soft">Ouvrez votre application d'authentification et tapez le code affiché pour TT.com. L'administration reste ouverte 12 heures sur cet appareil.</p>
					<ActionForm action={unlockAdmin} submit="Ouvrir l'administration">{code}</ActionForm>
				</>}
			</main></>
	);
}
