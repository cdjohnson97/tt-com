import type { Metadata } from 'next';
import { becomeAdmin } from '@/actions/businesses';
import { signOut } from '@/actions/auth';
import { Badge } from '@/components/Counts';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Link } from '@/components/Link';
import { MenuList } from '@/components/MenuList';
import { Person } from '@/components/Person';
import { Theme } from '@/components/Theme';
import { displayPhone } from '@/lib/phone';
import { businessOf } from '@/lib/server/businesses';
import { toReview } from '@/lib/server/admin';
import { getDb } from '@/lib/server/db';
import { openReportCount } from '@/lib/server/reports';
import { getAdmin, getCandidate, requireUser, inApp } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Mon profil' };
export default async function Profile() {
	const me = await requireUser('/profil');
	const db = await getDb();
	const [shop, candidate, admin] = await Promise.all([businessOf(db, me.id), getCandidate(), getAdmin()]);
	const waiting = admin ? (await toReview(db)) + (await openReportCount(db)) : 0;
	return (
		<><Header title="Mon profil" narrow />
			<main className="page tight wrap narrow">
				<Person person={me} phone={displayPhone(me.phone ?? '')} />
				<MenuList items={[
					{ href: '/profil/offres', icon: 'work', label: 'Mes offres et mes demandes' },
					{ href: '/profil/candidatures', icon: 'group', label: 'Mes candidatures' },
					{ href: '/profil/codes', icon: 'bolt', label: 'Mes codes' },
					{ href: '/mon-commerce', icon: 'storefront', label: shop ? 'Mon commerce' : 'Ajouter mon commerce' },
					{ href: '/notifications', icon: 'notifications', label: 'Notifications', extra: <Badge of="avis" /> },
					{ href: '/profil/modifier', icon: 'settings', label: 'Modifier mon profil' },
					{ href: '/profil/securite', icon: 'shield', label: 'Code secret et appareils' },
					{ href: `/personnes/${me.id}`, icon: 'person', label: 'Voir mon profil public' },
					...((await inApp()) ? [] : [{ href: '/application', icon: 'mobile', label: 'Application Android' }]),
					...(candidate ? [{ href: '/admin', icon: 'verified', label: 'Administration', extra: waiting > 0 && <span className="badge">{waiting}<span className="sr"> à traiter</span></span> }] : [])
				]} />
				{process.env.NODE_ENV === 'development' && !admin && <form action={becomeAdmin}><button className="btn full">Essayer l'administration (sur cet ordinateur seulement)</button></form>}
				<p className="row wrapped small"><Link className="link" href="/regles">Règles</Link><Link className="link" href="/confidentialite">Vos données</Link></p>
				<Theme text="Thème sombre" />
				<form action={signOut}><button className="btn full"><Icon name="logout" />Se déconnecter</button></form>
			</main></>
	);
}
