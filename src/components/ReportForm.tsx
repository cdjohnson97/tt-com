'use client';
import { sendReport } from '@/actions/admin';
import { REASONS } from '@/lib/reports';
import { ActionForm } from './ActionForm';
import { Field } from './Field';
export const ReportForm = ({ type, id }: { type: string; id: string }) => (
	<ActionForm action={sendReport} submit="Envoyer le signalement">
		<input type="hidden" name="type" value={type} /><input type="hidden" name="id" value={id} />
		<fieldset className="reasons"><legend className="sr">Raison</legend>{Object.entries(REASONS).map(([k, label]) => <label className="row check" key={k}><input type="radio" name="raison" value={k} /><span>{label}</span></label>)}</fieldset>
		<Field label="Précisions (facultatif)"><textarea name="details" rows={3} maxLength={500} /></Field>
	</ActionForm>
);
