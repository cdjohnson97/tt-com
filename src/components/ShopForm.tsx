'use client';
import { useState } from 'react';
import { saveShop } from '@/actions/businesses';
import { WEEKDAYS, type Day } from '@/lib/hours';
import { Field, Problem } from './Field';
import { useLists } from './Lists';
import { PlaceFields } from './PlaceFields';
import { useSend } from './useSend';

type Values = { name: string; category: string; city: string; district: string; landmark: string; description: string; prices: { service: string; price: number | string }[]; week: Day[] };
export function ShopForm({ values, submit }: { values: Values; submit: string }) {
	const { errors, pending, onSubmit } = useSend(saveShop);
	const { categories } = useLists();
	const [prices, setPrices] = useState(() => (values.prices.length ? values.prices : [{ service: '', price: '' }]).map((p, id) => ({ ...p, id })));
	const [week, setWeek] = useState(() => values.week.map((d) => d ?? { opens: '', closes: '' }));
	const setDay = (i: number, key: 'opens' | 'closes', v: string) => setWeek((w) => w.map((d, j) => (i === j ? { ...d, [key]: v } : d)));
	return (
		<form className="stack form-parts" onSubmit={onSubmit}>
			<section className="stack">
				<Field label="Nom du commerce" error={errors.name}><input name="name" defaultValue={values.name} maxLength={80} placeholder="Ex. Salon Belle Allure" aria-invalid={!!errors.name} /></Field>
				<Field label="Catégorie" error={errors.category}><select name="category" defaultValue={values.category}><option value="">Choisir</option>{categories.filter((c) => c.kind === 'business' && (c.active || c.slug === values.category)).map((c) => <option key={c.slug} value={c.slug}>{c.label}</option>)}</select></Field>
				<PlaceFields city={values.city} district={values.district} errors={errors} />
				<Field label="Repère (facultatif)" error={errors.landmark}><input name="landmark" defaultValue={values.landmark} maxLength={120} placeholder="Ex. En face du marché Total" /></Field>
				<Field label="Présentation" error={errors.description}><textarea name="description" rows={4} defaultValue={values.description} maxLength={1000} placeholder="Ce que vous proposez, en quelques lignes" aria-invalid={!!errors.description} /></Field>
			</section>
			<section className="stack">
				<h2>Horaires</h2>
				<p className="soft">Laissez vide un jour de fermeture. Pour « jour et nuit », mettez deux fois la même heure.</p>
				{week.map((d, i) => (
					<div className="hours" key={WEEKDAYS[i]}>
						<span>{WEEKDAYS[i]}</span>
						<input type="time" name={`ouvre${i + 1}`} value={d.opens} onChange={(e) => setDay(i, 'opens', e.target.value)} aria-label={`${WEEKDAYS[i]}, ouverture`} />
						<input type="time" name={`ferme${i + 1}`} value={d.closes} onChange={(e) => setDay(i, 'closes', e.target.value)} aria-label={`${WEEKDAYS[i]}, fermeture`} />
					</div>
				))}
				<button type="button" className="btn" onClick={() => setWeek((w) => w.map(() => w[0]))}>Copier lundi sur toute la semaine</button>
				<Problem text={errors.hours} />
			</section>
			<section className="stack">
				<h2>Vos prix (facultatif)</h2>
				{prices.map((p, i) => (
					<div className="price-row" key={p.id}>
						<input name="service" defaultValue={p.service} maxLength={80} placeholder="Service" aria-label={`Service ${i + 1}`} />
						<input className="mono" name="prix" defaultValue={p.price} inputMode="numeric" autoComplete="off" placeholder="FCFA" aria-label={`Prix ${i + 1} en FCFA`} />
						<button type="button" className="btn" aria-label={`Retirer la ligne ${i + 1}`} onClick={() => setPrices((all) => all.filter((x) => x.id !== p.id))}>×</button>
					</div>
				))}
				{prices.length < 20 && <button type="button" className="btn" onClick={() => setPrices((all) => [...all, { service: '', price: '', id: Math.max(-1, ...all.map((x) => x.id)) + 1 }])}>Ajouter un prix</button>}
				<Problem text={errors.prices} />
			</section>
			<Problem text={errors.form} />
			{Object.keys(errors).length > 0 && !errors.form && <p className="err">Vérifiez les champs signalés en rouge.</p>}
			<button className="btn primary full" disabled={pending}>{submit}</button>
		</form>
	);
}
