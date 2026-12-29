import type { Metadata } from 'next';
import { Header } from '@/components/Header';
import { MenuList } from '@/components/MenuList';
import { codesSent, toReview } from '@/lib/server/admin';
import { codesLimit } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { openReportCount } from '@/lib/server/reports';
import { requireAdmin } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Administration', robots: { index: false } };
const waiting = (n: number) => n > 0 && <span className="badge">{n}<span className="sr"> à traiter</span></span>;
export default async function Admin() {
	await requireAdmin();
	const db = await getDb();
	const [shops, reports, codes] = await Promise.all([toReview(db), openReportCount(db), codesSent(db)]);
	return (
		<><Header title="Administration" back="/profil" narrow />
			<main className="page tight wrap narrow">
				<MenuList items={[
					{ href: '/admin/signalements', icon: 'shield', label: 'Signalements', extra: waiting(reports) },
					{ href: '/admin/commerces', icon: 'storefront', label: 'Commerces et partenaires', extra: waiting(shops) },
					{ href: '/admin/comptes', icon: 'group', label: 'Comptes' },
					{ href: '/admin/listes', icon: 'location_on', label: 'Villes, quartiers et catégories' },
					{ href: '/admin/journal', icon: 'menu_book', label: 'Journal' }
				]} />
				<div className="card between"><span>Codes de connexion envoyés en 24 heures</span><b>{codes} sur {codesLimit()}</b></div>
			</main></>
	);
}
