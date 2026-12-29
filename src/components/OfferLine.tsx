import { formatPlace, formatPrice } from '@/lib/format';
import { Link } from './Link';
type O = { id: string; title: string; price: number; type: string; city: string; district: string };
/** Rappel de l'offre en haut d'une discussion ou d'une candidature. */
export const OfferLine = ({ offer: o }: { offer: O }) => (
	<Link className="card between line" href={`/offres/${o.id}`}><span className="who">{o.title}<span className="small soft">{formatPlace(o.city, o.district)}</span></span><span className="price">{o.type === 'service' && 'Dès '}{formatPrice(o.price)}</span></Link>
);
