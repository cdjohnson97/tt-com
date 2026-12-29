'use client';
import type { FormState } from '@/lib/form-state';
import { Problem } from './Field';
import { useSend } from './useSend';

type Props = { action: (s: FormState, f: FormData) => Promise<FormState>; fields: Record<string, string>; label: string; text: string; yes: string; danger?: boolean };
/** Un geste important se fait en deux temps : on ouvre, on lit la conséquence, puis on confirme. */
export function Confirm({ action, fields, label, text, yes, danger }: Props) {
	const { errors, pending, onSubmit } = useSend(action);
	return (
		<details className="confirm">
			<summary className={danger ? 'link quiet' : 'btn primary'}>{label}</summary>
			<form className="stack notice" onSubmit={onSubmit}>
				{Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
				<p>{text}</p>
				<Problem text={errors.form} />
				<button className={`btn ${danger ? 'danger' : 'primary'}`} disabled={pending}>{yes}</button>
			</form>
		</details>
	);
}
