import type { Metadata } from 'next';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Link } from '@/components/Link';
import { inApp } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Application Android', description: "Télécharger l'application TT.com pour Android." };
export default async function AppPage() {
	return (
		<><Header title="Application Android" back="/" narrow />
			<main className="page tight wrap narrow">
				{(await inApp())
					? <p className="notice good">Vous utilisez déjà l'application. Pour la mettre à jour, ouvrez TT.com dans votre navigateur et téléchargez-la à nouveau.</p>
					: <>
						<h2>TT.com sur votre téléphone</h2>
						<p className="soft">Pour Android 8 ou plus récent. Environ 5 Mo à télécharger.</p>
						<a className="btn primary full" href="/tt-com.apk" download="TT.com.apk"><Icon name="mobile" />Télécharger l'application</a>
						<h2>Pour l'installer</h2>
						<ol className="steps">
							<li>Quand le téléchargement est fini, ouvrez le fichier <b>TT.com.apk</b>.</li>
							<li>Si Android le demande, autorisez votre navigateur à installer des applications.</li>
							<li>Touchez <b>Installer</b>, puis ouvrez TT.com.</li>
						</ol>
						<p className="notice">Android peut afficher un avertissement, car l'application n'est pas encore sur le Play Store. Téléchargez-la seulement depuis cette page.</p>
						<p className="soft">Sur iPhone ou ordinateur, utilisez le site : <Link className="link" href="/">ouvrir TT.com</Link></p>
					</>}
			</main></>
	);
}
