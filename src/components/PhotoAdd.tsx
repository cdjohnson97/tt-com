'use client';
import { addPhoto } from '@/actions/businesses';
import { Icon } from './Icon';
import { Problem } from './Field';
import { useSend } from './useSend';
export function PhotoAdd() {
	const { errors, pending, onSubmit } = useSend(addPhoto);
	return (
		<form className="stack" onSubmit={onSubmit}>
			<label className="photo-pick"><Icon name="add_a_photo" /><span>{pending ? 'Envoi de la photo…' : 'Ajouter une photo'}</span><input className="sr" type="file" name="photo" accept="image/*" disabled={pending} onChange={(e) => { if (e.target.files?.length) e.target.form?.requestSubmit(); }} /></label>
			<Problem text={errors.photo ?? errors.form} />
		</form>
	);
}
