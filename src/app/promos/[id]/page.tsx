import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getCode } from '@/actions/businesses';
import { ActionForm } from '@/components/ActionForm';
import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
import { formatPlace, formatPrice, longDay } from '@/lib/format';
import { getDb } from '@/lib/server/db';
import { getPromo, myCode } from '@/lib/server/promos';
import { getMe, isId } from '@/lib/server/session';
type Props = { params: Promise<{ id: string }> };
const find = cache(async (id: string) => (isId(id) ? getPromo(await getDb(), id) : null));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const p = await find((await params).id);
	if (!p) return {};
	const title = `${p.service} à ${formatPrice(p.ttPrice)}`, description = `Prix réservé à TT.com chez ${p.business.name}, ${formatPlace(p.business.city, p.business.district)}`;
	return { title, description, openGraph: { title, description, siteName: 'TT.com', locale: 'fr_CG' } };
}
export default async function PromoPage({ params }: Props) {
	const p = await find((await params).id);
	if (!p) notFound();
	const me = await getMe();
	const mine = me ? await myCode(await getDb(), me.id, p.id) : null;
	const ready = mine && !mine.usedAt && !mine.cancelledAt && mine.expiresAt > new Date();
	return (
		<><Header title="Prix réservé" back={`/commerces/${p.business.id}`} narrow />
			<main className="page tight wrap narrow">
				<section className="card roomy stack promo-main">
					<span className="chip reserved start">Réservé à TT.com</span>
					<h2 className="big-title">{p.service}</h2>
					<p className="deal big"><span className="price">{formatPrice(p.ttPrice)}</span> <s className="soft">{formatPrice(p.normalPrice)}</s></p>
					<p>Vous économisez {formatPrice(p.normalPrice - p.ttPrice)}.</p>
					{p.conditions && <p className="soft">{p.conditions}</p>}
					<p className="small soft">Jusqu'au {longDay(p.endsAt)}</p>
				</section>
				<Link className="card between line" href={`/commerces/${p.business.id}`}><span className="who">{p.business.name}<span className="small soft">{formatPlace(p.business.city, p.business.district)}</span></span><span className="link">Voir la fiche</span></Link>
				{me?.id === p.ownerId ? <Link className="btn" href="/mon-commerce/promos">Gérer mes prix réservés</Link>
					: ready ? <Link className="btn primary" href="/profil/codes">Voir mon code</Link>
					: mine?.usedAt ? <p className="notice">Vous avez déjà utilisé ce prix.</p>
					: !p.open ? <p className="notice">Ce prix n'est plus disponible.</p>
					: me ? <ActionForm action={getCode} submit="Obtenir ce prix"><input type="hidden" name="id" value={p.id} /></ActionForm>
					: <Link className="btn primary" href={`/connexion?suite=${encodeURIComponent(`/promos/${p.id}`)}`}>Obtenir ce prix</Link>}
				<p className="soft">Vous recevez un QR code valable 7 jours, pour une seule fois. Faites-le scanner sur place avant de payer.</p>
				{me?.id !== p.ownerId && !p.business.example && <Link className="link quiet" href={`/signaler/promo/${p.id}`}>Signaler ce prix</Link>}
			</main></>
	);
}
