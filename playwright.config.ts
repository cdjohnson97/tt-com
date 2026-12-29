import { defineConfig } from '@playwright/test';
import { generateVAPIDKeys } from 'web-push';
// Des clés d'essai, pour que la page des notifications soit complète comme en ligne.
const keys = generateVAPIDKeys();
export default defineConfig({
	testDir: 'tests/e2e',
	timeout: 60_000,
	// Chaque test a son numéro et sa ville : ils peuvent tourner ensemble.
	fullyParallel: true,
	workers: 3,
	// TT_THEME=dark : refait tous les parcours en thème sombre.
	// TT_CHROMIUM : chemin d'un Chromium déjà installé, pour ne pas en télécharger un autre.
	use: { colorScheme: process.env.TT_THEME === 'dark' ? 'dark' : 'light', contextOptions: { reducedMotion: 'reduce' }, launchOptions: { executablePath: process.env.TT_CHROMIUM || undefined }, actionTimeout: 15_000, baseURL: 'http://localhost:4173', viewport: { width: 360, height: 740 }, locale: 'fr-FR', hasTouch: true, isMobile: true },
	webServer: {
		command: 'node node_modules/next/dist/bin/next start -p 4173',
		// L'accueil lit la base : les tests commencent une fois qu'elle est ouverte.
		url: 'http://localhost:4173/',
		stdout: 'pipe',
		env: { TT_LOCAL: '1', TT_SMS_FILE: 'test-results/sms.txt', TT_DATA: 'memory', ADMIN_PHONES: '06 822 00 01, 06 833 00 01', UPLOADS_DIR: 'test-results/uploads', VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey, VAPID_SUBJECT: 'mailto:essai@example.com' }
	}
});
