'use client';
import { useState } from 'react';
import { Field } from './Field';
import { useLists } from './Lists';

type Props = { city: string; district: string; errors?: Record<string, string>; optional?: boolean; names?: [string, string] };
export function PlaceFields({ city, district, errors = {}, optional, names = ['city', 'district'] }: Props) {
	const { cities } = useLists();
	const [chosen, setChosen] = useState(city);
	const [area, setArea] = useState(district);
	const districts = cities.find((c) => c.name === chosen)?.districts ?? [];
	return (
		<div className="two">
			<Field label="Ville" error={errors.city}>
				<select name={names[0]} value={chosen} aria-invalid={!!errors.city} onChange={(e) => { setChosen(e.target.value); setArea(''); }}>
					{cities.filter((c) => c.active || c.name === city).map((c) => <option key={c.name}>{c.name}</option>)}
				</select>
			</Field>
			<Field label={optional ? 'Quartier (facultatif)' : 'Quartier'} error={errors.district}>
				<input name={names[1]} list="quartiers" value={area} onChange={(e) => setArea(e.target.value)} maxLength={60} autoComplete="off" placeholder={districts[1] ?? 'Centre-ville'} aria-invalid={!!errors.district} />
			</Field>
			<datalist id="quartiers">{districts.map((d) => <option key={d} value={d} />)}</datalist>
		</div>
	);
}
