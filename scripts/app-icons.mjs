// À partir de public/logo.svg, crée les icônes PNG et le logo animé : node scripts/app-icons.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
const logo = readFileSync('public/logo.svg', 'utf8').trim();
/** Le logo centré sur un carré blanc. `part` : place prise par le logo ; `round` : coins arrondis. */
async function icon(file, size, part, round = 0) {
	const inner = Math.round(size * part), edge = Math.round((size - inner) / 2);
	const back = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="100%" height="100%" rx="${size * round}" fill="#fff"/></svg>`);
	await sharp(back).composite([{ input: await sharp(Buffer.from(logo), { density: 300 }).resize(inner).png().toBuffer(), left: edge, top: edge }]).png({ palette: true }).toFile(`public/${file}`);
}
await icon('icon-192.png', 192, 0.8, 0.18);
await icon('icon-512.png', 512, 0.8, 0.18);
// Android découpe cette icône en rond ou en carré : le logo reste dans la zone toujours visible.
await icon('icon-maskable.png', 512, 0.56);
await icon('icon-apple.png', 180, 0.76);
writeFileSync('src/lib/logo.ts', `// Créé par scripts/app-icons.mjs à partir de public/logo.svg.\nexport const LOGO = ${JSON.stringify(logo)};\n`);
// Sur fond sombre, les bleus foncés du logo deviendraient invisibles : on les éclaircit, le jaune ne change pas.
const LIGHT = { '#002562': '#4f97e6', '#004c9b': '#7db8f7', '#0060b5': '#a3cfff', '#002c6c': '#5a9fea', '#0061b6': '#a3cfff', '#0060b4': '#a3cfff', '#003272': '#5a9fea', '#0062b8': '#a3cfff', '#002561': '#4f97e6', '#004a93': '#7db8f7', '#002a63': '#5a9fea' };
writeFileSync('public/logo-sombre.svg', logo.replace(/#[0-9a-f]{6}/g, (c) => LIGHT[c] ?? c));
// Application Android : le logo reste dans le rond central, toujours visible.
for (const [from, to] of [['logo.svg', 'logo'], ['logo-sombre.svg', 'logo_sombre']]) {
	const art = await sharp(readFileSync(`public/${from}`), { density: 300 }).resize(238).png().toBuffer();
	await sharp({ create: { width: 432, height: 432, channels: 4, background: '#0000' } }).composite([{ input: art, left: 97, top: 97 }]).png().toFile(`android/app/src/main/res/drawable-nodpi/${to}.png`);
}
