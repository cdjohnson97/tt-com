import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Link } from '@/components/Link';
import { OfferCard } from '@/components/OfferCard';
import { Place } from '@/components/Place';
import { PromoCard } from '@/components/PromoCard';
import { SearchBar } from '@/components/SearchBar';
import { ShopCard } from '@/components/ShopCard';
import { searchBusinesses } from '@/lib/server/businesses';
import { getDb } from '@/lib/server/db';
import { categoriesOf, lists } from '@/lib/server/lists';
import { openPromos } from '@/lib/server/promos';
import { searchOffers } from '@/lib/server/search';
import { getPlace, inApp } from '@/lib/server/session';

const TRY = [['Ménage', '?q=ménage'], ['Plombier', '?q=plombier'], ['Coiffure', '?q=coiffure'], ['Transport', '?q=transport'], ['Emploi CDI', '?type=cdi']];
/** La carte à côté du titre : des exemples, qui ouvrent les vraies offres du même genre. */
const EXAMPLES = [["Ménage complet d'un appartement", "Aujourd'hui · 1 à 2 heures", '3 000', 'ménage'], ["Réparer une fuite d'eau", 'Demi-journée', '10 000', 'plombier']];
const STEPS = [
	['Publiez ou répondez', 'Décrivez votre besoin avec un prix, une durée et un quartier. Ou répondez à une offre avec un court message.'],
	['Discutez dans TT.com', "Posez vos questions et mettez-vous d'accord sur l'heure et le lieu, sans donner votre numéro."],
	['Choisissez', "Vous choisissez la personne qui vous convient. Elle est prévenue, et l'offre se ferme."]
];
const TRUST = [
	['shield', 'Numéro jamais montré', 'Les échanges restent dans TT.com. Votre numéro sert seulement à vous connecter.'],
	['storefront', 'Commerces validés', "L'équipe TT.com regarde chaque fiche avant sa mise en ligne."],
	['payments', "Prix annoncé d'avance", 'Chaque offre affiche son prix en FCFA.'],
	['flag', 'Signalement facile', "Une offre ou un message douteux ? Signalez-le, l'équipe s'en occupe."]
];

export default async function Home() {
	const place = await getPlace();
	const db = await getDb();
	const [offers, promos, { others: shops }] = await Promise.all([
		searchOffers(db, { ...place, limit: 9 }), openPromos(db, { city: place.city, limit: 3 }), searchBusinesses(db, { ...place, limit: 3 })
	]);
	return (
		<>
			<Header />
			<div className="hero"><div className="wrap">
				<div className="hero-main stack">
					<div className="hero-text">
						<h1>Un service, un petit boulot, un emploi, <em>près de chez vous.</em></h1>
						<p>Des missions d'une heure jusqu'au poste en CDI, partout au Congo-Brazzaville, avec le prix toujours affiché.</p>
					</div>
					<div className="here"><Place /></div>
					<SearchBar city={place.city} cities={lists().cities.filter((c) => c.active).map((c) => c.name)} />
					<div className="try"><span className="soft">Par exemple :</span>{TRY.map(([label, query]) => <Link key={label} className="chip tap" href={`/recherche${query}`}>{label}</Link>)}</div>
					<ul className="ticks">{['Prix en FCFA', 'Contact dans TT.com', 'Numéro jamais montré'].map((t) => <li key={t}><Icon name="check" size={18} />{t}</li>)}</ul>
				</div>
				<aside className="demo" aria-label="Exemples de missions">
					<div className="between"><b>Exemples de missions</b><span className="chip">Moungali</span></div>
					{EXAMPLES.map(([title, when, price, word]) => (
						<Link className="card" key={title} href={`/recherche?q=${word}`}><b>{title}</b><span className="small soft">{when}</span><span className="between"><span className="price">{price} FCFA</span><span className="btn primary">Postuler</span></span></Link>
					))}
					<div className="card simple"><b>Nouvelle candidature</b><span className="small soft">« Bonjour, je suis libre cet après-midi. »</span></div>
				</aside>
			</div></div>
			<main className="page wrap">
				{!(await inApp()) && <div className="card between get-app"><Icon name="mobile" /><div><b>TT.com sur Android</b><span className="small soft">L'application, à installer sur votre téléphone</span></div><Link className="btn" href="/application">Télécharger</Link></div>}
				<section className="stack">
					<div className="between"><h2>De quoi avez-vous besoin ?</h2><Link className="link" href="/categories">Tout voir</Link></div>
					<div className="cats">
						{categoriesOf('service').slice(0, 7).map((c) => <Link key={c.slug} href={`/recherche?categorie=${c.slug}`}><Icon name={c.icon} size={22} />{c.short ?? c.label}</Link>)}
						<Link href="/recherche?type=cdi"><Icon name="work" size={22} />Emplois CDI</Link>
					</div>
				</section>
				<section className="stack">
					<div className="between"><h2>Offres près de chez vous</h2><Link className="link" href="/recherche">Toutes les offres</Link></div>
					<nav className="row wrapped" aria-label="Types d'offres"><Link className="chip tap" href="/recherche?type=mission">Missions et services</Link><Link className="chip tap" href="/recherche?type=cdi">Emplois en CDI</Link></nav>
					<div className="offers">
						{offers.map((o) => <OfferCard key={o.id} offer={o} />)}
						{!offers.length && (
							<div className="card roomy stack empty">
								<h3>Aucune offre ici pour le moment</h3>
								<p className="soft">Soyez la première personne à publier à {place.city}.</p>
								<Link className="btn primary" href="/publier">Publier une offre</Link>
							</div>
						)}
					</div>
				</section>
				{promos.length > 0 && <section className="stack">
					<div className="lead"><h2>Prix réservés à TT.com</h2><p className="soft">Des prix proposés par nos commerces partenaires.</p></div>
					<div className="offers">{promos.map((p) => <PromoCard key={p.id} promo={p} />)}</div>
				</section>}
				{shops.length > 0 && <section className="stack">
					<div className="between"><h2>Commerces de votre ville</h2><Link className="link" href="/commerces">Tous les commerces</Link></div>
					<div className="offers">{shops.map((b) => <ShopCard key={b.id} shop={b} />)}</div>
				</section>}
				<section className="stack" id="comment">
					<h2>Comment ça marche</h2>
					<ol className="steps-row">{STEPS.map(([title, text], i) => <li className="card roomy" key={title}><b aria-hidden="true">{i + 1}</b><h3>{title}</h3><p className="soft">{text}</p></li>)}</ol>
					<p className="card row simple"><Icon name="mobile" /><span><b>Inscription simple.</b> Votre numéro congolais, un code reçu par WhatsApp ou SMS, puis un code secret à 6 chiffres que vous choisissez.</span></p>
				</section>
				<section className="stack">
					<h2>En confiance</h2>
					<ul className="trust">{TRUST.map(([icon, title, text]) => <li className="card roomy" key={title}><Icon name={icon} /><h3>{title}</h3><p className="soft">{text}</p></li>)}</ul>
				</section>
				<section className="paths">
					<div className="card stack"><h2>Une mission ou un poste à confier ?</h2><p>Décrivez votre besoin et votre prix en quelques minutes. C'est gratuit.</p><Link className="btn primary" href="/publier">Publier une offre</Link></div>
					<div className="card stack"><h2>Vous avez un commerce ?</h2><p>Salon, hôtel, restaurant, boutique : faites-vous connaître et proposez des prix <b>Réservés à TT.com</b>.</p><Link className="btn" href="/mon-commerce">Ajouter mon commerce</Link></div>
				</section>
			</main>
		</>
	);
}
