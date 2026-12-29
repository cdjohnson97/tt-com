import { randomUUID } from 'node:crypto';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { applyToOffer } from '@/actions/exchanges';
import { FirstMessage } from '@/components/FirstMessage';
import { Header } from '@/components/Header';
import { OfferLine } from '@/components/OfferLine';
import { myApplication } from '@/lib/server/applications';
import { getDb } from '@/lib/server/db';
import { getOffer, offerState } from '@/lib/server/offers';
import { isId, requireUser } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Postuler' };
export default async function ApplyPage({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	if (!isId(id)) notFound();
	const me = await requireUser(`/offres/${id}/postuler`);
	const db = await getDb();
	const found = await getOffer(db, id);
	if (!found) notFound();
	const before = await myApplication(db, me.id, id);
	if (before && before.status !== 'withdrawn') redirect(`/messages/${before.conversationId}`);
	if (found.offer.authorId === me.id || found.offer.type !== 'request' || offerState(found.offer) !== 'open') redirect(`/offres/${id}`);
	return (
		<><Header title="Postuler" back={`/offres/${id}`} narrow />
			<main className="page tight wrap narrow">
				<OfferLine offer={found.offer} />
				<p className="soft">Présentez-vous en quelques mots. {found.author.name} verra votre profil, mais pas votre numéro.</p>
				<FirstMessage action={applyToOffer} offer={id} messageKey={randomUUID()} placeholder="Bonjour, je suis disponible samedi matin. J'ai déjà fait ce travail..." submit="Envoyer ma candidature" />
			</main></>
	);
}
