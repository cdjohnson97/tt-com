import { lists } from '@/lib/server/lists';
import { inApp } from '@/lib/server/session';
import { Brand } from './Brand';
import { Link } from './Link';
const DISCOVER = [['/recherche', 'Offres'], ['/categories', 'Catégories'], ['/commerces', 'Commerces'], ['/#comment', 'Comment ça marche']];
const TAKE_PART = [['/publier', 'Publier une offre'], ['/mon-commerce', 'Mon commerce'], ['/regles', 'Règles'], ['/confidentialite', 'Vos données']];
const List = ({ title, items }: { title: string; items: string[][] }) => (
	<div><h2>{title}</h2><ul>{items.map(([href, label]) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul></div>
);
export const Footer = async () => (
	<footer className="foot"><nav className="wrap" aria-label="Bas de page">
		<div className="foot-about"><Brand /><p className="soft">Services, petits boulots, emplois et commerces du Congo-Brazzaville.</p></div>
		<List title="Découvrir" items={(await inApp()) ? DISCOVER : [...DISCOVER, ['/application', 'Application Android']]} />
		<List title="Participer" items={TAKE_PART} />
		<List title="Villes" items={lists().cities.filter((c) => c.active).slice(0, 4).map((c) => [`/recherche?ville=${encodeURIComponent(c.name)}`, c.name])} />
	</nav></footer>
);
