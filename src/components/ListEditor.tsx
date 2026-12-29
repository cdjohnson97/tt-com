'use client';
import { changeLists } from '@/actions/admin';
import type { Category, City } from '@/lib/catalog';
import { Field, Problem } from './Field';
import { useSend } from './useSend';

const Visible = ({ on }: { on: boolean }) => <label className="row check"><input type="checkbox" name="visible" defaultChecked={on} /><span>Proposée aux utilisateurs</span></label>;
const Districts = ({ names }: { names: string[] }) => <Field label="Quartiers, un par ligne"><textarea name="quartiers" rows={Math.min(10, Math.max(3, names.length + 1))} defaultValue={names.join('\n')} /></Field>;
function Shell({ what, submit, children }: { what: string; submit: string; children: React.ReactNode }) {
	const { errors, info, pending, onSubmit } = useSend(changeLists);
	return <form className="stack" onSubmit={onSubmit}><input type="hidden" name="faire" value={what} />{children}<Problem text={errors.form} />{info && <p className="notice good" role="status">{info}</p>}<button className="btn primary full" disabled={pending}>{submit}</button></form>;
}
export const CityForm = ({ city }: { city?: City }) => city
	? <Shell what="ville" submit="Enregistrer"><input type="hidden" name="ville" value={city.name} /><Visible on={city.active} /><Districts names={city.districts} /></Shell>
	: <Shell what="ajouter-ville" submit="Ajouter cette ville"><Field label="Nom de la ville"><input name="nom" maxLength={40} /></Field><Districts names={[]} /></Shell>;

/** Les dessins disponibles, avec un nom simple. */
const DRAWINGS: Record<string, string> = { more_horiz: 'Trois points', cleaning_services: 'Balai', plumbing: 'Tuyau', content_cut: 'Ciseaux', mobile: 'Téléphone', bolt: 'Éclair', menu_book: 'Livre', local_shipping: 'Camion', checkroom: 'Cintre', package_2: 'Carton', storefront: 'Boutique', restaurant: 'Couverts', work: 'Mallette', construction: 'Outils', shield: 'Bouclier', medical_services: 'Trousse de soins', home: 'Maison', person: 'Personne', group: 'Groupe' };
export const CategoryForm = ({ category: c }: { category?: Category }) => (
	<Shell what={c ? 'categorie' : 'ajouter-categorie'} submit={c ? 'Enregistrer' : 'Ajouter cette catégorie'}>
		{c ? <><input type="hidden" name="categorie" value={c.slug} /><Visible on={c.active} /></> : <Field label="Genre"><select name="genre" defaultValue="service"><option value="service">Service</option><option value="job">Emploi CDI</option><option value="business">Commerce</option></select></Field>}
		<Field label="Nom"><input name="nom" defaultValue={c?.label} maxLength={40} /></Field>
		<Field label="Dessin"><select name="dessin" defaultValue={c?.icon ?? 'more_horiz'}>{Object.entries(DRAWINGS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></Field>
		<Field label="Autres mots pour la trouver (facultatif)"><input name="mots" defaultValue={c?.words} maxLength={200} placeholder="Ex. dormir, chambre, nuit" /></Field>
	</Shell>
);
