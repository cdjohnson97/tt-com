'use client';
import { unstable_rethrow } from 'next/navigation';
import { startTransition, useActionState, type FormEvent } from 'react';
import type { FormState } from '@/lib/form-state';

/**
 * Envoie un formulaire sans effacer ce qui a été tapé, même en cas d'erreur ou de coupure.
 * onDone est appelé quand l'envoi a réussi et que la page va changer.
 */
export function useSend(action: (state: FormState, form: FormData) => Promise<FormState>, onDone?: () => void) {
	const [state, send, pending] = useActionState(async (previous: FormState, form: FormData): Promise<FormState> => {
		try {
			return await action(previous, form);
		} catch (e) {
			if (String((e as { digest?: string }).digest).startsWith('NEXT_REDIRECT')) onDone?.();
			unstable_rethrow(e);
			return { errors: { form: "L'envoi n'a pas marché. Vérifiez votre connexion, puis réessayez : votre texte est gardé." } };
		}
	}, null);
	const onSubmit = (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const form = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
		if (!pending) startTransition(() => send(form));
	};
	return { errors: state?.errors ?? {}, info: state?.info, pending, onSubmit };
}
