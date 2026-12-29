import type { Metadata } from 'next';
import { withdrawApplication } from '@/actions/exchanges';
import { ApplicationChip } from '@/components/ApplicationChip';
import { Confirm } from '@/components/Confirm';
import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
import { formatPlace, formatPrice, timeAgo } from '@/lib/format';
import { applicationsOf } from '@/lib/server/applications';
import { getDb } from '@/lib/server/db';
import { requireUser } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Mes candidatures' };
export default async function MyApplications() {
	const me = await requireUser('/profil/candidatures');
	const list = await applicationsOf(await getDb(), me.id);
	return (
		<><Header title="Mes candidatures" back="/profil" narrow />
			<main className="page tight wrap narrow">
				{list.map(({ id, status, createdAt, conversationId, offer: o }) => (
					<article className="card stack" key={id}>
						<div className="between"><ApplicationChip status={status} /><span className="price">{formatPrice(o.price)}</span></div>
						<div><h3>{o.status === 'removed' ? o.title : <Link className="open" href={`/offres/${o.id}`}>{o.title}</Link>}</h3><p className="small soft">{formatPlace(o.city, o.district)} · {timeAgo(createdAt)}{o.status === 'removed' ? ' · offre retirée' : o.status === 'closed' ? ' · offre fermée' : ''}</p></div>
						<Link className="btn" href={`/messages/${conversationId}`}>Discuter</Link>
						{(status === 'sent' || status === 'chosen') && <Confirm danger action={withdrawApplication} fields={{ id }} label="Retirer ma candidature" text="La personne qui a publié l'offre sera prévenue." yes="Confirmer le retrait" />}
					</article>
				))}
				{!list.length && <><h2>Vous n'avez pas encore postulé</h2><p className="soft">Trouvez une mission ou un emploi près de chez vous.</p><Link className="btn primary" href="/recherche">Voir les offres</Link></>}
			</main></>
	);
}
