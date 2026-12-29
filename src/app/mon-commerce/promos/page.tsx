import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { endPromo } from '@/actions/businesses';
import { Confirm } from '@/components/Confirm';
import { Header } from '@/components/Header';
import { PromoForm } from '@/components/PromoForm';
import { congoDate, formatPrice, longDay } from '@/lib/format';
import { businessOf, currentPartnership } from '@/lib/server/businesses';
import { getDb } from '@/lib/server/db';
import { promosOf } from '@/lib/server/promos';
import { requireUser } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Mes prix réservés' };
export default async function ShopPromos({ searchParams }: { searchParams: Promise<{ publiee?: string }> }) {
	const me = await requireUser('/mon-commerce/promos');
	const db = await getDb();
	const b = await businessOf(db, me.id);
	if (!b || b.status === 'removed') redirect('/mon-commerce');
	const [partnership, list] = await Promise.all([currentPartnership(db, b.id), promosOf(db, b.id)]);
	const now = new Date();
	return (
		<><Header title="Prix réservés à TT.com" back="/mon-commerce" narrow />
			<main className="page wrap narrow">
				{(await searchParams).publiee && <p className="notice good" role="status">Votre prix est en ligne.</p>}
				{partnership && b.status === 'approved'
					? <section className="card roomy stack"><h2>Proposer un prix</h2><PromoForm min={congoDate(now)} max={congoDate(new Date(now.getTime() + 89 * 86_400_000))} /></section>
					: <section className="notice stack"><h2>Réservé aux partenaires</h2><p>Un commerce partenaire passe en tête des recherches et propose des prix réservés à TT.com. Les conditions du partenariat seront bientôt annoncées.</p></section>}
				{list.length > 0 && <section className="stack"><h2>Mes prix</h2>{list.map(({ promo: p, given, spent }) => {
					const open = p.status === 'active' && p.endsAt > now;
					return (
						<article className="card stack" key={p.id}>
							<div className="between"><span className={`chip ${open && partnership ? 'ok' : 'off'}`}>{p.status === 'removed' ? 'Retiré par TT.com' : p.status === 'stopped' ? 'Arrêté' : !open ? 'Terminé' : partnership ? 'En ligne' : 'En pause'}</span><span className="small soft">{open && `Jusqu'au ${longDay(p.endsAt)}`}</span></div>
							<h3>{p.service}</h3>
							<p className="deal"><span className="price">{formatPrice(p.ttPrice)}</span> <s className="soft">{formatPrice(p.normalPrice)}</s></p>
							<p className="small soft">{given} code{given > 1 ? 's' : ''} demandé{given > 1 ? 's' : ''}{p.maxCodes && ` sur ${p.maxCodes}`} · {spent} utilisé{spent > 1 ? 's' : ''}</p>
							{open && <Confirm danger action={endPromo} fields={{ id: p.id }} label="Arrêter ce prix" text="Plus personne ne pourra obtenir de code. Les codes déjà donnés restent valables : vous devrez les accepter." yes="Arrêter" />}
						</article>
					);
				})}</section>}
			</main></>
	);
}
