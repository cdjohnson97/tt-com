export type CategoryKind = 'service' | 'job' | 'business';
/** « words » : ce que les gens tapent pour trouver cette catégorie. */
export type Category = { slug: string; label: string; short: string | null; icon: string; kind: CategoryKind; words: string; active: boolean };
export type City = { name: string; active: boolean; districts: string[] };
/** Villes et catégories, modifiables dans l'administration (tables cities, districts et categories). */
export type Lists = { cities: City[]; categories: Category[] };

/** Chercher ce service montre aussi ce genre de commerce. */
export const SERVICE_TO_BUSINESS: Record<string, string> = { coiffure: 'salon' };

export const DURATIONS = {
	hours: '1 à 2 heures',
	half_day: 'Demi-journée',
	day: 'Journée',
	several_days: 'Plusieurs jours',
	cdi: 'Poste CDI'
} as const;
export type Duration = keyof typeof DURATIONS;

export const PRICE_UNITS = { mission: 'la mission', hour: 'par heure', day: 'par jour', month: 'par mois' } as const;
export type PriceUnit = keyof typeof PRICE_UNITS;

export type OfferType = 'request' | 'service';
