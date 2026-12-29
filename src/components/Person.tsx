import { categoryBySlug } from '@/lib/server/lists';
import { formatPlace } from '@/lib/format';
import { Icon } from './Icon';

export function Avatar({ name, photo, size = 48 }: { name: string; photo: string | null; size?: number }) {
	if (photo) return <img className="avatar" src={`/photos/${photo}-s`} alt="" width={size} height={size} />;
	return <span className="avatar" style={{ width: size, height: size }} aria-hidden="true">{name.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>;
}
export const Trust = ({ example }: { example: boolean }) =>
	example ? <span className="chip sample">Exemple</span> : <span className="chip ok"><Icon name="verified" size={14} />Numéro vérifié</span>;

type Who = { name: string; city: string; district: string; trades: string[]; photo: string | null; example: boolean };
export function Person({ person, phone }: { person: Who; phone?: string }) {
	return (
		<div className="card roomy stack">
			<div className="row person">
				<Avatar name={person.name} photo={person.photo} size={64} />
				<div>
					<h2>{person.name}</h2>
					<Trust example={person.example} />
					<p className="small soft">{formatPlace(person.city, person.district)}</p>
					{phone && <p className="small soft">{phone} · visible par vous seul</p>}
				</div>
			</div>
			{person.trades.length > 0 && <ul className="row wrapped">{person.trades.map((t) => <li className="chip" key={t}>{categoryBySlug(t)?.label}</li>)}</ul>}
		</div>
	);
}
