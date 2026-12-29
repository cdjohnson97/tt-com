import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { moderate } from '@/actions/admin';
import { ActionForm } from '@/components/ActionForm';
import { Field } from '@/components/Field';
import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
import { clock, dayLabel, timeAgo } from '@/lib/format';
import { REASONS, TARGETS } from '@/lib/reports';
import { getDb } from '@/lib/server/db';
import { readReport, strikes } from '@/lib/server/reports';
import { isId, requireAdmin } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Signalement', robots: { index: false } };
const PAGE = { offre: 'offres', commerce: 'commerces', promo: 'promos', personne: 'personnes' } as const;
const DONE = { accepted: 'Signalement justifié', dismissed: 'Classé sans suite' };
export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
	const me = await requireAdmin();
	const { id } = await params;
	const db = await getDb();
	const found = isId(id) && (await readReport(db, me.id, id));
	if (!found) notFound();
	const { report, target, owner, same, talk } = found;
	const before = await strikes(db, owner.id);
	const hidden = (faire: string) => <><input type="hidden" name="id" value={id} /><input type="hidden" name="faire" value={faire} /></>;
	const reason = <Field label="Raison, visible par la personne"><input name="raison" maxLength={300} /></Field>;
	return (
		<><Header title="Signalement" back="/admin/signalements" narrow />
			<main className="page wrap narrow">
				<section className="card roomy stack">
					<div className="between"><span className="chip">{TARGETS[target.type]}</span>{target.type !== 'discussion' && !target.gone && <Link className="link" href={`/${PAGE[target.type]}/${target.id}`}>Voir la page</Link>}</div>
					<h2>{target.title}</h2>
					{target.text && <p className="desc">{target.text}</p>}
					{target.gone && <p className="soft">Ce contenu est déjà retiré.</p>}
					<p className="soft">Compte : <Link className="link" href={`/admin/comptes/${owner.id}`}>{owner.name}</Link>{before > 0 && ` · ${before} signalement${before > 1 ? 's' : ''} justifié${before > 1 ? 's' : ''} avant`}{owner.suspendedAt && ' · suspendu'}</p>
				</section>
				<section className="stack"><h2>Ce qui est signalé</h2>{same.map(({ report: r, reporter }) => <div className="card stack" key={r.id}><b>{REASONS[r.reason]}</b>{r.details && <p className="desc">{r.details}</p>}<p className="small soft">Par {reporter} · {timeAgo(r.createdAt)}</p></div>)}</section>
				{talk.length > 0 && <section className="stack"><h2>La discussion</h2><p className="small soft">Lisible parce qu'une des deux personnes l'a signalée. Votre lecture est notée dans le journal.</p><ul className="lines transcript">{talk.map((m, i) => <li key={i}><span><b>{m.name}</b><br />{m.body}</span><span className="small soft">{dayLabel(m.at)} {clock(m.at)}</span></li>)}</ul></section>}
				{report.status !== 'open' ? <p className="notice">{DONE[report.status]} {report.handledAt && timeAgo(report.handledAt).toLowerCase()}.</p> : (
					<section className="stack"><h2>Décider</h2>
						{(target.type === 'offre' || target.type === 'promo') && !target.gone && <details className="card"><summary className="link">Retirer {target.type === 'offre' ? "l'offre" : 'ce prix réservé'}</summary><ActionForm action={moderate} submit="Retirer" tone="danger">{hidden('retirer')}{reason}</ActionForm></details>}
						{target.businessId && <Link className="btn" href={`/admin/commerces/${target.businessId}`}>Ouvrir la fiche du commerce</Link>}
						{owner.role !== 'admin' && !owner.suspendedAt && !owner.deletedAt && <details className="card"><summary className="link">Suspendre {owner.name}</summary><ActionForm action={moderate} submit="Suspendre ce compte" tone="danger">{hidden('suspendre')}<p className="soft">La personne est déconnectée. Ses annonces et sa fiche sont cachées, et les codes promo non utilisés de son commerce sont annulés.</p>{reason}</ActionForm></details>}
						<ActionForm action={moderate} submit="Justifié, rien d'autre à faire" tone="">{hidden('justifie')}</ActionForm>
						<ActionForm action={moderate} submit="Classer sans suite" tone="">{hidden('classer')}</ActionForm>
					</section>
				)}
			</main></>
	);
}
