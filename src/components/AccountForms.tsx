'use client';
import { useState } from 'react';
import { askCode, changePin, checkCode, choosePin, resendCode, signIn, signUp } from '@/actions/auth';
import { removeAccount, saveProfile } from '@/actions/profile';
import { Field, Problem } from './Field';
import { Link } from './Link';
import { useLists } from './Lists';
import { PlaceFields } from './PlaceFields';
import { useSend } from './useSend';

type Place = { city: string; district: string };

/** Code secret, avec la possibilité de l'afficher pour vérifier sa saisie. */
function PinInputs({ fields, errors }: { fields: { name: string; label: string; current?: boolean }[]; errors: Record<string, string> }) {
	const [shown, setShown] = useState(false);
	return (
		<>
			{fields.map((f) => (
				<Field key={f.name} label={f.label} error={errors[f.name]}>
					<input className="code" name={f.name} type={shown ? 'text' : 'password'} inputMode="numeric" autoComplete={f.current ? 'current-password' : 'new-password'} maxLength={6} aria-invalid={!!errors[f.name]} />
				</Field>
			))}
			<label className="row check"><input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} /><span>Afficher les chiffres</span></label>
		</>
	);
}
const NEW_PIN = [{ name: 'pin', label: 'Code secret à 6 chiffres' }, { name: 'pin2', label: 'Répétez le code secret' }];
const PhoneInput = ({ error }: { error?: string }) => (
	<Field label="Numéro de téléphone" error={error}><input name="phone" type="tel" inputMode="tel" autoComplete="username" placeholder="06 612 45 89" required aria-invalid={!!error} /></Field>
);

export function SignInForm({ next }: { next: string }) {
	const { errors, pending, onSubmit } = useSend(signIn);
	return (
		<form className="stack" onSubmit={onSubmit}>
			<input type="hidden" name="suite" value={next} />
			<PhoneInput error={errors.phone} />
			<PinInputs errors={errors} fields={[{ name: 'pin', label: 'Code secret', current: true }]} />
			<Problem text={errors.form} />
			<button className="btn primary full" disabled={pending}>Se connecter</button>
		</form>
	);
}

export function PhoneForm({ next, sms, screen }: { next: string; sms: boolean; screen?: boolean }) {
	const { errors, pending, onSubmit } = useSend(askCode);
	return (
		<form className="stack" onSubmit={onSubmit}>
			<input type="hidden" name="suite" value={next} />
			<PhoneInput error={errors.phone} />
			<Problem text={errors.form} />
			<button className="btn primary full" name="moyen" value="whatsapp" disabled={pending}>{screen ? 'Afficher mon code' : 'Recevoir le code par WhatsApp'}</button>
			{sms && <button className="btn full" name="moyen" value="sms" disabled={pending}>Recevoir le code par SMS</button>}
		</form>
	);
}

export function CodeForm({ next, sms, screen }: { next: string; sms: boolean; screen?: boolean }) {
	const check = useSend(checkCode);
	const again = useSend(resendCode);
	return (
		<>
			{again.info && <p className="notice good" role="status">{again.info}</p>}
			<form className="stack" onSubmit={check.onSubmit}>
				<input type="hidden" name="suite" value={next} />
				<Field label="Code à 6 chiffres" error={again.errors.code ?? check.errors.code}><input className="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required /></Field>
				<Problem text={check.errors.form ?? again.errors.form} />
				<button className="btn primary full" disabled={check.pending}>Continuer</button>
			</form>
			<form className="stack" onSubmit={again.onSubmit}>
				<p className="soft">{screen ? 'Code refusé ? Attendez une minute, puis demandez-en un autre.' : 'Rien reçu ? Attendez une minute, puis redemandez un code.'}</p>
				<div className="two">
					<button className="btn" name="moyen" value="whatsapp" disabled={again.pending}>{screen ? 'Autre code' : 'Par WhatsApp'}</button>
					{sms && <button className="btn" name="moyen" value="sms" disabled={again.pending}>Par SMS</button>}
				</div>
			</form>
		</>
	);
}

