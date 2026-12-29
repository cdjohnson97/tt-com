import { randomUUID } from 'node:crypto';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { contactShop } from '@/actions/businesses';
import { FirstMessage } from '@/components/FirstMessage';
import { Header } from '@/components/Header';
import { getBusiness } from '@/lib/server/businesses';
import { conversationAbout } from '@/lib/server/chat';
import { getDb } from '@/lib/server/db';
import { isId, requireUser } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Écrire' };
export default async function ContactShop({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	if (!isId(id)) notFound();
	const me = await requireUser(`/commerces/${id}/contacter`);
	const db = await getDb();
	const found = await getBusiness(db, id);
	if (!found) notFound();
	const talk = await conversationAbout(db, me.id, { businessId: id });
	if (talk) redirect(`/messages/${talk}`);
	if (found.business.ownerId === me.id) redirect(`/commerces/${id}`);
	return (
		<><Header title={`Écrire à ${found.business.name}`} back={`/commerces/${id}`} narrow />
			<main className="page tight wrap narrow">
				<p className="soft">Votre message part dans TT.com. Votre numéro n'est pas montré.</p>
				<FirstMessage action={contactShop} offer={id} messageKey={randomUUID()} placeholder="Bonjour, avez-vous de la place samedi ?" submit="Envoyer" />
			</main></>
	);
}
