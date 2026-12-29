import { businessCategory } from '@/lib/server/lists';
import { formatPlace } from '@/lib/format';
import type { BusinessSummary } from '@/lib/server/businesses';
import { Icon } from './Icon';
import { Link } from './Link';
export function ShopCard({ shop: b, first }: { shop: BusinessSummary; first?: boolean }) {
	const kind = businessCategory(b.category);
	return (
		<Link className={`card offer${first ? ' first' : ''}`} href={`/commerces/${b.id}`}>
			{b.photo ? <img src={`/photos/${b.photo}-s`} alt="" width={64} height={64} loading="lazy" /> : <span className="shop-icon"><Icon name={kind?.icon ?? 'storefront'} size={28} /></span>}
			<div>
				<h3>{b.name}</h3>
				<p className="small soft">{kind?.label} · {formatPlace(b.city, b.district)}</p>
				<div className="row wrapped">{b.partner && <PartnerChip />}{b.example && <span className="chip sample">Exemple</span>}</div>
			</div>
		</Link>
	);
}
export const PartnerChip = () => <span className="chip partner"><Icon name="verified" size={14} />Partenaire</span>;
