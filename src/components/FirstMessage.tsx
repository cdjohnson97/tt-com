'use client';
import type { FormState } from '@/lib/form-state';
import { Field, Problem } from './Field';
import { useSend } from './useSend';

type Props = { action: (s: FormState, f: FormData) => Promise<FormState>; offer: string; messageKey: string; placeholder: string; submit: string };
export function FirstMessage({ action, offer, messageKey, placeholder, submit }: Props) {
	const { errors, pending, onSubmit } = useSend(action);
	return (
		<form className="stack" onSubmit={onSubmit}>
			<input type="hidden" name="offre" value={offer} /><input type="hidden" name="cle" value={messageKey} />
			<Field label="Votre message" error={errors.message}><textarea name="message" rows={5} maxLength={2000} placeholder={placeholder} aria-invalid={!!errors.message} /></Field>
			<Problem text={errors.form} />
			<button className="btn primary full" disabled={pending}>{submit}</button>
		</form>
	);
}
