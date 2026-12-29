import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Contact } from '@/components/Contact';
import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
export const metadata: Metadata = { title: 'Vos données', description: 'Ce que TT.com garde sur vous, pourquoi, et comment tout supprimer.' };
export default async function Privacy() {
	await connection();
	return (
		<><Header title="Vos données" back="/" narrow />
			<main className="page wrap narrow prose">
				<section><h2>Ce que nous gardons</h2><ul><li><b>Votre numéro</b>, pour vous connecter. Il n'est jamais montré aux autres.</li><li><b>Votre nom, ville, quartier, métiers et photo</b>, visibles par tous.</li><li><b>Vos offres et votre fiche de commerce</b>, visibles par tous.</li><li><b>Vos messages, candidatures et codes promo</b>, visibles par vous et par la personne ou le commerce concernés.</li><li><b>Vos appareils connectés</b>, pour que vous puissiez les déconnecter.</li><li><b>Votre adresse internet, brouillée</b>, contre les abus.</li></ul></section>
				<section><h2>Ce que nous ne faisons pas</h2><ul><li>Nous ne vendons pas vos données.</li><li>Nous ne demandons pas la position de votre téléphone. Celle qui est cachée dans une photo est effacée.</li><li>Nous ne lisons pas vos discussions, sauf si l'une des deux personnes signale la discussion.</li></ul></section>
				<section><h2>Qui d'autre intervient</h2><p>Le code de connexion passe par WhatsApp ou par un service de SMS, qui reçoit votre numéro. Si vous acceptez les notifications, elles passent par le service de votre navigateur, par exemple Google.</p></section>
				<section><h2>Combien de temps</h2><ul><li>Codes de connexion et adresse brouillée : 30 jours.</li><li>Avis dans l'application : 90 jours.</li><li>Appareil sans activité : déconnecté après 90 jours.</li><li>Le reste : tant que votre compte existe.</li></ul></section>
				<section><h2>Tout supprimer</h2><p>Ouvrez <Link className="link" href="/profil/modifier">Modifier mon profil</Link>, puis « Supprimer mon compte ». Votre nom, votre numéro, vos photos, vos offres et la présentation de votre commerce sont effacés ou retirés aussitôt.</p><p>Vos messages restent chez les personnes qui les ont reçus, sous « Compte supprimé ». Nous gardons aussi le nom du commerce avec l'historique de ses paiements, ainsi que les signalements.</p></section>
				<section><Contact /><p><Link className="link" href="/regles">Les règles de TT.com</Link></p></section>
			</main></>
	);
}
