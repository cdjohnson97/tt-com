'use client';
import { useEffect, useRef, useState } from 'react';
import { DURATIONS, PRICE_UNITS, type Category } from '@/lib/catalog';
import type { FormState } from '@/lib/form-state';
import { Field } from './Field';
import { Icon } from './Icon';
import { useLists } from './Lists';
import { PlaceFields } from './PlaceFields';
import { useSend } from './useSend';

type Values = Record<'type' | 'category' | 'title' | 'description' | 'price' | 'priceUnit' | 'duration' | 'city' | 'district', string>;
type Props = { action: (s: FormState, f: FormData) => Promise<FormState>; values: Values; submit: string; hidden: Record<string, string>; draftKey?: string };

const categoriesFor = (all: Category[], duration: string) => all.filter((c) => c.kind === (duration === 'cdi' ? 'job' : 'service'));
/** Garde un formulaire cohérent : catégorie d'emploi pour un CDI, et pas de service proposé en CDI. */
function settle(all: Category[], v: Values, previous: Values): Values {
	const next = { ...v };
	if (next.type === 'service' && next.duration === 'cdi') next.duration = 'hours';
	if (next.duration !== previous.duration) next.priceUnit = next.duration === 'cdi' ? 'month' : 'mission';
	const allowed = categoriesFor(all, next.duration);
	if (!allowed.some((c) => c.slug === next.category)) next.category = allowed[0].slug;
	return next;
}

export function OfferForm({ action, values, submit, hidden, draftKey }: Props) {
	const { categories } = useLists();
	const choices = categories.filter((c) => c.active || c.slug === values.category);
	const [v, setV] = useState(values);
	const [draft, setDraft] = useState(0);
	const [photo, setPhoto] = useState('');
	const ref = useRef<HTMLFormElement>(null);
	const { errors, pending, onSubmit } = useSend(action, () => draftKey && localStorage.removeItem(draftKey));
	const set = (key: keyof Values) => (e: { target: { value: string } }) => setV((old) => settle(choices, { ...old, [key]: e.target.value }, old));

	useEffect(() => {
		if (!draftKey) return;
		try {
			const saved = JSON.parse(localStorage.getItem(draftKey) ?? 'null');
			if (saved) {
				setV((old) => ({ ...old, ...saved }));
				setDraft((n) => n + 1);
			}
		} catch { /* brouillon illisible : on garde le formulaire vide */ }
	}, [draftKey]);
	function save() {
		if (!draftKey || !ref.current) return;
		const data = [...new FormData(ref.current)].filter(([k, x]) => typeof x === 'string' && k in values);
		try { localStorage.setItem(draftKey, JSON.stringify(Object.fromEntries(data))); } catch { /* stockage plein ou refusé */ }
	}
	// React applique la saisie avant la fin de l'événement ; on enregistre juste après.
	const saveSoon = () => setTimeout(save, 0);

	return (
		<form className="stack" ref={ref} onSubmit={onSubmit} onInput={saveSoon} onChange={saveSoon}>
			{Object.entries(hidden).map(([k, x]) => <input key={k} type="hidden" name={k} value={x} />)}
			<fieldset className="toggle">
				<legend className="sr">Type d'offre</legend>
				{[['service', 'Je propose un service'], ['request', "Je cherche quelqu'un"]].map(([type, label]) => (
					<label key={type} className={v.type === type ? 'on' : ''}><input className="sr" type="radio" name="type" value={type} checked={v.type === type} onChange={set('type')} />{label}</label>
				))}
			</fieldset>
			<Field label="Titre de l'offre" error={errors.title}><input name="title" value={v.title} onChange={set('title')} maxLength={80} placeholder="Ex. Ménage complet, Plombier..." aria-invalid={!!errors.title} /></Field>
			<div className="two">
				<Field label="Catégorie" error={errors.category}><select name="category" value={v.category} onChange={set('category')}>{categoriesFor(choices, v.duration).map((c) => <option key={c.slug} value={c.slug}>{c.label}</option>)}</select></Field>
				<Field label="Durée" error={errors.duration}><select name="duration" value={v.duration} onChange={set('duration')}>{Object.entries(DURATIONS).filter(([k]) => k !== 'cdi' || v.type === 'request').map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></Field>
			</div>
			<div className="two">
				<Field label={v.type === 'service' ? 'Prix de départ en FCFA' : 'Prix en FCFA'} error={errors.price}><input className="mono" name="price" value={v.price} onChange={set('price')} inputMode="numeric" autoComplete="off" placeholder="10 000" aria-invalid={!!errors.price} /></Field>
				<Field label="Ce prix est pour" error={errors.priceUnit}><select name="priceUnit" value={v.priceUnit} onChange={set('priceUnit')}>{Object.entries(PRICE_UNITS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></Field>
			</div>
			<PlaceFields key={draft} city={v.city} district={v.district} errors={errors} />
			<Field label="Description courte" error={errors.description}><textarea name="description" rows={3} value={v.description} onChange={set('description')} maxLength={1000} placeholder="Expliquez en 2 lignes ce que vous proposez ou demandez..." aria-invalid={!!errors.description} /></Field>
			<label className="photo-pick"><Icon name="add_a_photo" /><span>{photo || 'Ajouter une photo (optionnel)'}</span><input className="sr" type="file" name="photo" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0]?.name ?? '')} /></label>
			{errors.photo && <p className="err" role="alert">{errors.photo}</p>}
			{errors.form && <p className="notice bad" role="alert">{errors.form}</p>}
			<button className="btn primary full" disabled={pending}>{pending ? 'Envoi…' : submit}</button>
		</form>
	);
}
