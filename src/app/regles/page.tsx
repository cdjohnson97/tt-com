import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Contact } from '@/components/Contact';
import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
export const metadata: Metadata = { title: 'Règles', description: "Ce qui est permis et interdit sur TT.com." };
export default async function Rules() {
	await connection();
	return (
		<><Header title="Règles de TT.com" back="/" narrow />
			<main className="page wrap narrow prose">
				<section><h2>Qui peut utiliser TT.com</h2><p>Les personnes de 18 ans et plus, avec leur propre numéro. Un compte par personne.</p></section>
				<section><h2>Ce qui est interdit</h2><ul><li>Demander de l'argent d'avance pour un travail ou un emploi.</li><li>Publier une fausse annonce, un faux prix ou un faux commerce.</li><li>Proposer un travail à une personne de moins de 18 ans.</li><li>Insulter, menacer, harceler ou discriminer.</li><li>Proposer des services sexuels, des armes, des drogues ou toute activité interdite par la loi.</li><li>Montrer le numéro, l'adresse ou la photo d'une personne sans son accord.</li></ul></section>
				<section><h2>Pour votre sécurité</h2><ul><li>Ne payez jamais avant d'avoir vu le travail, la chambre ou le produit.</li><li>Ne donnez votre code secret à personne. TT.com ne le demande jamais par message.</li><li>Gardez vos échanges dans l'application : on peut vous aider en cas de problème.</li></ul></section>
				<section><h2>Ce que fait TT.com</h2><p>TT.com met les personnes en relation. Le travail, le prix et le paiement se décident entre vous.</p><p>Chacun peut signaler une offre, un commerce, un prix, une discussion ou une personne. TT.com peut alors retirer un contenu ou suspendre un compte, en donnant la raison.</p></section>
				<section><Contact /><p><Link className="link" href="/confidentialite">Vos données personnelles</Link></p></section>
			</main></>
	);
}
