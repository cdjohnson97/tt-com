import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { CodeDesk } from '@/components/CodeDesk';
import { Header } from '@/components/Header';
import { businessOf } from '@/lib/server/businesses';
import { getDb } from '@/lib/server/db';
import { requireUser } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Valider un code' };
export default async function CodePage() {
	const me = await requireUser('/mon-commerce/code');
	if (!(await businessOf(await getDb(), me.id))) redirect('/mon-commerce');
	return <><Header title="Valider un code" back="/mon-commerce" narrow /><main className="page tight wrap narrow"><p className="soft">Scannez le QR code que le client vous montre. Il est utilisé dès le scan et ne peut plus resservir.</p><CodeDesk /></main></>;
}
