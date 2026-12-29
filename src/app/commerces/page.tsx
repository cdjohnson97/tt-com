import type { Metadata } from 'next';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Link } from '@/components/Link';
import { Place } from '@/components/Place';
import { PromoCard } from '@/components/PromoCard';
import { SearchBar } from '@/components/SearchBar';
import { ShopCard } from '@/components/ShopCard';
import { searchBusinesses } from '@/lib/server/businesses';
import { getDb } from '@/lib/server/db';
import { businessCategory, categoriesOf } from '@/lib/server/lists';
import { openPromos } from '@/lib/server/promos';
import { getPlace } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Commerces', description: 'Salons, hôtels, restaurants et boutiques du Congo, avec des prix réservés à TT.com.' };
export default async function Businesses({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
	const p = await searchParams;
	const text = String(p.q ?? '').slice(0, 100);
	const place = await getPlace();
	const db = await getDb();
	const kind = businessCategory(String(p.categorie ?? ''));
	const looking = !!text || !!kind;
	const [{ featured, others }, promos] = await Promise.all([searchBusinesses(db, { ...place, text, category: kind?.slug }), looking ? [] : openPromos(db, { city: place.city, limit: 6 })]);
	const n = featured.length + others.length;
	return (
		<><Header title="Commerces" back="/"><Place /></Header>
			<main className="page wrap">
				<div className="stack">
					<SearchBar value={text} action="/commerces" label="Rechercher un commerce" placeholder="Coiffeur, hôtel, pharmacie..." />
					<nav className="row wrapped" aria-label="Catégories de commerces">
						{categoriesOf('business').map((c) => <Link key={c.slug} className={`chip tap${c === kind ? ' on' : ''}`} href={c === kind ? '/commerces' : `/commerces?categorie=${c.slug}`} aria-current={c === kind ? 'true' : undefined}><Icon name={c.icon} size={16} />{c.label}</Link>)}
					</nav>
				</div>
				{promos.length > 0 && <section className="stack"><h2>Prix réservés à TT.com</h2><div className="offers">{promos.map((x) => <PromoCard key={x.id} promo={x} />)}</div></section>}
				<section className="stack">
					<h2>{kind?.label ?? 'Tous les commerces'} à {place.city}</h2>
					{looking && <p className="small soft" role="status">{n} résultat{n > 1 ? 's' : ''}</p>}
					<div className="offers">
						{featured.map((b) => <ShopCard key={b.id} shop={b} first />)}
						{others.map((b) => <ShopCard key={b.id} shop={b} />)}
						{!n && <div className="card roomy stack empty"><h3>Aucun commerce trouvé à {place.city}</h3><p className="soft">Essayez une autre ville ou un autre mot.</p>{looking && <Link className="btn" href="/commerces">Voir tous les commerces</Link>}</div>}
					</div>
				</section>
				<section className="card roomy stack shops"><h2>Vous avez un commerce ?</h2><p>Créez votre fiche gratuitement et faites-vous connaître dans votre quartier.</p><Link className="btn" href="/mon-commerce"><Icon name="storefront" />Ajouter mon commerce</Link></section>
			</main></>
	);
}
