// L'application Android ouvre le site : une seule version à entretenir. Voir « pnpm android » dans le README.
const url = process.env.TT_APP_URL;
if (!url) throw new Error("Indiquez l'adresse du site dans TT_APP_URL, par exemple https://tt.example");

/** @type {import('@capacitor/cli').CapacitorConfig} */
const config = {
	appId: 'cg.ttcom.app',
	appName: 'TT.com',
	webDir: 'mobile/dist',
	// Le site reconnaît l'application : elle joue déjà l'animation du logo.
	appendUserAgent: 'TTcomApp',
	backgroundColor: '#f3f7fd',
	// Sans https (essai sur le Wi-Fi), Android demande une autorisation explicite.
	server: { url, cleartext: url.startsWith('http://'), errorPath: 'index.html' },
	plugins: { SystemBars: { insetsHandling: 'native' } }
};
export default config;
