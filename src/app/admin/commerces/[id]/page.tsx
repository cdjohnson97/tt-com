import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { adminAct } from '@/actions/businesses';
import { ActionForm } from '@/components/ActionForm';
import { Confirm } from '@/components/Confirm';
import { Field } from '@/components/Field';
import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
import { congoDate, formatPlace, formatPrice, longDay, timeAgo } from '@/lib/format';
import { actionsOn } from '@/lib/server/admin';
import { getBusiness, partnershipsOf } from '@/lib/server/businesses';
import { getDb } from '@/lib/server/db';
import { businessCategory } from '@/lib/server/lists';
import { promosOf } from '@/lib/server/promos';
import { isId, requireAdmin } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Fiche à vérifier', robots: { index: false } };
const STATE = { pending: 'À valider', approved: 'Validée', rejected: 'Refusée', removed: 'Retirée' };
const DAY = 86_400_000;
const atNoon = (day: string) => new Date(`${day}T12:00:00Z`);
export default async function AdminBusiness({ params }: { params: Promise<{ id: string }> }) {
	const me = await requireAdmin();
	const { id } = await params;
	if (!isId(id)) notFound();
	const db = await getDb();
	const found = await getBusiness(db, id, { id: me.id, role: 'admin' });
	if (!found) notFound();
	const { business: b, photos, prices } = found;
	const [periods, promos, actions] = await Promise.all([partnershipsOf(db, id), promosOf(db, id), actionsOn(db, id)]);
	const today = congoDate(new Date());
	const running = periods.filter((p) => !p.stoppedAt && p.endsOn >= today);
	const edited = b.status === 'approved' && !!b.reviewedAt && b.updatedAt > b.reviewedAt;
	// Par défaut, on propose de commencer aujourd'hui, ou le lendemain du partenariat en cours.
	const start = running.length ? congoDate(new Date(Math.max(...running.map((p) => atNoon(p.endsOn).getTime())) + DAY)) : today;
	const reason = <Field label="Raison"><input name="raison" maxLength={300} /></Field>;
	const hidden = (faire: string) => <><input type="hidden" name="id" value={id} /><input type="hidden" name="faire" value={faire} /></>;
	return (
		<><Header title={b.name} back="/admin/commerces" narrow />
			<main className="page wrap narrow">
				<section className="card roomy stack">
					<div className="between"><span className="chip">{edited ? 'Modifiée depuis la validation' : STATE[b.status]}</span><Link className="link" href={`/commerces/${id}`}>Voir la fiche</Link></div>
					<p className="soft">{businessCategory(b.category)?.label} · {formatPlace(b.city, b.district)}{b.landmark && ` · ${b.landmark}`}</p>
					<p className="desc">{b.description}</p>
					{prices.length > 0 && <ul className="lines">{prices.map((p) => <li key={p.id}><span>{p.service}</span><b>{formatPrice(p.price)}</b></li>)}</ul>}
					{photos.length > 0 && <div className="photo-grid">{photos.map((x, i) => <img key={x.id} src={`/photos/${x.photo}-s`} alt={`Photo ${i + 1}`} width={160} height={160} />)}</div>}
					{b.rejectionReason && <p className="notice">Raison donnée : {b.rejectionReason}</p>}
					{b.status !== 'removed' && (b.status !== 'approved' || edited) && <ActionForm action={adminAct} submit={edited ? 'Valider les changements' : 'Valider la fiche'}>{hidden('valider')}</ActionForm>}
				</section>
				{b.status === 'approved' && (
					<section className="stack">
						<h2>Partenariat</h2>
						{running.map((p) => (
							<div className="card stack" key={p.id}><p>Du {longDay(atNoon(p.startsOn))} au {longDay(atNoon(p.endsOn))} · {formatPrice(p.amount)}{p.paymentRef && ` · ${p.paymentRef}`}</p>
								<Confirm danger action={adminAct} fields={{ id, faire: 'arreter', partenariat: p.id }} label="Arrêter ce partenariat" text="Le commerce perd le badge et ses prix ne sont plus proposés. Les codes déjà donnés restent valables." yes="Arrêter" /></div>
						))}
						<details className="card roomy" open={!running.length}>
							<summary className="link">{running.length ? 'Prolonger' : 'Activer un partenariat'}</summary>
							<ActionForm action={adminAct} submit="Activer" key={start}>
								{hidden('partenaire')}
								<div className="two"><Field label="Premier jour"><input type="date" name="startsOn" defaultValue={start} /></Field><Field label="Dernier jour"><input type="date" name="endsOn" defaultValue={congoDate(new Date(atNoon(start).getTime() + 29 * DAY))} /></Field></div>
								<div className="two"><Field label="Montant reçu en FCFA"><input name="amount" inputMode="numeric" /></Field><Field label="Référence du paiement"><input name="paymentRef" maxLength={80} /></Field></div>
							</ActionForm>
						</details>
					</section>
				)}
				{promos.length > 0 && <section className="stack"><h2>Prix réservés</h2>{promos.map(({ promo: p, given, spent }) => (
					<div className="card stack" key={p.id}><p><b>{p.service}</b> · {formatPrice(p.ttPrice)} au lieu de {formatPrice(p.normalPrice)}</p><p className="small soft">{given} demandés · {spent} utilisés · jusqu'au {longDay(p.endsAt)}</p>
						{p.status === 'removed' ? <span className="chip off start">Retiré</span> : <details className="confirm"><summary className="link quiet">Retirer cette promo</summary><ActionForm action={adminAct} submit="Retirer et annuler les codes" tone="danger">{hidden('promo')}<input type="hidden" name="promo" value={p.id} />{reason}</ActionForm></details>}</div>
				))}</section>}
				{b.status !== 'removed' && <section className="stack"><h2>Refuser ou retirer</h2>
					<details className="card roomy"><summary className="link">Demander une correction</summary><ActionForm action={adminAct} submit="Refuser la fiche" tone="danger">{hidden('refuser')}<p className="soft">La fiche est cachée. Le commerçant voit la raison et peut corriger.</p>{reason}</ActionForm></details>
					<details className="card roomy"><summary className="link">Retirer définitivement</summary><ActionForm action={adminAct} submit="Retirer définitivement" tone="danger">{hidden('retirer')}<p className="soft">Pour une fraude. Arrête le partenariat et annule les codes. On ne peut pas revenir en arrière.</p>{reason}</ActionForm></details>
				</section>}
				{actions.length > 0 && <section className="stack"><h2>Journal</h2><ul className="lines">{actions.map((a, i) => <li key={i}><span>{a.action}{typeof a.details.raison === 'string' && ` : ${a.details.raison}`}</span><span className="small soft">{a.by} · {timeAgo(a.at)}</span></li>)}</ul></section>}
			</main></>
	);
}
