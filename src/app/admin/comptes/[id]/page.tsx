import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { moderate } from '@/actions/admin';
import { ActionForm } from '@/components/ActionForm';
import { Field } from '@/components/Field';
import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
import { MenuList } from '@/components/MenuList';
import { Person } from '@/components/Person';
import { longDay, timeAgo } from '@/lib/format';
import { displayPhone } from '@/lib/phone';
import { account, actionsOn } from '@/lib/server/admin';
import { businessOf } from '@/lib/server/businesses';
import { getDb } from '@/lib/server/db';
import { offersOf } from '@/lib/server/offers';
import { strikes } from '@/lib/server/reports';
import { isId, requireAdmin } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Compte', robots: { index: false } };
export default async function Account({ params }: { params: Promise<{ id: string }> }) {
	await requireAdmin();
	const { id } = await params;
	const db = await getDb();
	const u = isId(id) && (await account(db, id));
	if (!u) notFound();
	const [offers, shop, n, actions] = await Promise.all([offersOf(db, id), businessOf(db, id), strikes(db, id), actionsOn(db, id)]);
	const hidden = (faire: string) => <><input type="hidden" name="id" value={id} /><input type="hidden" name="faire" value={faire} /></>;
	return (
		<><Header title="Compte" back="/admin/comptes" narrow />
			<main className="page tight wrap narrow">
				<Person person={u} />
				<ul className="lines"><li><span>Numéro</span><b>{displayPhone(u.phone ?? '')}</b></li><li><span>Inscription</span><span>{longDay(u.createdAt)} {u.createdAt.getFullYear()}</span></li><li><span>Dernière activité</span><span>{timeAgo(u.lastActiveAt)}</span></li><li><span>Signalements justifiés</span><b>{n}</b></li></ul>
				{shop && <MenuList items={[{ href: `/admin/commerces/${shop.id}`, icon: 'storefront', label: shop.name }]} />}
				{offers.length > 0 && <section className="stack"><h2>Ses offres ({offers.length})</h2><ul className="lines">{offers.slice(0, 20).map((o) => <li key={o.id}><span>{o.title}</span>{u.suspendedAt ? <span className="soft">Cachée</span> : <Link className="link" href={`/offres/${o.id}`}>Voir</Link>}</li>)}</ul></section>}
				{u.role === 'admin' ? <p className="notice">Ce compte administre TT.com.</p>
					: u.suspendedAt ? <><p className="notice bad">Suspendu {timeAgo(u.suspendedAt).toLowerCase()} : {u.suspendedReason}</p><ActionForm action={moderate} submit="Rétablir ce compte">{hidden('retablir')}</ActionForm></>
					: <details className="card"><summary className="link">Suspendre ce compte</summary><ActionForm action={moderate} submit="Suspendre" tone="danger">{hidden('suspendre-compte')}<p className="soft">La personne est déconnectée. Ses annonces et sa fiche sont cachées jusqu'au rétablissement.</p><Field label="Raison, visible par la personne"><input name="raison" maxLength={300} /></Field></ActionForm></details>}
				{actions.length > 0 && <section className="stack"><h2>Journal</h2><ul className="lines">{actions.map((a, i) => <li key={i}><span>{a.action}{typeof a.details.raison === 'string' && ` : ${a.details.raison}`}</span><span className="small soft">{a.by} · {timeAgo(a.at)}</span></li>)}</ul></section>}
			</main></>
	);
}
