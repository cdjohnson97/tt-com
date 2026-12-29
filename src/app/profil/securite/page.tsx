import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { signOutOthers } from '@/actions/auth';
import { ChangePinForm } from '@/components/AccountForms';
import { Header } from '@/components/Header';
import { timeAgo } from '@/lib/format';
import { devicesOf } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { requireUser } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Code secret et appareils' };
export default async function Security({ searchParams }: { searchParams: Promise<{ change?: string }> }) {
	const me = await requireUser('/profil/securite');
	const devices = await devicesOf(await getDb(), me.id, (await cookies()).get('session')?.value ?? '');
	return (
		<><Header title="Code secret et appareils" back="/profil" narrow />
			<main className="page wrap narrow">
				{(await searchParams).change && <p className="notice good" role="status">Votre code secret est changé. Vos autres appareils sont déconnectés.</p>}
				<section className="stack">
					<h2>Appareils connectés</h2>
					<ul className="menu">
						{devices.map((d, i) => (
							<li className="device" key={i}><span>{d.device ?? 'Appareil inconnu'}</span>{d.current ? <span className="chip ok">Cet appareil</span> : <span className="small soft">{timeAgo(d.lastUsedAt)}</span>}</li>
						))}
					</ul>
					{devices.length > 1 && <form action={signOutOthers}><button className="btn full">Déconnecter les autres appareils</button></form>}
				</section>
				<section className="stack"><h2>Changer mon code secret</h2><ChangePinForm /></section>
			</main></>
	);
}
