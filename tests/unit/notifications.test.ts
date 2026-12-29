import { createECDH, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../../src/lib/server/db';
import { deliver, pushKeys } from '../../src/lib/server/push';

// Ici, la vraie bibliothèque d'envoi est utilisée : rien ne la remplace.
const store = globalThis as { ttPush?: unknown };
const home = process.cwd();
let dir: string;
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'tt-'));
	process.chdir(dir);
	for (const k of ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT']) vi.stubEnv(k, undefined);
	delete store.ttPush;
});
afterEach(() => {
	process.chdir(home);
	rmSync(dir, { recursive: true });
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
	delete store.ttPush;
});

describe('notifications sur téléphone', () => {
	it('crée ses clés d’essai une fois, puis les relit', () => {
		const first = pushKeys()!;
		expect(first.publicKey).toMatch(/^[\w-]{87}$/);
		delete store.ttPush;
		expect(pushKeys()).toEqual(first);
	});
	it('signe, chiffre et part vraiment vers l’adresse du téléphone', async () => {
		const phone = createECDH('prime256v1');
		const sub = { id: 's', userId: 'grace', endpoint: 'https://127.0.0.1:1/x', p256dh: phone.generateKeys('base64url'), auth: randomBytes(16).toString('base64url') };
		const db = { select: () => ({ from: () => ({ where: async () => [sub] }) }) } as unknown as Db;
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		await deliver(db, [{ userId: 'grace', kind: 'promo_cancelled', data: { title: 'Coupe' } }]);
		// Personne n'écoute à cette adresse : seule la connexion doit échouer, pas la préparation.
		expect(log).toHaveBeenCalledTimes(1);
		expect(log.mock.calls[0].join(' ')).toContain('ECONNREFUSED');
	});
});
