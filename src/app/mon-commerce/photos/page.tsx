import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { deletePhoto } from '@/actions/businesses';
import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
import { PhotoAdd } from '@/components/PhotoAdd';
import { businessOf, getBusiness, MAX_PHOTOS } from '@/lib/server/businesses';
import { getDb } from '@/lib/server/db';
import { requireUser } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Mes photos' };
export default async function ShopPhotos({ searchParams }: { searchParams: Promise<{ nouveau?: string }> }) {
	const me = await requireUser('/mon-commerce/photos');
	const db = await getDb();
	const b = await businessOf(db, me.id);
	const full = b && (await getBusiness(db, b.id, me));
	if (!full) redirect('/mon-commerce');
	const { photos } = full;
	return (
		<><Header title="Mes photos" back="/mon-commerce" narrow />
			<main className="page tight wrap narrow">
				{(await searchParams).nouveau && <p className="notice good" role="status">Votre fiche est enregistrée. Ajoutez des photos pour donner envie de venir.</p>}
				<p className="soft">{photos.length} sur {MAX_PHOTOS}. La première photo est celle que l'on voit dans les recherches.</p>
				{photos.length > 0 && <div className="photo-grid">{photos.map((x, i) => <form key={x.id} action={deletePhoto}><img src={`/photos/${x.photo}-s`} alt={`Photo ${i + 1}`} width={160} height={160} /><input type="hidden" name="id" value={x.id} /><button className="btn full" aria-label={`Retirer la photo ${i + 1}`}>Retirer</button></form>)}</div>}
				{photos.length < MAX_PHOTOS && <PhotoAdd />}
				<Link className="btn primary" href="/mon-commerce">Terminer</Link>
			</main></>
	);
}
