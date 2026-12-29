import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { addExamples, addExampleShops, examplesOn } from '../examples';
import { loadLists } from '../lists';
import * as schema from './schema';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Applique une seule fois, dans l'ordre, les fichiers SQL du dossier drizzle. */
async function migrate(run: (sql: string) => Promise<unknown>, done: () => Promise<string[]>) {
	await run('create table if not exists migrations (name text primary key, applied_at timestamptz not null default now())');
	const applied = new Set(await done());
	const dir = process.env.MIGRATIONS_DIR ?? 'drizzle';
	for (const name of readdirSync(/*turbopackIgnore: true*/ dir).filter((f) => /^[\w-]+\.sql$/.test(f)).sort()) {
		if (applied.has(name)) continue;
		await run(`begin;\n${readFileSync(join(/*turbopackIgnore: true*/ dir, name), 'utf8')}\ninsert into migrations (name) values ('${name}');\ncommit;`);
	}
}

/** Sans adresse, PostgreSQL tourne dans l'application (développement et tests). */
export async function createDb(url?: string, dataDir?: string): Promise<Db> {
	if (url) {
		const { default: postgres } = await import('postgres');
		const { drizzle } = await import('drizzle-orm/postgres-js');
		const setup = postgres(url, { max: 1, onnotice: () => {} });
		// Un verrou évite que deux serveurs démarrés ensemble créent les tables en même temps.
		await setup`select pg_advisory_lock(242)`;
		await migrate((q) => setup.unsafe(q), async () => (await setup`select name from migrations`).map((r) => r.name));
		await setup.end();
		return ready(drizzle(postgres(url), { schema }) as unknown as Db);
	}
	const { PGlite } = await import('@electric-sql/pglite');
	const { pg_trgm } = await import('@electric-sql/pglite/contrib/pg_trgm');
	const { btree_gist } = await import('@electric-sql/pglite/contrib/btree_gist');
	const { drizzle } = await import('drizzle-orm/pglite');
	if (dataDir) mkdirSync(dataDir, { recursive: true });
	const client = new PGlite({ dataDir, extensions: { pg_trgm, btree_gist } });
	await migrate((q) => client.exec(q), async () => (await client.query<{ name: string }>('select name from migrations')).rows.map((r) => r.name));
	return ready(drizzle(client, { schema }) as unknown as Db);
}
async function ready(db: Db) {
	await loadLists(db);
	return db;
}

// Next.js charge ce fichier plusieurs fois : la connexion est rangée dans globalThis pour rester unique.
const store = globalThis as unknown as { ttDb?: Promise<Db> };
export function getDb(): Promise<Db> {
	if (!process.env.DATABASE_URL && process.env.NODE_ENV === 'production' && !process.env.TT_LOCAL)
		throw new Error('DATABASE_URL est obligatoire en production.');
	return (store.ttDb ??= open().catch((e) => {
		store.ttDb = undefined;
		throw e;
	}));
}
async function open() {
	const db = await createDb(process.env.DATABASE_URL, process.env.TT_DATA === 'memory' ? undefined : 'data/pg');
	if (examplesOn()) {
		await addExamples(db);
		await addExampleShops(db);
	}
	return db;
}
