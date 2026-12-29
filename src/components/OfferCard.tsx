import { DURATIONS, PRICE_UNITS } from '@/lib/catalog';
import { formatPlace, formatPrice, timeAgo } from '@/lib/format';
import { categoryBySlug } from '@/lib/server/lists';
import type { OfferSummary } from '@/lib/server/search';
import { Icon } from './Icon';
import { Link } from './Link';
/** Toute la carte est un lien : le bouton jaune n'est qu'un repère pour l'œil. */
export function OfferCard({ offer: o }: { offer: OfferSummary }) {
	const kind = categoryBySlug(o.category);
	return (
		<Link className="card job" href={`/offres/${o.id}`}>
			<div className="chips">{kind && <span className="chip kind">{kind.short ?? kind.label}</span>}{o.example && <span className="chip sample">Exemple</span>}</div>
			<div className="main">
				<div><h3>{o.title}</h3><p className="small soft">{o.author} · {timeAgo(o.createdAt)}</p></div>
				{o.photo && <img src={`/photos/${o.photo}-s`} alt="" width={64} height={64} loading="lazy" />}
			</div>
			<p className="fact"><Icon name="location_on" size={16} />{formatPlace(o.city, o.district)}</p>
			<p className="fact"><Icon name="schedule" size={16} />{DURATIONS[o.duration]}</p>
			<div className="end"><span className="price"><span>{o.type === 'service' && 'Dès '}{formatPrice(o.price)}</span><small>{PRICE_UNITS[o.priceUnit]}</small></span><span className="btn primary" aria-hidden="true">Voir l'offre</span></div>
		</Link>
	);
}
