import type { MetadataRoute } from 'next';
/** La version d'essai (SITE_ESSAI=1) reste hors des moteurs de recherche. */
export const dynamic = 'force-dynamic';
export default function robots(): MetadataRoute.Robots {
	return { rules: { userAgent: '*', disallow: process.env.SITE_ESSAI === '1' ? '/' : ['/admin', '/profil', '/messages', '/connexion', '/signaler'] } };
}
