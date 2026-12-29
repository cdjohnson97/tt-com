// Construit l'application Android d'essai : TT_APP_URL=https://… pnpm android
// Sans TT_APP_URL, elle ouvre le site de cet ordinateur, joignable seulement sur le même Wi-Fi.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';

const local = Object.values(networkInterfaces()).flat().find((a) => a.family === 'IPv4' && !a.internal && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(a.address))?.address;
const url = process.env.TT_APP_URL || (local && `http://${local}:5180`);
if (!url || !URL.canParse(url)) throw new Error("Indiquez l'adresse du site dans TT_APP_URL.");

const studio = 'C:/Program Files/Android/Android Studio/jbr';
const env = { ...process.env, TT_APP_URL: url };
env.ANDROID_HOME ||= process.platform === 'win32' ? join(process.env.LOCALAPPDATA, 'Android/Sdk') : join(homedir(), 'Android/Sdk');
if (existsSync(studio)) env.JAVA_HOME = studio;

mkdirSync('mobile/dist', { recursive: true });
const trial = !url.startsWith('https://');
const fill = (name, values) => writeFileSync(`mobile/dist/${name}`, readFileSync(`mobile/www/${name}`, 'utf8').replace(/__([A-Z_]+)__/g, (_, key) => values[key]));
fill('index.html', {
	SITE: new URL(url).href,
	HELP: trial ? "Cette version d'essai marche seulement sur le même Wi-Fi que l'ordinateur où tourne le site. Vérifiez le Wi-Fi de ce téléphone, puis réessayez." : 'Vérifiez votre connexion internet, puis réessayez.'
});
const css = readFileSync('src/app/globals.css', 'utf8');
const accents = [...css.matchAll(/--accent: ([^;]+);/g)].map((m) => m[1]);
const animation = css.match(/\.splash \{ display: none; \}[\s\S]*?@keyframes splash-fin .*/)?.[0];
if (!animation || accents.length !== 2) throw new Error("L'animation du logo a changé dans globals.css : adaptez scripts/android.mjs.");
fill('lancement.html', { CSS: animation, ACCENT: accents[0], ACCENT_DARK: accents[1], LOGO: (await import('../src/lib/logo.ts')).LOGO });
copyFileSync('src/fonts/archivo-titre.woff2', 'mobile/dist/archivo-titre.woff2');
execFileSync(process.execPath, ['node_modules/@capacitor/cli/bin/capacitor', 'sync', 'android'], { env, stdio: 'inherit' });
const gradle = process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew';
execFileSync(gradle, ['assembleDebug', '--console=plain'], { cwd: 'android', env, stdio: 'inherit', shell: process.platform === 'win32' });
copyFileSync('android/app/build/outputs/apk/debug/app-debug.apk', 'TT.com-essai.apk');
// Celle que le site propose sur /application.
if (!trial) copyFileSync('TT.com-essai.apk', 'public/tt-com.apk');
console.log(`\n${resolve('TT.com-essai.apk')}\nouvre ${url}`);
