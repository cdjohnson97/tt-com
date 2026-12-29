import { randomUUID } from 'node:crypto';
import type { Metadata } from 'next';
import { publishOffer } from '@/actions/offers';
import { Header } from '@/components/Header';
import { OfferForm } from '@/components/OfferForm';
import { requireUser } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Publier' };
export default async function Publish() {
	const { city, district } = await requireUser('/publier');
	return (
		<><Header title="Publier" narrow><span className="chip ok">Gratuit · 1 min</span></Header>
			<main className="page tight wrap narrow"><OfferForm action={publishOffer} hidden={{ submissionKey: randomUUID() }} submit="Publier l'offre" draftKey="brouillon-offre" values={{ type: 'service', category: 'menage', title: '', description: '', price: '', priceUnit: 'mission', duration: 'hours', city, district }} /></main></>
	);
}
