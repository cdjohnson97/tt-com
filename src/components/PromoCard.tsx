import { formatPlace, formatPrice } from '@/lib/format';
import type { PromoSummary } from '@/lib/server/promos';
import { Link } from './Link';
export const PromoCard = ({ promo: p, here }: { promo: PromoSummary; here?: boolean }) => (
	<Link className="card promo" href={`/promos/${p.id}`}>
		<span className="chip reserved">Réservé à TT.com</span>
		<h3>{p.service}</h3>
		{!here && <p className="small soft">{p.business.name} · {formatPlace(p.business.city, p.business.district)}{p.business.example && ' · Exemple'}</p>}
		<p className="deal"><span className="price">{formatPrice(p.ttPrice)}</span> <s className="soft">{formatPrice(p.normalPrice)}</s></p>
		<span className="btn blue" aria-hidden="true">Voir ce prix</span>
	</Link>
);
