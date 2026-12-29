import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { CategoryForm, CityForm } from '@/components/ListEditor';
import { getDb } from '@/lib/server/db';
import { lists } from '@/lib/server/lists';
import { requireAdmin } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Listes', robots: { index: false } };
const Item = ({ label, note, off, children }: { label: ReactNode; note?: string; off?: boolean; children: ReactNode }) => <details className="card edit-item"><summary><span className="row">{label}</span><span className="small soft">{off ? 'Masquée' : note}</span></summary>{children}</details>;
export default async function ListsPage() {
	await requireAdmin();
	await getDb();
	const { cities, categories } = lists();
	const kinds = [['service', 'Services'], ['job', 'Emplois CDI'], ['business', 'Commerces']] as const;
	return (
		<><Header title="Villes et catégories" back="/admin" narrow />
			<main className="page wrap narrow">
				<p className="soft">Masquer une ville ou une catégorie ne touche pas aux annonces déjà publiées.</p>
				<section className="stack"><h2>Villes et quartiers</h2>
					{cities.map((c) => <Item key={c.name} label={c.name} off={!c.active} note={c.districts.length ? `${c.districts.length} quartiers` : undefined}><CityForm city={c} /></Item>)}
					<Item label={<b className="link">Ajouter une ville</b>}><CityForm key={cities.length} /></Item>
				</section>
				{kinds.map(([kind, title]) => <section className="stack" key={kind}><h2>{title}</h2>{categories.filter((c) => c.kind === kind).map((c) => <Item key={c.slug} label={<><Icon name={c.icon} size={20} />{c.label}</>} off={!c.active}><CategoryForm category={c} /></Item>)}</section>)}
				<Item label={<b className="link">Ajouter une catégorie</b>}><CategoryForm key={categories.length} /></Item>
			</main></>
	);
}
