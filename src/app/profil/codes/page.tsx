import type { Metadata } from 'next';
import { CodeWatch } from '@/components/CodeWatch';
import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
import { QrCode } from '@/components/QrCode';
import { SavedCodes } from '@/components/SavedCodes';
import { formatPlace, formatPrice, longDay } from '@/lib/format';
import { promoQrText } from '@/lib/promo-qr';
import { drawQr } from '@/lib/qr';
import { getDb } from '@/lib/server/db';
import { codesOf } from '@/lib/server/promos';
import { requireUser } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Mes codes' };
export default async function MyCodes() {
	const me = await requireUser('/profil/codes');
	const list = await codesOf(await getDb(), me.id);
	const now = new Date();
	const state = (c: (typeof list)[number]) => (c.usedAt ? 'Utilisé' : c.cancelledAt ? 'Annulé' : c.expiresAt <= now ? 'Expiré' : null);
	const ready = list.filter((c) => !state(c)).map((c) => ({ ...c, qr: drawQr(promoQrText(c.code), 'Q', 4) })), past = list.filter(state);
	// Juste après le scan, le client voit que son prix a bien été accepté.
	const justUsed = past.filter((c) => c.usedAt && now.getTime() - c.usedAt.getTime() < 10 * 60_000);
	return (
		<><Header title="Mes codes" back="/profil" narrow />
			<main className="page tight wrap narrow">
				<SavedCodes codes={ready.map((c) => ({ code: c.code, service: c.service, business: c.business, price: formatPrice(c.ttPrice), until: longDay(c.expiresAt), expires: c.expiresAt.getTime(), qr: c.qr }))} />
				{ready.length > 0 && <CodeWatch ready={ready.map((c) => c.code).sort().join(' ')} />}
				{justUsed.map((c) => <p className="notice good" role="status" key={c.code}>Code accepté chez {c.business}. {c.service} : vous payez {formatPrice(c.ttPrice)}.</p>)}
				{ready.map((c) => (
					<article className="card roomy stack ticket" key={c.code}>
						<div className="between"><h2>{c.service}</h2><span className="price">{formatPrice(c.ttPrice)}</span></div>
						<QrCode {...c.qr} className="ticket-qr" label={`QR code à faire scanner chez ${c.business}`} />
						<p className="ticket-code" aria-label={`Code ${c.code.split('').join(' ')}`}>{c.code}</p>
						<p><Link className="link" href={`/commerces/${c.businessId}`}>{c.business}</Link><br /><span className="small soft">{formatPlace(c.city, c.district)}{c.landmark && ` · ${c.landmark}`}</span></p>
						{c.conditions && <p className="soft">{c.conditions}</p>}
						<p className="small soft">Faites scanner ce QR code avant de payer. Il ne sert qu'une fois, jusqu'au {longDay(c.expiresAt)}.</p>
					</article>
				))}
				{ready.length > 0 && <p className="soft">Vos codes restent lisibles sur ce téléphone, même sans connexion.</p>}
				{!ready.length && <><h2>Aucun code pour le moment</h2><p className="soft">Obtenez un prix réservé à TT.com chez un commerce partenaire.</p><Link className="btn primary" href="/commerces">Voir les commerces</Link></>}
				{past.length > 0 && <section className="stack"><h2>Anciens codes</h2><ul className="menu">{past.map((c) => <li className="device" key={c.code}><span>{c.service}<br /><span className="small soft">{c.business}</span></span><span className="chip off">{state(c)}</span></li>)}</ul></section>}
			</main></>
	);
}
