/** SITE_ESSAI=1 : installation d'essai, avec des exemples et hors des moteurs de recherche. */
export const trialSite = () => process.env.SITE_ESSAI === '1';
/**
 * CODES_A_L_ECRAN=1, seulement sur un site d'essai : sans fournisseur, le code s'affiche dans la page.
 * N'importe qui peut alors entrer avec le numéro d'un autre : l'administration reste fermée.
 */
export const screenCodes = () => trialSite() && process.env.CODES_A_L_ECRAN === '1';
