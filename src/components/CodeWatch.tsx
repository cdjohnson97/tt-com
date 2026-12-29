'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
const EVERY = 4000, LIFE = 10 * 60_000;
/** Pendant que le client montre son QR code, retire celui-ci de l'écran dès que le commerce l'a scanné. */
export function CodeWatch({ ready }: { ready: string }) {
	const router = useRouter();
	useEffect(() => {
		const start = Date.now();
		// Page cachée ou oubliée ouverte : on ne demande plus rien, pour économiser les données.
		const look = async () => {
			if (document.visibilityState !== 'visible' || Date.now() - start > LIFE) return;
			const r = await fetch('/profil/codes/etat', { cache: 'no-store' }).catch(() => null);
			if (r?.ok && (await r.text()) !== ready) router.refresh();
		};
		const timer = setInterval(() => void look(), EVERY);
		return () => clearInterval(timer);
	}, [ready, router]);
	return null;
}
