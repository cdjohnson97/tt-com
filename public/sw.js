// Changer ce nom quand hors-connexion.html change.
const CACHE = 'tt-8';
const OFFLINE = '/hors-connexion.html';

self.addEventListener('install', (e) => {
	self.skipWaiting();
	// Seule la page hors connexion est prise d'avance, pour ne pas consommer de données.
	e.waitUntil(caches.open(CACHE).then((c) => c.add(OFFLINE)));
});
self.addEventListener('activate', (e) => {
	e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
});
self.addEventListener('fetch', (e) => {
	// Les pages ne sont jamais gardées : elles peuvent contenir des informations personnelles.
	if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(async () => (await caches.match(OFFLINE)) ?? Response.error()));
});

self.addEventListener('push', (e) => {
	let d;
	try { d = e.data.json(); } catch { return; }
	e.waitUntil((async () => {
		const open = await self.clients.matchAll({ type: 'window' });
		// La discussion est déjà sous les yeux : inutile de sonner.
		if (open.some((c) => c.visibilityState === 'visible' && new URL(c.url).pathname === d.href)) return;
		await self.registration.showNotification('TT.com', { body: d.text, tag: d.href, renotify: true, icon: '/icon-192.png', data: d.href });
	})());
});
self.addEventListener('notificationclick', (e) => {
	e.notification.close();
	e.waitUntil((async () => {
		const url = new URL(e.notification.data ?? '/', self.location.origin).href;
		const [tab] = await self.clients.matchAll({ type: 'window' });
		if (tab) { await tab.focus(); await tab.navigate(url); } else await self.clients.openWindow(url);
	})());
});
