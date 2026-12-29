import type { NextConfig } from 'next';
import { networkInterfaces } from 'node:os';

// Pour essayer le site depuis un téléphone sur le même Wi-Fi (développement seulement).
const here = Object.values(networkInterfaces()).flatMap((a) => a ?? []).filter((a) => a.family === 'IPv4' && !a.internal).map((a) => a.address);

const config: NextConfig = {
	serverExternalPackages: ['@electric-sql/pglite', 'postgres', 'sharp', 'web-push'],
	poweredByHeader: false,
	// La pastille de développement couvrait « Accueil » sur téléphone.
	devIndicators: false,
	allowedDevOrigins: here,
	experimental: {
		authInterrupts: true,
		serverActions: { bodySizeLimit: '9mb' }
	},
	headers: async () => [
		{
			source: '/:path*',
			headers: [
				{ key: 'Strict-Transport-Security', value: 'max-age=31536000' },
				{ key: 'X-Frame-Options', value: 'DENY' },
				{ key: 'X-Content-Type-Options', value: 'nosniff' },
				{ key: 'Referrer-Policy', value: 'same-origin' }
			]
		},
		{ source: '/tt-com.apk', headers: [{ key: 'Content-Type', value: 'application/vnd.android.package-archive' }, { key: 'Cache-Control', value: 'no-cache' }] },
		{ source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }
	]
};
export default config;
