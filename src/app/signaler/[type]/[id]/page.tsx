import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
import { ReportForm } from '@/components/ReportForm';
import { TARGETS, type TargetType } from '@/lib/reports';
import { getDb } from '@/lib/server/db';
import { reportable } from '@/lib/server/reports';
import { isId, requireUser } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Signaler', robots: { index: false } };
const PAGE: Record<TargetType, string> = { offre: 'offres', commerce: 'commerces', promo: 'promos', discussion: 'messages', personne: 'personnes' };
export default async function ReportPage({ params, searchParams }: { params: Promise<{ type: string; id: string }>; searchParams: Promise<{ envoye?: string }> }) {
	const { type, id } = await params;
	if (!Object.hasOwn(TARGETS, type) || !isId(id)) notFound();
	const kind = type as TargetType, back = `/${PAGE[kind]}/${id}`;
	const me = await requireUser(`/signaler/${type}/${id}`);
	const target = await reportable(await getDb(), me.id, kind, id);
	const sent = (await searchParams).envoye;
	if (!sent && (!target || target.ownerId === me.id)) notFound();
	return (
		<><Header title="Signaler" back={target ? back : '/'} narrow />
			<main className="page tight wrap narrow">
				{sent ? <><p className="notice good" role="status">Merci, votre signalement est envoyé. Vous recevrez un avis quand il aura été examiné.</p>{kind === 'discussion' && <p className="soft">Vous pouvez aussi bloquer cette personne depuis la discussion.</p>}<Link className="btn primary" href="/">Retour à l'accueil</Link></>
					: <><h2>{target!.title}</h2><p className="soft">La personne ne saura pas qui l'a signalée.{kind === 'discussion' && " TT.com pourra lire cette discussion pour décider."}</p><ReportForm type={type} id={id} /></>}
			</main></>
	);
}
