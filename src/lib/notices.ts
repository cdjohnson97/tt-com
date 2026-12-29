/** « message » part seulement vers le téléphone : dans l'application, la page Messages a son propre compteur. */
export type NoticeKind = 'message' | 'applied' | 'chosen' | 'rejected' | 'withdrawn' | 'reopened' | 'unchosen' | 'changed' | 'expiring' | 'approved' | 'refused' | 'removed' | 'promo_cancelled' | 'offer_removed' | 'report_done' | 'codes_alert';
export type NoticeData = { offerId?: string; conversationId?: string; title?: string; name?: string; until?: string; reason?: string };
export type Notice = { userId: string; kind: NoticeKind; data: NoticeData };

export function noticeText({ kind, data: d }: Pick<Notice, 'kind' | 'data'>): { text: string; href: string } {
	const talk = `/messages/${d.conversationId}`;
	switch (kind) {
		case 'message': return { text: `${d.name} vous a écrit`, href: talk };
		case 'applied': return { text: `${d.name} a postulé à « ${d.title} »`, href: `/offres/${d.offerId}/candidats` };
		case 'withdrawn': return { text: `${d.name} retire sa candidature à « ${d.title} »`, href: `/offres/${d.offerId}/candidats` };
		case 'chosen': return { text: `Votre candidature est retenue pour « ${d.title} »`, href: talk };
		case 'rejected': return { text: `Votre candidature n'est pas retenue pour « ${d.title} »`, href: '/profil/candidatures' };
		case 'reopened': return { text: `« ${d.title} » est de nouveau ouverte. Votre candidature compte toujours`, href: `/offres/${d.offerId}` };
		case 'unchosen': return { text: `« ${d.title} » a été rouverte. Votre candidature n'est plus retenue`, href: '/profil/candidatures' };
		case 'changed': return { text: `Le prix, le lieu ou la durée a changé pour « ${d.title} »`, href: `/offres/${d.offerId}` };
		case 'expiring': return { text: `Votre offre « ${d.title} » expire bientôt`, href: '/profil/offres' };
		case 'approved': return { text: `La fiche « ${d.title} » est validée. Tout le monde peut la voir`, href: '/mon-commerce' };
		case 'refused': return { text: `La fiche « ${d.title} » doit être corrigée`, href: '/mon-commerce' };
		case 'removed': return { text: `La fiche « ${d.title} » a été retirée par TT.com`, href: '/mon-commerce' };
		case 'promo_cancelled': return { text: `Votre code pour « ${d.title} » est annulé, la promo a été retirée`, href: '/profil/codes' };
		case 'offer_removed': return { text: `Votre offre « ${d.title} » a été retirée par TT.com. Raison : ${d.reason}`, href: '/regles' };
		case 'report_done': return { text: `Votre signalement sur « ${d.title} » a été examiné. Merci de votre aide`, href: '/regles' };
		case 'codes_alert': return { text: `Beaucoup de codes de connexion envoyés en 24 heures : ${d.title}`, href: '/admin' };
	}
}
