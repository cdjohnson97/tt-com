import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Header } from '@/components/Header';
import { MenuList } from '@/components/MenuList';
import type { CategoryKind } from '@/lib/catalog';
import { getDb } from '@/lib/server/db';
import { categoriesOf } from '@/lib/server/lists';
export const metadata: Metadata = { title: 'Catégories' };
const items = (kind: CategoryKind) => categoriesOf(kind).map((c) => ({ href: `/recherche?categorie=${c.slug}`, icon: c.icon, label: c.label }));
export default async function Categories() {
	await connection();
	await getDb();
	return (
		<><Header title="Catégories" back="/" narrow />
			<main className="page wrap narrow">
				<section className="stack"><h2>Services du quotidien</h2><MenuList items={items('service')} /></section>
				<section className="stack"><h2>Emplois CDI</h2><MenuList items={items('job')} /></section>
				<section className="stack"><h2>Commerces</h2><MenuList items={categoriesOf('business').map((c) => ({ href: `/commerces?categorie=${c.slug}`, icon: c.icon, label: c.label }))} /></section>
			</main></>
	);
}
