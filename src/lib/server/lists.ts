import { asc, eq, sql } from 'drizzle-orm';
import type { Category, CategoryKind, Lists } from '../catalog';
import { normalizeText } from '../text';
import { ICONS } from '../icons';
import { guard, log } from './admin-log';
import type { Db } from './db';
import { businesses, categories, cities, districts, offers } from './db/schema';
import { Refused } from './refused';

/** Les listes changent rarement et servent partout : on les garde en mémoire, relues à chaque changement et chaque heure. */
const store = globalThis as unknown as { ttLists?: Lists };
export async function loadLists(db: Db) {
	const [c, d, k] = await Promise.all([
		db.select().from(cities).orderBy(asc(cities.position), asc(cities.name)),
		db.select().from(districts).orderBy(asc(districts.position), asc(districts.name)),
		db.select().from(categories).orderBy(asc(categories.position), asc(categories.label))
	]);
	store.ttLists = { cities: c.map(({ name, active }) => ({ name, active, districts: d.filter((x) => x.city === name).map((x) => x.name) })), categories: k };
}
export function lists(): Lists {
	if (!store.ttLists) throw new Error('Les listes ne sont pas encore chargées.');
	return store.ttLists;
}
/** Ce que les formulaires du téléphone doivent connaître. */
export const publicLists = (): Lists => ({ cities: lists().cities, categories: lists().categories.map((c) => ({ ...c, words: '' })) });

// Une ville ou une catégorie masquée reste reconnue : les annonces qui l'utilisent gardent leur nom.
export const isCity = (name: string) => lists().cities.some((c) => c.name === name);
export const defaultCity = () => lists().cities.find((c) => c.active)!.name;
export const categoriesOf = (kind: CategoryKind) => lists().categories.filter((c) => c.kind === kind && c.active);
export const categoryBySlug = (slug: string): Category | undefined => lists().categories.find((c) => c.slug === slug && c.kind !== 'business');
export const businessCategory = (slug: string): Category | undefined => lists().categories.find((c) => c.slug === slug && c.kind === 'business');

const line = (v: unknown) => String(v ?? '').trim().replace(/\s+/g, ' ');
const named = (v: unknown, what: string) => {
	const s = line(v);
	if (s.length < 2 || s.length > 40 || !/\p{L}/u.test(s) || s.includes('|')) throw new Refused(`${what} : entre 2 et 40 lettres.`);
	return s;
};
const readDistricts = (raw: unknown) => {
	const seen = new Map<string, string>();
	for (const l of String(raw ?? '').split('\n').map(line).filter(Boolean)) seen.set(normalizeText(l), named(l, 'Quartier'));
	if (seen.size > 100) throw new Refused('100 quartiers au maximum par ville.');
	return [...seen.values()];
};

async function edit(db: Db, adminId: string, action: string, table: string, id: string, details: Record<string, unknown>, now: Date, work: (tx: Db) => Promise<void>) {
	await db.transaction(async (tx) => {
		await guard(tx, adminId);
		// Un seul changement de liste à la fois : on ne peut pas masquer les deux dernières villes ensemble.
		await tx.execute(sql`select pg_advisory_xact_lock(243)`);
		await work(tx);
		await log(tx, adminId, action, table, id, details, now);
	});
	await loadLists(db);
}
const setDistricts = async (tx: Db, city: string, names: string[]) => {
	await tx.delete(districts).where(eq(districts.city, city));
	if (names.length) await tx.insert(districts).values(names.map((name, i) => ({ city, name, position: i + 1 })));
};
export async function addCity(db: Db, adminId: string, form: FormData, now = new Date()) {
	const name = named(form.get('nom'), 'Nom de la ville'), names = readDistricts(form.get('quartiers'));
	await edit(db, adminId, 'ville ajoutée', 'cities', name, { nom: name, quartiers: names.length }, now, async (tx) => {
		const all = await tx.select().from(cities);
		if (all.some((c) => normalizeText(c.name) === normalizeText(name))) throw new Refused('Cette ville existe déjà.');
		await tx.insert(cities).values({ name, position: Math.max(...all.map((c) => c.position)) + 1 });
		await setDistricts(tx, name, names);
	});
}
export async function editCity(db: Db, adminId: string, form: FormData, now = new Date()) {
	const name = line(form.get('ville')), active = form.get('visible') === 'on', names = readDistricts(form.get('quartiers'));
	await edit(db, adminId, 'ville modifiée', 'cities', name, { nom: name, visible: active, quartiers: names.length }, now, async (tx) => {
		const all = await tx.select().from(cities);
		if (!all.some((c) => c.name === name)) throw new Refused("Cette ville n'existe pas.");
		if (!active && !all.some((c) => c.active && c.name !== name)) throw new Refused('Gardez au moins une ville visible.');
		await tx.update(cities).set({ active }).where(eq(cities.name, name));
		await setDistricts(tx, name, names);
	});
}
function readCategory(form: FormData) {
	const label = named(form.get('nom'), 'Nom de la catégorie'), icon = line(form.get('dessin')), words = normalizeText(String(form.get('mots') ?? '')).slice(0, 200);
	if (!Object.hasOwn(ICONS, icon)) throw new Refused('Choisissez un dessin.');
	return { label, icon, words };
}
export async function addCategory(db: Db, adminId: string, form: FormData, now = new Date()) {
	const value = readCategory(form), kind = String(form.get('genre')) as CategoryKind;
	if (!['service', 'job', 'business'].includes(kind)) throw new Refused('Choisissez le genre de catégorie.');
	const slug = normalizeText(value.label).replace(/ /g, '-');
	await edit(db, adminId, 'catégorie ajoutée', 'categories', slug, { nom: value.label, genre: kind }, now, async (tx) => {
		const all = await tx.select().from(categories);
		if (all.some((c) => c.slug === slug || (c.kind === kind && normalizeText(c.label) === normalizeText(value.label)))) throw new Refused('Cette catégorie existe déjà.');
		// Juste avant « Autre », qui reste à la fin.
		await tx.insert(categories).values({ ...value, slug, kind, position: Math.max(0, ...all.filter((c) => c.kind === kind && c.position < 1000).map((c) => c.position)) + 1 });
	});
}
export async function editCategory(db: Db, adminId: string, form: FormData, now = new Date()) {
	const value = readCategory(form), slug = line(form.get('categorie')), active = form.get('visible') === 'on';
	await edit(db, adminId, 'catégorie modifiée', 'categories', slug, { nom: value.label, visible: active }, now, async (tx) => {
		const all = await tx.select().from(categories);
		const old = all.find((c) => c.slug === slug);
		if (!old) throw new Refused("Cette catégorie n'existe pas.");
		if (!active && !all.some((c) => c.active && c.kind === old.kind && c.slug !== slug)) throw new Refused('Gardez au moins une catégorie visible de ce genre.');
		await tx.update(categories).set({ ...value, short: old.label === value.label ? old.short : null, active }).where(eq(categories.slug, slug));
		// Les annonces déjà publiées se trouvent aussi avec les nouveaux mots.
		const extra = normalizeText(`${value.label} ${value.words}`).split(' ').filter((w) => !normalizeText(`${old.label} ${old.words}`).split(' ').includes(w)).join(' ');
		if (!extra) return;
		const table = old.kind === 'business' ? businesses : offers;
		await tx.update(table).set({ searchText: sql`${table.searchText} || ${` ${extra}`}` }).where(eq(table.category, slug));
	});
}
