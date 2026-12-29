'use client';
import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

type Values = { messages: number; avis: number };
const Context = createContext<Values>({ messages: 0, avis: 0 });

/** Tient à jour les pastilles : à chaque page, au retour dans l'application, puis chaque minute. */
export function Counts({ initial, signedIn, children }: { initial: Values; signedIn: boolean; children: ReactNode }) {
	const [values, setValues] = useState(initial);
	const path = usePathname();
	useEffect(() => {
		if (!signedIn) {
			setValues({ messages: 0, avis: 0 });
			try { localStorage.removeItem('tt-codes'); } catch { /* stockage refusé */ }
			return;
		}
		let gone = false;
		const load = async () => {
			if (document.visibilityState !== 'visible') return;
			const r = await fetch('/compteurs').catch(() => null);
			if (r?.ok && !gone) setValues(await r.json());
		};
		void load();
		const timer = setInterval(load, 60_000);
		document.addEventListener('visibilitychange', load);
		return () => { gone = true; clearInterval(timer); document.removeEventListener('visibilitychange', load); };
	}, [path, signedIn]);
	return <Context value={values}>{children}</Context>;
}
export function Badge({ of }: { of: keyof Values }) {
	const n = useContext(Context)[of];
	return n > 0 ? <span className="badge">{n > 9 ? '9+' : n}<span className="sr"> {n > 1 ? 'non lus' : 'non lu'}</span></span> : null;
}
