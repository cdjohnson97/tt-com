import type { Metadata } from 'next';
import { choosePlace } from '@/actions/profile';
import { Header } from '@/components/Header';
import { PlaceFields } from '@/components/PlaceFields';
import { getPlace } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Votre lieu' };
export default async function PlacePage() {
	return (
		<><Header title="Où cherchez-vous ?" back="/" narrow />
			<main className="page tight wrap narrow"><form className="stack" action={choosePlace}><PlaceFields {...(await getPlace())} optional /><button className="btn primary full">Voir les offres</button></form></main></>
	);
}
