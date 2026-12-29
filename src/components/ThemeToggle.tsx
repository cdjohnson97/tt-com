'use client';
import { useSyncExternalStore, type ReactNode } from 'react';
const isDark = () => document.documentElement.dataset.theme === 'dark';
const watch = (changed: () => void) => {
	const o = new MutationObserver(changed);
	o.observe(document.documentElement, { attributeFilter: ['data-theme'] });
	return () => o.disconnect();
};
/** Lune ou soleil. Avec un texte, c'est un bouton large (page Profil). */
export function ThemeToggle({ moon, sun, text }: { moon: ReactNode; sun: ReactNode; text?: string }) {
	const dark = useSyncExternalStore(watch, isDark, () => false);
	function flip() {
		const next = dark ? 'light' : 'dark';
		document.documentElement.dataset.theme = next;
		try { localStorage.setItem('tt-theme', next); } catch { /* stockage refusé : le choix vaut pour cette visite */ }
	}
	return <button type="button" role="switch" aria-checked={dark} aria-label="Thème sombre" className={text ? 'btn full' : 'theme round'} onClick={flip}><span className={text ? 'theme row' : ''}><span className="moon">{moon}</span><span className="sun">{sun}</span></span>{text}</button>;
}
