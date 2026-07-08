/// <reference types="@sveltejs/kit" />
/// <reference lib="webworker" />
// Offline shell: precache the built app, serve assets cache-first, pages
// network-first with cached fallback. NEVER touches /api or audio — the
// sync layer owns those and handles retries itself.
const sw = self as unknown as ServiceWorkerGlobalScope;

import { build, files, version } from '$service-worker';

const CACHE = `ft-${version}`;
const ASSETS = [...build, ...files, '/'];

sw.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((cache) => cache.addAll(ASSETS))
			.then(() => sw.skipWaiting())
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
			.then(() => sw.clients.claim())
	);
});

sw.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET') return;
	const url = new URL(request.url);
	if (url.origin !== location.origin) return; // blob-store audio etc.
	if (url.pathname.startsWith('/api/')) return;

	// Precached build assets: cache-first.
	if (build.includes(url.pathname) || files.includes(url.pathname)) {
		event.respondWith(
			caches.open(CACHE).then(async (cache) => (await cache.match(url.pathname)) ?? fetch(request))
		);
		return;
	}

	// Page navigations: network-first, fall back to the cached shell so the
	// installed app still opens with no connection.
	if (request.mode === 'navigate') {
		event.respondWith(
			(async () => {
				const cache = await caches.open(CACHE);
				try {
					const fresh = await fetch(request);
					if (fresh.ok && url.pathname === '/') cache.put('/', fresh.clone());
					return fresh;
				} catch {
					return (
						(await cache.match(url.pathname)) ??
						(await cache.match('/')) ??
						new Response('Offline', { status: 503 })
					);
				}
			})()
		);
	}
});
