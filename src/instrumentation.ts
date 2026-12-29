/** Au démarrage du serveur, puis chaque heure : rappels d'offres bientôt expirées et ménage. */
export async function register() {
	if (process.env.NEXT_RUNTIME !== 'nodejs') return;
	const { getDb } = await import('./lib/server/db');
	const { loadLists } = await import('./lib/server/lists');
	const { sweep } = await import('./lib/server/notices');
	const { deliver } = await import('./lib/server/push');
	const run = async () => {
		try {
			const db = await getDb();
			await loadLists(db);
			await deliver(db, await sweep(db));
		} catch (e) {
			console.error('Passage régulier impossible', (e as Error).message);
		}
	};
	void run();
	setInterval(run, 3_600_000).unref();
}
