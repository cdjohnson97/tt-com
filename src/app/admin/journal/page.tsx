import type { Metadata } from 'next';
import { Header } from '@/components/Header';
import { timeAgo } from '@/lib/format';
import { journal } from '@/lib/server/admin';
import { getDb } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Journal', robots: { index: false } };
export default async function Journal() {
	await requireAdmin();
	const list = await journal(await getDb());
	return (
		<><Header title="Journal" back="/admin" narrow />
			<main className="page tight wrap narrow">
				<p className="soft">Les 200 dernières actions de l'administration. Rien ne peut y être modifié.</p>
				{list.length > 0 ? <ul className="lines">{list.map((a) => <li key={a.id}><span><b className="wrap-text">{a.action}</b><br /><span className="small soft">{Object.entries(a.details).filter(([, v]) => v !== '').map(([k, v]) => `${k.replace('_', ' ')} : ${v === true ? 'oui' : v === false ? 'non' : v}`).join(' · ')}</span></span><span className="small soft">{a.by}<br />{timeAgo(a.at)}</span></li>)}</ul> : <p className="soft">Rien pour le moment.</p>}
			</main></>
	);
}
