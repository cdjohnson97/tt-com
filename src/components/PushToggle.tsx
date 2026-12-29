'use client';
import { useEffect, useState } from 'react';
import { setPush } from '@/actions/exchanges';

const bytes = (base64: string) => Uint8Array.from(atob(base64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
type State = 'loading' | 'absent' | 'denied' | 'off' | 'on';

export function PushToggle({ publicKey, active }: { publicKey: string; active: boolean }) {
	const [state, setState] = useState<State>('loading');
	const [busy, setBusy] = useState(false);
	const [problem, setProblem] = useState('');
	useEffect(() => {
		if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) setState('absent');
		else setState(Notification.permission === 'denied' ? 'denied' : active && Notification.permission === 'granted' ? 'on' : 'off');
	}, [active]);

	async function toggle() {
		setBusy(true);
		setProblem('');
		try {
			if (state === 'on') {
				await setPush(null);
				await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe();
				setState('off');
			} else {
				const answer = await Notification.requestPermission();
				if (answer !== 'granted') { setState(answer === 'denied' ? 'denied' : 'off'); return; }
				const manager = (await navigator.serviceWorker.ready).pushManager;
				// Une ancienne inscription peut dépendre d'une autre clé : on repart de zéro.
				await (await manager.getSubscription())?.unsubscribe();
				const sub = await manager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey) });
				if (!(await setPush(sub.toJSON()))) throw new Error();
				setState('on');
			}
		} catch {
			setProblem("Cela n'a pas marché. Vérifiez votre connexion, puis réessayez.");
		} finally {
			setBusy(false);
		}
	}

	if (state === 'loading') return null;
	return (
		<section className="card roomy stack">
			<h2>Sur ce téléphone</h2>
			{state === 'absent' && <p className="soft">Ce navigateur ne permet pas de vous prévenir. Sur iPhone, ajoutez d'abord TT.com à l'écran d'accueil.</p>}
			{state === 'denied' && <p className="soft">Vous avez refusé les notifications. Pour changer d'avis, autorisez TT.com dans les réglages de votre navigateur.</p>}
			{state === 'off' && <p className="soft">Recevez un avis pour chaque message ou réponse, même quand TT.com est fermé.</p>}
			{state === 'on' && <p className="soft">Les notifications sont actives sur cet appareil.</p>}
			{(state === 'on' || state === 'off') && <button className={`btn ${state === 'off' ? 'primary' : ''}`} onClick={toggle} disabled={busy}>{state === 'on' ? 'Arrêter les notifications' : 'Activer les notifications'}</button>}
			{problem && <p className="err" role="alert">{problem}</p>}
		</section>
	);
}
