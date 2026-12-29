// Récupère le tracé des seules icônes utilisées : node scripts/icons.mjs
import { writeFileSync } from 'node:fs';
const names = `add_a_photo add_box arrow_back bolt chat checkroom chevron_right cleaning_services construction content_cut
block group notifications send keyboard_arrow_down home local_shipping location_on logout medical_services menu_book more_horiz package_2 person plumbing restaurant
add check dark_mode light_mode schedule payments flag search settings shield mobile storefront tune verified work`.split(/\s+/);
const icons = [];
for (const n of names) {
	let d;
	for (let i = 0; i < 4 && !d; i++) {
		const r = await fetch(`https://cdn.jsdelivr.net/npm/@material-symbols/svg-400@0.51.0/outlined/${n}.svg`, { signal: AbortSignal.timeout(15000) }).catch(() => null);
		if (r?.status === 404) break;
		d = (await r?.text().catch(() => ''))?.match(/<path d="([-\d.a-zA-Z\s,]+)"\/>/)?.[1];
	}
	if (!d) throw new Error(`Icône introuvable : ${n}`);
	icons.push(`\t${n}: '${d}'`);
}
writeFileSync('src/lib/icons.ts', `// Material Symbols (Google, licence Apache 2.0). Créé par scripts/icons.mjs.\nexport const ICONS: Record<string, string> = {\n${icons.join(',\n')}\n};\n`);
console.log(`${icons.length} icônes`);
