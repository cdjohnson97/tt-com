import type { Metadata } from 'next';
import { forbidden, notFound } from 'next/navigation';
import { chooseApplicant } from '@/actions/exchanges';
import { changeOffer } from '@/actions/offers';
import { ApplicationChip } from '@/components/ApplicationChip';
import { Confirm } from '@/components/Confirm';
import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
import { OfferLine } from '@/components/OfferLine';
import { Avatar } from '@/components/Person';
import { formatPlace, timeAgo } from '@/lib/format';
import { applicantsOf } from '@/lib/server/applications';
import { getDb } from '@/lib/server/db';
import { getOffer } from '@/lib/server/offers';
import { isId, requireUser } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Candidats' };
const ORDER = { chosen: 0, sent: 1, rejected: 2, withdrawn: 3 };
export default async function Applicants({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	if (!isId(id)) notFound();
	const me = await requireUser(`/offres/${id}/candidats`);
	const db = await getDb();
	const found = await getOffer(db, id);
	if (!found) notFound();
	if (found.offer.authorId !== me.id) forbidden();
	const list = (await applicantsOf(db, id)).sort((a, b) => ORDER[a.status] - ORDER[b.status]);
	const { status } = found.offer;
	return (
		<><Header title="Candidats" back={`/offres/${id}`} narrow />
			<main className="page tight wrap narrow">
				<OfferLine offer={found.offer} />
				{status !== 'open' && (
					<div className="notice stack">
						<p>{status === 'filled' ? 'Votre offre est pourvue. Si la personne choisie se désiste, vous pouvez la rouvrir et choisir quelqu’un d’autre.' : 'Votre offre est fermée. Rouvrez-la pour choisir quelqu’un.'}</p>
						<form action={changeOffer}><input type="hidden" name="id" value={id} /><input type="hidden" name="faire" value="renouveler" /><button className="btn">Rouvrir l'offre</button></form>
					</div>
				)}
				{list.map((a) => (
					<article className="card roomy stack" key={a.id}>
						<div className="between">
							{a.person.deletedAt ? <span className="who">{a.person.name}</span> : <Link className="row" href={`/personnes/${a.person.id}`}><Avatar name={a.person.name} photo={a.person.photo} /><span className="who">{a.person.name}<span className="small soft">{formatPlace(a.person.city, a.person.district)}</span></span></Link>}
							{a.status === 'sent' ? <span className="small soft">{timeAgo(a.createdAt)}</span> : <ApplicationChip status={a.status} />}
						</div>
						<p className="desc">{a.message}</p>
						<div className="two">
							<Link className="btn" href={`/messages/${a.conversationId}`}>Discuter</Link>
							{status === 'open' && a.status === 'sent' && <Confirm action={chooseApplicant} fields={{ id: a.id }} label="Choisir" text={`Nous préviendrons ${a.person.name} et les autres candidats. Votre offre sera marquée comme pourvue.`} yes="Confirmer mon choix" />}
						</div>
					</article>
				))}
				{!list.length && <><h2>Pas encore de candidat</h2><p className="soft">Nous vous préviendrons dès que quelqu'un postule.</p></>}
			</main></>
	);
}
