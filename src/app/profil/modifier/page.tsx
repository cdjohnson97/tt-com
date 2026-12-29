import type { Metadata } from 'next';
import { ProfileForm, RemoveForm } from '@/components/AccountForms';
import { Header } from '@/components/Header';
import { requireUser } from '@/lib/server/session';
export const metadata: Metadata = { title: 'Modifier mon profil' };
export default async function EditProfile() {
	const { name, city, district, trades } = await requireUser('/profil/modifier');
	return (
		<><Header title="Modifier mon profil" back="/profil" narrow />
			<main className="page wrap narrow"><ProfileForm profile={{ name, city, district, trades }} /><details><summary className="link">Supprimer mon compte</summary><RemoveForm /></details></main></>
	);
}
