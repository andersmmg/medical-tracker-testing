// Medical Tracker service worker.
// Caches the app shell and its hashed assets so a repeat open works offline.
// Jazz sync (/jazz) and auth (/api/auth) always go to the network.

const CACHE = 'medical-tracker-shell-v2';
const SHELL = '/';
const PRECACHE = [SHELL, '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-192.png'];

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((cache) => cache.addAll(PRECACHE))
			.catch(() => undefined)
			.then(() => self.skipWaiting())
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
			.then(() => self.clients.claim())
	);
});

self.addEventListener('fetch', (event) => {
	const request = event.request;
	if (request.method !== 'GET') return;

	const url = new URL(request.url);
	if (url.origin !== self.location.origin) return;
	if (url.pathname.startsWith('/jazz') || url.pathname.startsWith('/api/auth')) return;

	// Pages: network first, then the cached shell. The app is a client-side shell,
	// so one cached page serves every route.
	if (request.mode === 'navigate') {
		event.respondWith(
			fetch(request)
				.then((response) => {
					// Keep only the root page as the shell: its asset paths are absolute,
					// so one cached page can open any route offline. A deep-link fallback
					// uses relative paths and would replace it with a broken shell.
					const type = response.headers.get('content-type') ?? '';
					if (response.ok && type.includes('text/html') && url.pathname === '/') {
						const copy = response.clone();
						void caches.open(CACHE).then((cache) => cache.put(SHELL, copy));
					}
					return response;
				})
				.catch(async () => {
					const cached = (await caches.match(SHELL)) ?? (await caches.match(request));
					return cached ?? Response.error();
				})
		);
		return;
	}

	// Build output, icons and the manifest: cache first, then network.
	if (
		url.pathname.startsWith('/_app/') ||
		url.pathname.startsWith('/icons/') ||
		url.pathname === '/manifest.webmanifest'
	) {
		event.respondWith(
			caches.match(request).then((cached) => {
				if (cached) return cached;
				return fetch(request).then((response) => {
					if (response.ok) {
						const copy = response.clone();
						void caches.open(CACHE).then((cache) => cache.put(request, copy));
					}
					return response;
				});
			})
		);
	}
});