export function NewPinForm({ next, old }: { next: string; old?: boolean }) {
	const { errors, pending, onSubmit } = useSend(choosePin);
	return (
		<form className="stack" onSubmit={onSubmit}>
			<input type="hidden" name="suite" value={next} />
			<PinInputs errors={errors} fields={old ? [{ name: 'ancien', label: 'Votre ancien code secret', current: true }, ...NEW_PIN] : NEW_PIN} />
			<Problem text={errors.form} />
			<button className="btn primary full" disabled={pending}>Enregistrer et me connecter</button>
		</form>
	);
}

export function ChangePinForm() {
	const { errors, pending, onSubmit } = useSend(changePin);
	return (
		<form className="stack" onSubmit={onSubmit}>
			<PinInputs errors={errors} fields={[{ name: 'actuel', label: 'Code secret actuel', current: true }, { name: 'pin', label: 'Nouveau code secret' }, { name: 'pin2', label: 'Répétez le nouveau code' }]} />
			<Problem text={errors.form} />
			<button className="btn primary full" disabled={pending}>Changer mon code</button>
		</form>
	);
}

export function SignUpForm({ next, place }: { next: string; place: Place }) {
	const { errors, pending, onSubmit } = useSend(signUp);
	return (
		<form className="stack" onSubmit={onSubmit}>
			<input type="hidden" name="suite" value={next} />
			<Field label="Votre nom" error={errors.name}><input name="name" autoComplete="name" maxLength={60} placeholder="Grace Moukoko" aria-invalid={!!errors.name} /></Field>
			<PlaceFields {...place} errors={errors} />
			<PinInputs errors={errors} fields={NEW_PIN} />
			<p className="small soft">Il vous servira à vous connecter. Ne le donnez à personne, même à TT.com.</p>
			<label className="row check"><input type="checkbox" name="adult" /><span>J'ai 18 ans ou plus</span></label>
			<p className="small soft">En créant un compte, vous acceptez les <Link className="link" href="/regles">règles</Link> et l'usage de <Link className="link" href="/confidentialite">vos données</Link>.</p>
			{errors.adult && <p className="err" role="alert">{errors.adult}</p>}
			<Problem text={errors.form} />
			<button className="btn primary full" disabled={pending}>Créer mon compte</button>
		</form>
	);
}

export function ProfileForm({ profile }: { profile: Place & { name: string; trades: string[] } }) {
	const { errors, pending, onSubmit } = useSend(saveProfile);
	const { categories } = useLists();
	return (
		<form className="stack" onSubmit={onSubmit}>
			<Field label="Votre nom" error={errors.name}><input name="name" defaultValue={profile.name} maxLength={60} /></Field>
			<PlaceFields city={profile.city} district={profile.district} errors={errors} />
			<Field label="Photo de profil" error={errors.photo}><input type="file" name="photo" accept="image/*" /></Field>
			<fieldset className="choices">
				<legend>Vos métiers (5 au maximum)</legend>
				{categories.filter((c) => c.kind !== 'business' && !c.slug.startsWith('autre') && (c.active || profile.trades.includes(c.slug))).map((c) => <label className="chip tap" key={c.slug}><input type="checkbox" name="trades" value={c.slug} defaultChecked={profile.trades.includes(c.slug)} />{c.label}</label>)}
			</fieldset>
			<Problem text={errors.form} />
			<button className="btn primary full" disabled={pending}>Enregistrer</button>
		</form>
	);
}

export function RemoveForm() {
	const { errors, pending, onSubmit } = useSend(removeAccount);
	return (
		<form className="card stack" onSubmit={onSubmit}>
			<p>Votre profil et vos offres seront retirés. Vous ne pourrez pas revenir en arrière.</p>
			<label className="row check"><input type="checkbox" name="confirme" /><span>Oui, je veux supprimer mon compte</span></label>
			{errors.confirme && <p className="err" role="alert">{errors.confirme}</p>}
			<Problem text={errors.form} />
			<button className="btn danger" disabled={pending}>Supprimer définitivement</button>
		</form>
	);
}
