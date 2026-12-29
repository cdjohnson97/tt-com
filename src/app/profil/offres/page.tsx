import type { Metadata } from 'next';
import { changeOffer } from '@/actions/offers';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Link } from '@/components/Link';
import { formatPlace, formatPrice } from '@/lib/format';
import { applicantCounts } from '@/lib/server/applications';
import { getDb } from '@/lib/server/db';
import { offersOf, offerState } from '@/lib/server/offers';
import { requireUser } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Mes offres' };
const LABELS = { open: 'Ouverte', filled: 'Pourvue', closed: 'Fermée', expired: 'Expirée', removed: 'Retirée' };
const day = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Africa/Brazzaville' });
export default async function MyOffers() {
	const me = await requireUser('/profil/offres');
	const db = await getDb();
	const [offers, counts] = await Promise.all([offersOf(db, me.id), applicantCounts(db, me.id)]);
	return (
		<><Header title="Mes offres et mes demandes" back="/profil" narrow />
			<main className="page tight wrap narrow">
				{offers.map((o) => {
					const state = offerState(o);
					const open = state === 'open';
					return (
						<article className="card stack" key={o.id}>
							<div className="between"><span className={`chip ${open ? 'ok' : 'off'}`}>{LABELS[state]}</span><span className="price">{formatPrice(o.price)}</span></div>
							<div><h3><Link className="open" href={`/offres/${o.id}`}>{o.title}</Link></h3><p className="small soft">{formatPlace(o.city, o.district)}{open && ` · jusqu'au ${day.format(o.expiresAt)}`}</p></div>
							{o.type === 'request' && <Link className="btn" href={`/offres/${o.id}/candidats`}><Icon name="group" />{counts.get(o.id) ? `Voir les candidats (${counts.get(o.id)})` : 'Pas encore de candidat'}</Link>}
							<form className="row" action={changeOffer}>
								<input type="hidden" name="id" value={o.id} /><input type="hidden" name="faire" value={open ? 'fermer' : 'renouveler'} />
								<Link className="btn" href={`/offres/${o.id}/modifier`}>Modifier</Link><button className="btn">{open ? 'Fermer' : state === 'filled' ? 'Rouvrir' : 'Remettre en ligne'}</button>
							</form>
						</article>
					);
				})}
				{!offers.length && <><h2>Vous n'avez rien publié</h2><p className="soft">Proposez un service ou cherchez quelqu'un en moins d'une minute.</p><Link className="btn primary" href="/publier">Publier une offre</Link></>}
			</main></>
	);
}
