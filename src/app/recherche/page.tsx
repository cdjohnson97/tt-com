import type { Metadata } from 'next';
import { Field } from '@/components/Field';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Link } from '@/components/Link';
import { OfferCard } from '@/components/OfferCard';
import { PlaceFields } from '@/components/PlaceFields';
import { ShopCard } from '@/components/ShopCard';
import { SearchBar } from '@/components/SearchBar';
import { formatPlace } from '@/lib/format';
import { searchBusinesses } from '@/lib/server/businesses';
import { getDb } from '@/lib/server/db';
import { businessCategory, categoriesOf, categoryBySlug, isCity } from '@/lib/server/lists';
import { searchOffers } from '@/lib/server/search';
import { getPlace } from '@/lib/server/session';

export const metadata: Metadata = { title: 'Recherche' };
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Search({ searchParams }: Props) {
	const p = await searchParams;
	const get = (k: string) => String((Array.isArray(p[k]) ? p[k][0] : p[k]) ?? '');
	const place = await getPlace();
	const chosen = isCity(get('ville'));
	const max = Number(get('prix').replace(/\s/g, ''));
	const kind = get('type');
	const f = {
		text: get('q').slice(0, 100),
		city: chosen ? get('ville') : place.city,
		// La recherche de l'accueil envoie la ville sans le quartier : on garde alors celui de la personne.
		district: (chosen && (p.quartier !== undefined || get('ville') !== place.city) ? get('quartier') : place.district).slice(0, 60),
		category: (categoryBySlug(get('categorie')) ?? businessCategory(get('categorie')))?.slug ?? '',
		maxPrice: Number.isInteger(max) && max > 0 && max <= 100_000_000 ? max : undefined,
		kind: kind === 'cdi' || kind === 'mission' ? (kind as 'cdi' | 'mission') : undefined
	};
	const db = await getDb();
	// Un prix maximum ou un type de contrat ne concerne que les offres.
	const withShops = (f.text || f.category) && !f.maxPrice && !f.kind;
	const [offers, { featured, others }] = await Promise.all([
		businessCategory(f.category) ? [] : searchOffers(db, f),
		withShops ? searchBusinesses(db, { ...f, limit: 12 }) : { featured: [], others: [] }
	]);
	const active = [f.category, f.maxPrice, f.kind].filter(Boolean).length;
	const n = offers.length + featured.length + others.length;
	return (
		<>
			<Header title="Recherche" />
			<main className="page tight wrap" key={JSON.stringify(f)}>
				<SearchBar value={f.text} />
				<div className="results">
					<div className="stack">
						<input className="sr filter-toggle" type="checkbox" id="filtres" aria-label="Afficher les filtres" />
						<div className="row wrapped filter-row">
							<label className="chip tap on" htmlFor="filtres"><Icon name="location_on" size={16} />{formatPlace(f.city, f.district)}</label>
							<label className="chip tap" htmlFor="filtres"><Icon name="tune" size={16} />Filtres{active ? ` (${active})` : ''}</label>
						</div>
						<form className="card stack filters" action="/recherche">
							<input type="hidden" name="q" value={f.text} />
							<PlaceFields city={f.city} district={f.district} names={['ville', 'quartier']} optional />
							<Field label="Catégorie"><select name="categorie" defaultValue={f.category}><option value="">Toutes</option><optgroup label="Services et emplois">{[...categoriesOf('service'), ...categoriesOf('job')].map((c) => <option key={c.slug} value={c.slug}>{c.label}</option>)}</optgroup><optgroup label="Commerces">{categoriesOf('business').map((c) => <option key={c.slug} value={c.slug}>{c.label}</option>)}</optgroup></select></Field>
							<Field label="Type"><select name="type" defaultValue={f.kind ?? ''}><option value="">Tout</option><option value="mission">Mission ou service</option><option value="cdi">Emploi CDI</option></select></Field>
							<Field label="Prix maximum en FCFA"><input name="prix" inputMode="numeric" defaultValue={f.maxPrice ?? ''} placeholder="Sans limite" /></Field>
							<button className="btn primary">Appliquer</button>
							<Link className="link" href="/recherche">Tout effacer</Link>
						</form>
					</div>
					<div className="stack">
						<p className="small soft" role="status">{n} résultat{n > 1 ? 's' : ''} à {f.city}{f.district && ` · ${f.district} d'abord`}</p>
						<div className="offers">
							{featured.map((b) => <ShopCard key={b.id} shop={b} first />)}
							{offers.map((o) => <OfferCard key={o.id} offer={o} />)}
							{others.map((b) => <ShopCard key={b.id} shop={b} />)}
							{!n && (
								<div className="card roomy stack empty">
									<h3>Rien trouvé à {f.city}</h3>
									<p className="soft">Essayez avec moins de filtres, ou publiez votre demande : les personnes de votre ville la verront.</p>
									{(active > 0 || f.text) && <Link className="btn" href="/recherche">Voir toutes les offres de la ville</Link>}
									<Link className="btn primary" href="/publier">Publier une demande</Link>
								</div>
							)}
						</div>
					</div>
				</div>
			</main>
		</>
	);
}
