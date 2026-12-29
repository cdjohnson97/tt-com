import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Link } from '@/components/Link';
import { PromoCard } from '@/components/PromoCard';
import { Seen } from '@/components/Seen';
import { PartnerChip } from '@/components/ShopCard';
import { businessCategory } from '@/lib/server/lists';
import { formatPlace, formatPrice } from '@/lib/format';
import { dayText, isOpen, toWeek, WEEKDAYS } from '@/lib/hours';
import { getBusiness } from '@/lib/server/businesses';
import { conversationAbout } from '@/lib/server/chat';
import { getDb } from '@/lib/server/db';
import { openPromos } from '@/lib/server/promos';
import { getAdmin, getMe, isId } from '@/lib/server/session';

type Props = { params: Promise<{ id: string }> };
const find = cache(async (id: string) => {
	if (!isId(id)) return null;
	const me = await getMe();
	return getBusiness(await getDb(), id, me && { id: me.id, role: (await getAdmin()) ? 'admin' : 'user' });
});
export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const found = await find((await params).id);
	if (!found) return {};
	const { name, city, district, category } = found.business;
	const description = `${businessCategory(category)?.label} · ${formatPlace(city, district)}`;
	return { title: name, description, openGraph: { title: name, description, siteName: 'TT.com', locale: 'fr_CG' } };
}
export default async function BusinessPage({ params }: Props) {
	const found = await find((await params).id);
	if (!found) notFound();
	const { business: b, photos, prices, hours, partner } = found;
	const me = await getMe();
	const db = await getDb();
	const mine = me?.id === b.ownerId, visible = b.status === 'approved';
	const [promos, talk] = await Promise.all([visible ? openPromos(db, { businessId: b.id }) : [], me && !mine ? conversationAbout(db, me.id, { businessId: b.id }) : null]);
	return (
		<>
			<Header title="Commerce" back="/commerces" />
			<main className="page tight wrap">
				{!visible && <p className="notice">Cette fiche n'est pas visible par les autres pour le moment.</p>}
				{visible && !mine && <Seen id={b.id} />}
				<div className="detail">
					<div className="detail-main stack">
						<section className="card roomy stack">
							<div className="row wrapped"><span className="chip">{businessCategory(b.category)?.label}</span>{partner && <PartnerChip />}{b.example && <span className="chip sample">Exemple</span>}</div>
							<h2 className="title">{b.name}</h2>
							<p className="row small soft"><Icon name="location_on" size={18} />{formatPlace(b.city, b.district)}{b.landmark && ` · ${b.landmark}`}</p>
						</section>
						{photos.length > 0 && <div className="photos">{photos.map((x, i) => <img key={x.id} src={`/photos/${x.photo}`} alt={`${b.name}, photo ${i + 1}`} loading={i ? 'lazy' : undefined} />)}</div>}
						{promos.length > 0 && <section className="stack"><h3>Prix réservés à TT.com</h3><div className="promos">{promos.map((x) => <PromoCard key={x.id} promo={x} here />)}</div></section>}
						<section className="card roomy stack"><h3>Présentation</h3><p className="desc">{b.description}</p></section>
						{prices.length > 0 && <section className="card roomy stack"><h3>Prix</h3><ul className="lines">{prices.map((x) => <li key={x.id}><span>{x.service}</span><b>{formatPrice(x.price)}</b></li>)}</ul></section>}
					</div>
					<aside className="stack">
						{hours.length > 0 && (
							<section className="card roomy stack">
								<div className="between"><h3>Horaires</h3><span className={`chip ${isOpen(hours) ? 'ok' : 'off'}`}>{isOpen(hours) ? 'Ouvert' : 'Fermé'}</span></div>
								<ul className="lines">{toWeek(hours).map((d, i) => <li key={WEEKDAYS[i]}><span>{WEEKDAYS[i]}</span><span className="soft">{dayText(d)}</span></li>)}</ul>
							</section>
						)}
						{visible && !mine && !b.example && <Link className="link quiet" href={`/signaler/commerce/${b.id}`}>Signaler ce commerce</Link>}
						<div className="actionbar">
							{mine ? <Link className="btn primary" href="/mon-commerce">Gérer mon commerce</Link>
								: talk ? <Link className="btn primary" href={`/messages/${talk}`}>Voir la discussion</Link>
								: visible ? <Link className="btn primary" href={`/commerces/${b.id}/contacter`}>Écrire au commerce</Link>
								: <Link className="btn" href="/commerces">Voir les commerces</Link>}
						</div>
					</aside>
				</div>
			</main>
		</>
	);
}
