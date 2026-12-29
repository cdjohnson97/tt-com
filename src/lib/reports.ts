export const REASONS = {
	scam: "Arnaque ou demande d'argent d'avance",
	fake: 'Fausse annonce ou faux prix',
	content: 'Contenu choquant ou interdit par la loi',
	harassment: 'Insultes ou harcèlement',
	minor: 'Personne de moins de 18 ans',
	other: 'Autre raison'
} as const;
export type ReportReason = keyof typeof REASONS;
export const TARGETS = { offre: 'Offre', commerce: 'Commerce', promo: 'Prix réservé', discussion: 'Discussion', personne: 'Personne' } as const;
export type TargetType = keyof typeof TARGETS;
