import type { Metadata } from 'next';
import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
import { PartnerChip } from '@/components/ShopCard';
import { formatPlace, timeAgo } from '@/lib/format';
import { adminList } from '@/lib/server/admin';
import { getDb } from '@/lib/server/db';
import { businessCategory } from '@/lib/server/lists';
import { requireAdmin } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Commerces à vérifier', robots: { index: false } };
const LABELS = { pending: 'À valider', approved: 'Validée', rejected: 'Refusée', removed: 'Retirée' };
export default async function Admin() {
	await requireAdmin();
	const list = await adminList(await getDb());
	const groups = [['À vérifier', list.filter((b) => b.status === 'pending' || b.edited)], ['Autres fiches', list.filter((b) => b.status !== 'pending' && !b.edited)]] as const;
	return (
		<><Header title="Commerces" back="/admin" narrow />
			<main className="page wrap narrow">
				{groups.map(([title, items]) => (
					<section className="stack" key={title}>
						<h2>{title} ({items.length})</h2>
						{items.length > 0 ? <ul className="menu">{items.map((b) => (
							<li key={b.id}><Link href={`/admin/commerces/${b.id}`}>
								<span><b>{b.name}</b><br /><span className="small soft">{businessCategory(b.category)?.label} · {formatPlace(b.city, b.district)} · {b.owner} · {timeAgo(b.createdAt)}</span></span>
								{b.partner && <PartnerChip />}<b className={`chip ${b.status === 'approved' && !b.edited ? 'ok' : b.status === 'pending' || b.edited ? 'sample' : 'off'}`}>{b.edited ? 'Modifiée' : LABELS[b.status]}</b>
							</Link></li>
						))}</ul> : <p className="soft">Rien ici.</p>}
					</section>
				))}
			</main></>
	);
}
