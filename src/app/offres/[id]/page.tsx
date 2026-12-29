import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { ApplicationChip } from '@/components/ApplicationChip';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Link } from '@/components/Link';
import { Avatar, Trust } from '@/components/Person';
import { DURATIONS, PRICE_UNITS } from '@/lib/catalog';
import { formatPlace, formatPrice, timeAgo } from '@/lib/format';
import { applicantCounts, myApplication } from '@/lib/server/applications';
import { conversationAbout } from '@/lib/server/chat';
import { getDb } from '@/lib/server/db';
import { getOffer, offerState } from '@/lib/server/offers';
import { getMe, isId } from '@/lib/server/session';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ publiee?: string }> };
const find = cache(async (id: string) => (isId(id) ? getOffer(await getDb(), id) : null));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const found = await find((await params).id);
	if (!found) return {};
	const { title, price, city, district } = found.offer;
	const description = `${formatPrice(price)} · ${formatPlace(city, district)}`;
	return { title, description, openGraph: { title, description, siteName: 'TT.com', locale: 'fr_CG' } };
}

export default async function OfferPage({ params, searchParams }: Props) {
	const found = await find((await params).id);
	if (!found) notFound();
	const { offer: o, author } = found;
	const me = await getMe();
	const mine = me?.id === o.authorId;
	const open = offerState(o) === 'open';
	const db = await getDb();
	const [application, talk, applicants] = me
		? await Promise.all([mine ? null : myApplication(db, me.id, o.id), mine ? null : conversationAbout(db, me.id, { offerId: o.id }), mine ? applicantCounts(db, me.id).then((m) => m.get(o.id) ?? 0) : 0])
		: [null, null, 0];
	const canApply = open && o.type === 'request' && (!application || application.status === 'withdrawn');
	const kind = o.duration === 'cdi' ? 'Emploi' : o.type === 'service' ? 'Service proposé' : 'Mission';
	return (
		<>
			<Header title="Détail de l'offre" back="/recherche" />
			<main className="page tight wrap">
				{mine && (await searchParams).publiee && <p className="notice good" role="status">Votre offre est en ligne pour 30 jours.</p>}
				{!open && <p className="notice">Cette offre n'est plus disponible.</p>}
				<div className="detail">
					<div className="detail-main stack">
						<section className="card roomy stack">
							<div className="between"><span className="chip">{kind} · {DURATIONS[o.duration]}</span><span className="small soft">{timeAgo(o.createdAt)}</span></div>
							<h2 className="title">{o.title}</h2>
							<div className="between pay"><span className="soft">{o.type === 'service' ? 'À partir de' : 'Rémunération proposée'}</span><span className="amount">{formatPrice(o.price)}<small>{PRICE_UNITS[o.priceUnit]}</small></span></div>
							<p className="row small soft"><Icon name="location_on" size={18} />{formatPlace(o.city, o.district)}</p>
						</section>
						{o.photo && <img className="photo" src={`/photos/${o.photo}`} alt={`Ce que montre l'annonce : ${o.title}`} />}
						<section className="card roomy stack"><h3>Description</h3><p className="desc">{o.description}</p></section>
					</div>
					<aside className="stack">
						<section className="card roomy stack">
							<h3>Publié par</h3>
							<Link className="row" href={`/personnes/${author.id}`}><Avatar name={author.name} photo={author.photo} /><span className="who">{author.name}<Trust example={o.example} /></span></Link>
						</section>
						{!mine && !o.example && <Link className="link quiet" href={`/signaler/offre/${o.id}`}>Signaler cette offre</Link>}
						{application && <p className="between"><span className="soft">Votre candidature</span><ApplicationChip status={application.status} /></p>}
						<div className="actionbar">
							{mine ? <>
								{o.type === 'request' ? <Link className="btn primary" href={`/offres/${o.id}/candidats`}>Candidats ({applicants})</Link> : <Link className="btn primary" href="/profil/offres">Mes offres</Link>}
								<Link className="btn" href={`/offres/${o.id}/modifier`}>Modifier mon offre</Link>
							</> : <>
								{canApply && <Link className="btn primary" href={`/offres/${o.id}/postuler`}>Postuler</Link>}
								{talk ? <Link className={`btn ${canApply ? '' : 'primary'}`} href={`/messages/${talk}`}>Voir la discussion</Link>
									: open ? <Link className={`btn ${canApply ? '' : 'primary'}`} href={`/offres/${o.id}/contacter`}>{o.type === 'service' ? 'Contacter' : 'Poser une question'}</Link>
									: <Link className="btn" href="/recherche">Voir d'autres offres</Link>}
							</>}
						</div>
					</aside>
				</div>
			</main></>
	);
}
