import type { Metadata } from 'next';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Link } from '@/components/Link';
import { MenuList } from '@/components/MenuList';
import { congoDate, longDay } from '@/lib/format';
import { businessOf, currentPartnership, report } from '@/lib/server/businesses';
import { getDb } from '@/lib/server/db';
import { getMe } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Mon commerce' };
const PERKS = [
	['storefront', 'Une fiche gratuite', 'Adresse, horaires, photos et prix. Les gens du quartier vous trouvent en cherchant un service.'],
	['verified', 'Une place en tête comme partenaire', 'Votre commerce peut passer en premier quand quelqu’un cherche votre service dans votre ville.'],
	['bolt', 'Des prix « Réservés à TT.com »', 'Les partenaires proposent un prix attractif. Le client reçoit un QR code, que vous scannez sur place.'],
	['group', 'Un bilan clair', 'Voyez combien de personnes ont vu votre fiche et combien sont venues avec un code.']
];
const atNoon = (day: string) => new Date(`${day}T12:00:00Z`);
export default async function MyShop({ searchParams }: { searchParams: Promise<{ periode?: string }> }) {
	const me = await getMe();
	const db = await getDb();
	const b = me && (await businessOf(db, me.id));
	if (!b) return (
		<><Header title="Mon commerce" back="/commerces" narrow />
			<main className="page wrap narrow">
				<section className="stack"><h2>Faites connaître votre salon, votre hôtel ou votre boutique</h2><p className="soft">Créez votre fiche en quelques minutes. Elle est visible après validation par TT.com.</p><Link className="btn primary" href="/mon-commerce/fiche">Créer ma fiche gratuite</Link></section>
				<ul className="perks">{PERKS.map(([icon, title, text]) => <li className="card roomy row" key={title}><Icon name={icon} size={28} /><div><h3>{title}</h3><p className="soft">{text}</p></div></li>)}</ul>
			</main></>
	);
	if (b.status === 'removed') return <><Header title="Mon commerce" back="/profil" narrow /><main className="page tight wrap narrow"><h2>Votre fiche a été retirée</h2><p className="notice">{b.rejectionReason}</p></main></>;
	const partnership = await currentPartnership(db, b.id);
	const asked = (await searchParams).periode;
	const period = asked === '7' || (asked === 'partenariat' && partnership) ? asked : '30';
	const since = period === 'partenariat' ? partnership!.startsOn : congoDate(new Date(Date.now() - (Number(period) - 1) * 86_400_000));
	const r = await report(db, b.id, since);
	const tabs: [string, string][] = [['7', '7 jours'], ['30', '30 jours'], ...(partnership ? [['partenariat', 'Partenariat'] as [string, string]] : [])];
	return (
		<><Header title={b.name} back="/profil" narrow />
			<main className="page wrap narrow">
				{b.status === 'pending' && <p className="notice">Votre fiche attend la validation de TT.com. Vous recevrez un avis. En attendant, vous seul pouvez la voir.</p>}
				{b.status === 'rejected' && <div className="notice bad stack"><p>Votre fiche doit être corrigée : {b.rejectionReason}</p><Link className="btn" href="/mon-commerce/fiche">Corriger ma fiche</Link></div>}
				{partnership && <p className="notice good">Commerce partenaire jusqu'au {longDay(atNoon(partnership.endsOn))}.</p>}
				{b.status === 'approved' && <Link className="btn primary" href="/mon-commerce/code">Scanner le code d'un client</Link>}
				<MenuList items={[
					{ href: `/commerces/${b.id}`, icon: 'storefront', label: 'Voir ma fiche' },
					{ href: '/mon-commerce/fiche', icon: 'settings', label: 'Modifier ma fiche' },
					{ href: '/mon-commerce/photos', icon: 'add_a_photo', label: 'Mes photos' },
					{ href: '/mon-commerce/promos', icon: 'bolt', label: 'Mes prix réservés à TT.com' }
				]} />
				<section className="stack">
					<h2>Mon bilan</h2>
					<nav className="row wrapped" aria-label="Période">{tabs.map(([key, label]) => <Link key={key} className={`chip tap${key === period ? ' on' : ''}`} href={`/mon-commerce?periode=${key}`} aria-current={key === period ? 'true' : undefined}>{label}</Link>)}</nav>
					<dl className="figures">
						{[[r.views, 'ont vu ma fiche'], [r.contacts, 'm’ont écrit'], [r.asked, 'codes demandés'], [r.used, 'codes utilisés']].map(([n, label]) => <div className="card" key={label}><dt>{label}</dt><dd>{n}</dd></div>)}
					</dl>
					<p className="small soft">Une personne compte une fois par jour. Vos propres visites ne comptent pas.</p>
				</section>
			</main></>
	);
}
