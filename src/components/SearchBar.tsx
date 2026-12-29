import { Icon } from './Icon';
type Props = { value?: string; action?: string; label?: string; placeholder?: string; city?: string; cities?: string[] };
/** Avec une liste de villes (accueil sur ordinateur), on choisit aussi où chercher. */
export function SearchBar({ value = '', action = '/recherche', label = 'Rechercher un service, un emploi ou un commerce', placeholder = 'Plombier, coiffeur, hôtel...', city, cities }: Props) {
	return (
		<form className="search" role="search" action={action}>
			<input type="search" name="q" defaultValue={value} aria-label={label} placeholder={placeholder} />
			{cities && <label className="where"><Icon name="location_on" /><span className="sr">Ville</span><select name="ville" defaultValue={city}>{cities.map((c) => <option key={c}>{c}</option>)}</select></label>}
			<button aria-label="Rechercher"><Icon name="search" /><span>Rechercher</span></button>
		</form>
	);
}
