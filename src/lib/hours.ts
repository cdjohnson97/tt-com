/** Un créneau tel qu'il est enregistré : jour 1 = lundi, heures « 08:00 » ou « 24:00 ». */
export type Slot = { weekday: number; opens: string; closes: string };
/** Les horaires d'un jour tels qu'on les écrit : une fermeture avant l'ouverture veut dire « après minuit ». */
export type Day = { opens: string; closes: string } | null;
export const WEEKDAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const next = (weekday: number) => (weekday % 7) + 1;

/** Lit les sept jours du formulaire. Rend null si une heure manque ou n'existe pas. */
export function readWeek(form: FormData): Day[] | null {
	const week: Day[] = [];
	for (let d = 1; d <= 7; d++) {
		const opens = String(form.get(`ouvre${d}`) ?? ''), closes = String(form.get(`ferme${d}`) ?? '');
		if (!opens && !closes) week.push(null);
		else if (TIME.test(opens) && TIME.test(closes)) week.push({ opens, closes });
		else return null;
	}
	return week;
}
/** Ouvrir et fermer à la même heure veut dire « jour et nuit ». */
export function toSlots(week: Day[]): Slot[] {
	return week.flatMap((d, i): Slot[] => {
		if (!d) return [];
		const weekday = i + 1;
		if (d.opens === d.closes) return [{ weekday, opens: '00:00', closes: '24:00' }];
		if (d.opens < d.closes) return [{ weekday, ...d }];
		return [{ weekday, opens: d.opens, closes: '24:00' }, ...(d.closes > '00:00' ? [{ weekday: next(weekday), opens: '00:00', closes: d.closes }] : [])];
	});
}
/** Retrouve les horaires écrits : la fin de nuit est rattachée à la veille. */
export function toWeek(slots: Slot[]): Day[] {
	const cut = slots.map((s) => ({ ...s, opens: s.opens.slice(0, 5), closes: s.closes.slice(0, 5) }));
	const evening = (d: number) => cut.find((s) => s.weekday === d && s.closes === '24:00' && s.opens !== '00:00');
	const night = (d: number) => cut.find((s) => s.weekday === d && s.opens === '00:00' && s.closes !== '24:00');
	return WEEKDAYS.map((_, i) => {
		const d = i + 1, late = evening(d), before = evening(d === 1 ? 7 : d - 1);
		if (late) return { opens: late.opens, closes: night(next(d))?.closes ?? '00:00' };
		const s = cut.find((x) => x.weekday === d && !(before && x === night(d)));
		if (!s) return null;
		return s.closes === '24:00' ? { opens: '00:00', closes: '00:00' } : { opens: s.opens, closes: s.closes };
	});
}
export const dayText = (d: Day) => (!d ? 'Fermé' : d.opens === d.closes ? 'Jour et nuit' : `${d.opens} à ${d.closes}`);
export function isOpen(slots: Slot[], now = new Date()): boolean {
	const congo = new Date(now.getTime() + 3_600_000);
	const weekday = congo.getUTCDay() || 7, time = congo.toISOString().slice(11, 16);
	return slots.some((s) => s.weekday === weekday && s.opens.slice(0, 5) <= time && time < s.closes.slice(0, 5));
}
