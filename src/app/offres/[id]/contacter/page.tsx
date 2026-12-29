import { randomUUID } from 'node:crypto';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { askAboutOffer } from '@/actions/exchanges';
import { FirstMessage } from '@/components/FirstMessage';
import { Header } from '@/components/Header';
import { OfferLine } from '@/components/OfferLine';
import { conversationAbout } from '@/lib/server/chat';
import { getDb } from '@/lib/server/db';
import { getOffer, offerState } from '@/lib/server/offers';
import { isId, requireUser } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Écrire' };
export default async function ContactPage({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	if (!isId(id)) notFound();
	const me = await requireUser(`/offres/${id}/contacter`);
	const db = await getDb();
	const found = await getOffer(db, id);
	if (!found) notFound();
	const open = await conversationAbout(db, me.id, { offerId: id });
	if (open) redirect(`/messages/${open}`);
	if (found.offer.authorId === me.id || offerState(found.offer) !== 'open') redirect(`/offres/${id}`);
	return (
		<><Header title={`Écrire à ${found.author.name}`} back={`/offres/${id}`} narrow />
			<main className="page tight wrap narrow">
				<OfferLine offer={found.offer} />
				<FirstMessage action={askAboutOffer} offer={id} messageKey={randomUUID()} placeholder="Bonjour, êtes-vous disponible cette semaine ?" submit="Envoyer" />
			</main></>
	);
}
