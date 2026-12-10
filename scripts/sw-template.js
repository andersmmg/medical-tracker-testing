// Medical Tracker service worker. Built by scripts/build-sw.mjs: the build id
// and the file list below are written at build time, so a worker and its cache
// always belong to one build.
//
// A new worker waits until the app asks it to take over. On activate it deletes
// every cache from another build, so it can never serve an old file.

const BUILD = '__BUILD_ID__';
const VERSION = '__VERSION__';
// A generation in the name retires caches made before the scoped lookups
// below, so no older page or style sheet can answer a request.
const CACHE = 'medical-tracker-v2-' + BUILD;
const SHELL = '/';
const PRECACHE = __PRECACHE__;
// Where the worker records that a push reached this phone, for the page to read.
const ARRIVAL_CACHE = 'mt-push-arrival';
const ARRIVAL_KEY = '/__push-arrival';

async function writeArrival(entry) {
	try {
		const cache = await caches.open(ARRIVAL_CACHE);
		await cache.put(
			ARRIVAL_KEY,
			new Response(JSON.stringify(entry), { headers: { 'content-type': 'application/json' } })
		);
	} catch (error) {
		console.warn('push: could not write the arrival record', error);
	}
}

function keyBytes(base64) {
	const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4))
		.replace(/-/g, '+')
		.replace(/_/g, '/');
	const raw = atob(padded);
	const bytes = new Uint8Array(raw.length);
	for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
	return bytes;
}

/** Look only in this build's cache, never in a cache of another build. */
async function cached(path) {
	const cache = await caches.open(CACHE);
	return (await cache.match(path)) ?? null;
}

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches.open(CACHE).then((cache) =>
			Promise.all(
				PRECACHE.map((path) =>
					// One missing file must not fail the whole install.
					cache.add(new Request(path, { cache: 'reload' })).catch(() => undefined)
				)
			)
		)
	);
});

self.addEventListener('message', (event) => {
	if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
	if (event.data && event.data.type === 'VERSION') {
		event.source?.postMessage({ type: 'VERSION', version: VERSION, build: BUILD });
	}
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(
					keys
						// The arrival record outlives a build: it is a fact about the phone.
						.filter((key) => key !== CACHE && key !== ARRIVAL_CACHE)
						.map((key) => caches.delete(key))
				)
			)
			.then(() => self.clients.claim())
	);
});

// The daily reminder. The text comes from the push payload, so the server can
// change it without a new worker.
self.addEventListener('push', (event) => {
	event.waitUntil(
		(async () => {
			let data = {};
			try {
				data = event.data ? event.data.json() : {};
			} catch {
				data = { body: event.data ? event.data.text() : '' };
			}
			const title = data.title || 'Medical Tracker';
			const body = data.body || '';
			try {
				await self.registration.showNotification(title, {
					body,
					icon: '/icons/apple-touch-icon.png',
					badge: '/icons/icon-192.png',
					// One reminder at a time: a second push replaces the first.
					tag: 'mt-reminder',
					renotify: false,
					data: { url: data.url || '/' }
				});
				await writeArrival({ at: Date.now(), ok: true, title });
			} catch (error) {
				await writeArrival({ at: Date.now(), ok: false, reason: String(error) });
			}
		})()
	);
});

// A tap opens the app at the profile, or brings the open one forward.
self.addEventListener('notificationclick', (event) => {
	event.notification.close();
	const url = event.notification.data?.url || '/';
	event.waitUntil(
		(async () => {
			const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
			for (const client of windows) {
				if (new URL(client.url).origin !== self.location.origin) continue;
				await client.focus();
				if ('navigate' in client) await client.navigate(url);
				return;
			}
			await self.clients.openWindow(url);
		})()
	);
});

// The browser may rotate a subscription on its own. Save the new one, with the
// time the server already holds, so the daily push keeps a live address.
self.addEventListener('pushsubscriptionchange', (event) => {
	event.waitUntil(
		(async () => {
			try {
				const response = await fetch('/api/reminders', { credentials: 'include' });
				if (!response.ok) return;
				const data = await response.json();
				if (!data?.publicKey || !data?.reminder) return;
				const subscription =
					event.newSubscription ??
					(await self.registration.pushManager.subscribe({
						userVisibleOnly: true,
						applicationServerKey: keyBytes(data.publicKey)
					}));
				await fetch('/api/reminders', {
					method: 'POST',
					credentials: 'include',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({
						subscription: subscription.toJSON(),
						time: data.reminder.time,
						timezone: data.reminder.timezone
					})
				});
			} catch (error) {
				console.warn('push: could not renew the subscription', error);
			}
		})()
	);
});

self.addEventListener('fetch', (event) => {
	const request = event.request;
	if (request.method !== 'GET') return;

	const url = new URL(request.url);
	if (url.origin !== self.location.origin) return;
	if (url.pathname.startsWith('/jazz') || url.pathname.startsWith('/api/')) return;
	if (url.pathname === '/version.json' || url.pathname === '/sw.js') return;

	// Pages: network first, then the cached shell. The app is a client-side
	// shell, so one cached page can open every route offline.
	if (request.mode === 'navigate') {
		event.respondWith(
			fetch(request)
				.then(async (response) => {
					// Keep only the root page as the shell: its asset paths are absolute,
					// so one cached page opens any route offline.
					const type = response.headers.get('content-type') ?? '';
					if (response.ok && type.includes('text/html') && url.pathname === '/') {
						const copy = response.clone();
						void caches.open(CACHE).then((cache) => cache.put(SHELL, copy));
					}
					// A 5xx can be a proxy or a deploying server, not a missing page.
					// The cached shell still opens the app, so use it.
					if (!response.ok && response.status >= 500) {
						const shell = await cached(SHELL);
						if (shell) return shell;
					}
					return response;
				})
				.catch(async () => {
					const shell = (await cached(SHELL)) ?? (await cached(request));
					return shell ?? Response.error();
				})
		);
		return;
	}

	// Build output, icons and the manifest: this build's cache first, then network.
	if (
		url.pathname.startsWith('/_app/') ||
		url.pathname.startsWith('/icons/') ||
		url.pathname === '/manifest.webmanifest'
	) {
		event.respondWith(
			cached(request).then((hit) => {
				if (hit) return hit;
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
