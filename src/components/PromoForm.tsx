'use client';
import { publishPromo } from '@/actions/businesses';
import { Field, Problem } from './Field';
import { useSend } from './useSend';
export function PromoForm({ min, max }: { min: string; max: string }) {
	const { errors, pending, onSubmit } = useSend(publishPromo);
	return (
		<form className="stack" onSubmit={onSubmit}>
			<Field label="Service ou produit" error={errors.service}><input name="service" maxLength={80} placeholder="Ex. Tresses simples" aria-invalid={!!errors.service} /></Field>
			<div className="two">
				<Field label="Prix habituel en FCFA" error={errors.normalPrice}><input className="mono" name="normalPrice" inputMode="numeric" autoComplete="off" placeholder="5 000" aria-invalid={!!errors.normalPrice} /></Field>
				<Field label="Prix TT.com en FCFA" error={errors.ttPrice}><input className="mono" name="ttPrice" inputMode="numeric" autoComplete="off" placeholder="3 500" aria-invalid={!!errors.ttPrice} /></Field>
			</div>
			<div className="two">
				<Field label="Dernier jour" error={errors.endsOn}><input type="date" name="endsOn" min={min} max={max} aria-invalid={!!errors.endsOn} /></Field>
				<Field label="Nombre de codes" error={errors.maxCodes}><input name="maxCodes" inputMode="numeric" autoComplete="off" placeholder="Sans limite" /></Field>
			</div>
			<Field label="Conditions (facultatif)" error={errors.conditions}><input name="conditions" maxLength={200} placeholder="Ex. Du mardi au jeudi" /></Field>
			<Problem text={errors.form} />
			<button className="btn primary full" disabled={pending}>Publier ce prix</button>
		</form>
	);
}
