import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Header } from '@/components/Header';
import { ShopForm } from '@/components/ShopForm';
import { toWeek } from '@/lib/hours';
import { businessOf, getBusiness } from '@/lib/server/businesses';
import { getDb } from '@/lib/server/db';
import { requireUser } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Ma fiche' };
export default async function EditShop() {
	const me = await requireUser('/mon-commerce/fiche');
	const db = await getDb();
	const b = await businessOf(db, me.id);
	if (b?.status === 'removed') redirect('/mon-commerce');
	const full = b && (await getBusiness(db, b.id, me));
	const week = full ? toWeek(full.hours) : Array(7).fill(null);
	return (
		<><Header title={b ? 'Modifier ma fiche' : 'Créer ma fiche'} back="/mon-commerce" narrow />
			<main className="page tight wrap narrow">
				{b?.status === 'rejected' && <p className="notice bad">À corriger : {b.rejectionReason}</p>}
				<ShopForm submit={!b ? 'Continuer' : b.status === 'rejected' ? 'Renvoyer ma fiche' : 'Enregistrer'} values={{ name: b?.name ?? '', category: b?.category ?? '', city: b?.city ?? me.city, district: b?.district ?? me.district, landmark: b?.landmark ?? '', description: b?.description ?? '', prices: full?.prices.map(({ service, price }) => ({ service, price })) ?? [], week }} />
			</main></>
	);
}
