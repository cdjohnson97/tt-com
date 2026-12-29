import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
import { PushToggle } from '@/components/PushToggle';
import { timeAgo } from '@/lib/format';
import { noticeText } from '@/lib/notices';
import { getDb } from '@/lib/server/db';
import { markNoticesRead, noticesOf } from '@/lib/server/notices';
import { hasPush, pushKeys } from '@/lib/server/push';
import { requireUser } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Notifications' };
export default async function Notifications() {
	const me = await requireUser('/notifications');
	const db = await getDb();
	const list = await noticesOf(db, me.id);
	await markNoticesRead(db, me.id);
	const keys = pushKeys();
	return (
		<><Header title="Notifications" back="/profil" narrow />
			<main className="page tight wrap narrow">
				{list.length > 0 ? (
					<ul className="menu">
						{list.map((n) => {
							const { text, href } = noticeText(n);
							return <li key={n.id}><Link href={href}><span className={n.readAt ? '' : 'strong'}>{text}</span><span className="small soft when">{timeAgo(n.createdAt)}</span></Link></li>;
						})}
					</ul>
				) : <><h2>Rien de nouveau</h2><p className="soft">Vous verrez ici les réponses à vos offres et à vos candidatures.</p></>}
				{keys && <PushToggle publicKey={keys.publicKey} active={await hasPush(db, (await cookies()).get('session')?.value ?? '')} />}
			</main></>
	);
}
