const NBSP = '\u00a0';

export function formatPrice(n: number): string {
	return `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP)}${NBSP}FCFA`;
}

export function formatPlace(city: string, district: string): string {
	return district ? `${city} · ${district}` : city;
}

// Le Congo est à UTC+1 toute l'année : on compare les jours à cette heure, où que tourne le serveur.
const congoDay = (d: Date) => Math.floor((d.getTime() + 3_600_000) / 86_400_000);

/** Jour au Congo, sous la forme 2026-12-24. */
export const congoDate = (d: Date) => new Date(d.getTime() + 3_600_000).toISOString().slice(0, 10);

export function timeAgo(d: Date, now: Date = new Date()): string {
	const minutes = Math.floor((now.getTime() - d.getTime()) / 60_000);
	if (minutes < 1) return "À l'instant";
	if (minutes < 60) return `Il y a ${minutes} min`;
	const days = congoDay(now) - congoDay(d);
	if (days === 0) return `Il y a ${Math.floor(minutes / 60)} h`;
	if (days === 1) return 'Hier';
	if (days < 7) return `Il y a ${days} jours`;
	return new Intl.DateTimeFormat('fr-FR', {
		day: 'numeric',
		month: 'short',
		timeZone: 'Africa/Brazzaville'
	}).format(d);
}

const long = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Africa/Brazzaville' });
export const longDay = (d: Date) => long.format(d);

const time = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Brazzaville' });
export const clock = (d: Date) => time.format(d);
export function dayLabel(d: Date, now: Date = new Date()): string {
	const days = congoDay(now) - congoDay(d);
	if (days <= 0) return "Aujourd'hui";
	if (days === 1) return 'Hier';
	return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Africa/Brazzaville' }).format(d);
}
