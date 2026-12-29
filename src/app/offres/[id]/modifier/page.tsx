import type { Metadata } from 'next';
import { forbidden, notFound } from 'next/navigation';
import { editOffer } from '@/actions/offers';
import { Header } from '@/components/Header';
import { OfferForm } from '@/components/OfferForm';
import { getDb } from '@/lib/server/db';
import { getOffer } from '@/lib/server/offers';
import { isId, requireUser } from '@/lib/server/session';
export const metadata: Metadata = { title: "Modifier l'offre" };
export default async function EditOffer({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	if (!isId(id)) notFound();
	const me = await requireUser(`/offres/${id}/modifier`);
	const found = await getOffer(await getDb(), id);
	if (!found) notFound();
	const o = found.offer;
	if (o.authorId !== me.id) forbidden();
	return (
		<><Header title="Modifier l'offre" back={`/offres/${id}`} narrow />
			<main className="page tight wrap narrow"><OfferForm action={editOffer} hidden={{ id }} submit="Enregistrer" values={{ type: o.type, category: o.category, title: o.title, description: o.description, price: String(o.price), priceUnit: o.priceUnit, duration: o.duration, city: o.city, district: o.district }} /></main></>
	);
}
