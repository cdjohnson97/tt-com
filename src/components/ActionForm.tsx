'use client';
import type { ReactNode } from 'react';
import type { FormState } from '@/lib/form-state';
import { Problem } from './Field';
import { useSend } from './useSend';
type Props = { action: (s: FormState, f: FormData) => Promise<FormState>; submit: string; tone?: 'primary' | 'danger' | ''; children?: ReactNode };
export function ActionForm({ action, submit, tone = 'primary', children }: Props) {
	const { errors, pending, onSubmit } = useSend(action);
	return (
		<form className="stack" onSubmit={onSubmit}>
			{children}
			<Problem text={errors.form} />
			<button className={`btn full ${tone}`} disabled={pending}>{submit}</button>
		</form>
	);
}
