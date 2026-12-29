import type { Metadata } from 'next';
import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
import { timeAgo } from '@/lib/format';
import { REASONS, TARGETS } from '@/lib/reports';
import { getDb } from '@/lib/server/db';
import { openReports } from '@/lib/server/reports';
import { requireAdmin } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Signalements', robots: { index: false } };
export default async function Reports() {
	await requireAdmin();
	const list = await openReports(await getDb());
	return (
		<><Header title="Signalements" back="/admin" narrow />
			<main className="page tight wrap narrow">
				{list.length > 0 ? <ul className="menu">{list.map((r) => (
					<li key={r.id}><Link href={`/admin/signalements/${r.id}`}>
						<span><b>{r.title}</b><br /><span className="small soft">{TARGETS[r.type]} · {REASONS[r.reason]} · {timeAgo(r.createdAt)}</span></span>
						{r.times > 1 && <span className="chip sample">{r.times} fois</span>}
					</Link></li>
				))}</ul> : <p className="soft">Aucun signalement à traiter.</p>}
			</main></>
	);
}
