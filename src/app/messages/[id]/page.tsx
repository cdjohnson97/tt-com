import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { blockPerson } from '@/actions/exchanges';
import { ApplicationChip } from '@/components/ApplicationChip';
import { Chat } from '@/components/Chat';
import { Confirm } from '@/components/Confirm';
import { ConversationList } from '@/components/ConversationList';
import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
import { OfferLine } from '@/components/OfferLine';
import { formatPlace } from '@/lib/format';
import { blockState, conversationsOf, getConversation, lastMessages, markRead } from '@/lib/server/chat';
import { getDb } from '@/lib/server/db';
import { isId, requireUser } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Discussion' };
const PAGE = 60;
export default async function Conversation({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tout?: string }> }) {
	const { id } = await params;
	if (!isId(id)) notFound();
	const me = await requireUser(`/messages/${id}`);
	const db = await getDb();
	const found = await getConversation(db, me.id, id);
	if (!found) notFound();
	const { conversation, offer, business, other, application } = found;
	const limit = (await searchParams).tout ? 2000 : PAGE;
	await markRead(db, me.id, id);
	const [items, messages, block] = await Promise.all([conversationsOf(db, me.id), lastMessages(db, id, limit), blockState(db, me.id, other.id)]);
	const closed = other.deletedAt ? 'Cette personne a supprimé son compte.' : other.suspendedAt ? 'Le compte de cette personne est suspendu.' : block === 'mine' ? 'Vous avez bloqué cette personne.' : block === 'theirs' ? 'Vous ne pouvez plus écrire dans cette discussion.' : undefined;
	return (
		<div className="talk-layout">
			<aside className="wide-only"><ConversationList items={items} current={id} /></aside>
			<div className="talk-main">
				<Header title={other.name} back="/messages" />
				<main className="talk-page">
					{business ? (business.status === 'approved' ? <Link className="card between line" href={`/commerces/${business.id}`}><span className="who">{business.name}<span className="small soft">{formatPlace(business.city, business.district)}</span></span><span className="link">Voir la fiche</span></Link> : <p className="notice">Ce commerce n'est plus visible.</p>)
						: offer && offer.status !== 'removed' ? <OfferLine offer={offer} /> : <p className="notice">Cette offre a été retirée.</p>}
					{application && <p className="between small"><span className="soft">{conversation.ownerId === me.id ? `Candidature de ${other.name}` : 'Votre candidature'}</span>{conversation.ownerId === me.id && offer?.status !== 'removed' ? <Link className="link" href={`/offres/${conversation.offerId}/candidats`}>Voir les candidats</Link> : <ApplicationChip status={application} />}</p>}
					<p className="notice small">Gardez vos échanges ici. Ne payez jamais d'avance une personne que vous ne connaissez pas.</p>
					{!other.deletedAt && (block === 'mine'
						? <Confirm danger action={blockPerson} fields={{ id, faire: 'debloquer' }} label="Débloquer cette personne" text="Vous pourrez de nouveau vous écrire." yes="Débloquer" />
						: <Confirm danger action={blockPerson} fields={{ id, faire: 'bloquer' }} label="Bloquer cette personne" text="Vous ne pourrez plus vous écrire. Elle ne sera pas prévenue." yes="Bloquer" />)}
					<Link className="link quiet" href={`/signaler/discussion/${id}`}>Signaler cette discussion</Link>
					{messages.length === limit && limit === PAGE && <Link className="link" href={`/messages/${id}?tout=1`}>Voir les messages plus anciens</Link>}
					<Chat key={`${id}${limit}`} id={id} closed={closed} initial={messages.map((m) => ({ key: m.clientKey, mine: m.authorId === me.id, body: m.body, at: m.createdAt.getTime() }))} />
				</main>
			</div>
		</div>
	);
}
