import type { Metadata } from 'next';
import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
import { Avatar } from '@/components/Person';
import { SearchBar } from '@/components/SearchBar';
import { formatPlace } from '@/lib/format';
import { displayPhone } from '@/lib/phone';
import { findAccounts } from '@/lib/server/admin';
import { getDb } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Comptes', robots: { index: false } };
export default async function Accounts({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
	await requireAdmin();
	const text = String((await searchParams).q ?? '').trim().slice(0, 60);
	const list = await findAccounts(await getDb(), text);
	return (
		<><Header title="Comptes" back="/admin" narrow />
			<main className="page tight wrap narrow">
				<SearchBar value={text} action="/admin/comptes" label="Rechercher un compte" placeholder="Numéro ou nom" />
				{!text && <h2>Comptes suspendus</h2>}
				{list.length > 0 ? <ul className="menu">{list.map((u) => (
					<li key={u.id}><Link href={`/admin/comptes/${u.id}`}><Avatar name={u.name} photo={u.photo} size={40} /><span><b>{u.name}</b><br /><span className="small soft">{displayPhone(u.phone ?? '')} · {formatPlace(u.city, u.district)}</span></span>{u.suspendedAt && <span className="chip off">Suspendu</span>}</Link></li>
				))}</ul> : <p className="soft">{text ? 'Aucun compte trouvé.' : 'Aucun compte suspendu.'}</p>}
			</main></>
	);
}
