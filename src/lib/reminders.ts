/**
 * Push helpers for the daily reminder. The settings card owns the state; this
 * file only talks to the browser, so iOS keeps the permission request inside
 * the tap that asked for it.
 */

export type Support = 'ok' | 'install' | 'unsupported';

/** Why the switch cannot be used on this device, or 'ok'. */
export function pushSupport(): Support {
	if (typeof window === 'undefined') return 'unsupported';
	const ios =
		/iPad|iPhone|iPod/.test(navigator.userAgent) ||
		(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
	if (ios && (navigator as Navigator & { standalone?: boolean }).standalone !== true) return 'install';
	if (!('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in navigator)) {
		return 'unsupported';
	}
	return 'ok';
}

/** The VAPID key arrives as base64url text; the browser wants raw bytes. */
function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
	const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4))
		.replace(/-/g, '+')
		.replace(/_/g, '/');
	const raw = atob(padded);
	const bytes = new Uint8Array(new ArrayBuffer(raw.length));
	for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
	return bytes;
}

export function localTimezone(): string {
	return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

/** The app's worker, waiting until it controls the page. */
async function worker(): Promise<ServiceWorkerRegistration> {
	const existing = await navigator.serviceWorker.getRegistration();
	const registration = existing ?? (await navigator.serviceWorker.register('/sw.js'));
	if (!registration.active) await navigator.serviceWorker.ready;
	return registration;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
	if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
	const registration = await navigator.serviceWorker.getRegistration();
	return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function subscribe(publicKey: string): Promise<PushSubscription> {
	const registration = await worker();
	const existing = await registration.pushManager.getSubscription();
	if (existing) return existing;
	return registration.pushManager.subscribe({
		userVisibleOnly: true,
		applicationServerKey: keyBytes(publicKey)
	});
}

export async function unsubscribe(subscription: PushSubscription | null): Promise<void> {
	const current = subscription ?? (await currentSubscription());
	await current?.unsubscribe().catch(() => undefined);
}

export type SavedReminder = { time: string; timezone: string; endpoint: string };

/** The saved reminder and key, from the server. Null when offline. */
export async function readSaved(): Promise<{
	publicKey: string | null;
	reminder: SavedReminder | null;
} | null> {
	try {
		const response = await fetch('/api/reminders');
		if (!response.ok) return null;
		return (await response.json()) as { publicKey: string | null; reminder: SavedReminder | null };
	} catch {
		return null;
	}
}

async function save(subscription: PushSubscription, time: string, timezone: string): Promise<void> {
	try {
		await fetch('/api/reminders', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ subscription: subscription.toJSON(), time, timezone })
		});
	} catch {
		// Offline: the next start tries again.
	}
}

/**
 * One live subscription on the phone, matching the saved one. Called every time
 * the app opens with the reminder on, so a rotated or dropped subscription is
 * replaced instead of sitting there quietly.
 */
let healing: Promise<PushSubscription | null> | null = null;

export function heal(): Promise<PushSubscription | null> {
	// The start-up check and a Settings visit may ask at the same time.
	healing ??= repair().finally(() => {
		healing = null;
	});
	return healing;
}

async function repair(): Promise<PushSubscription | null> {
	if (typeof window === 'undefined' || pushSupport() !== 'ok') return null;
	if (!('Notification' in window) || Notification.permission !== 'granted') return null;
	const saved = await readSaved();
	if (!saved?.reminder) return null;
	const { time, timezone, endpoint } = saved.reminder;

	const current = await currentSubscription();
	if (current && current.endpoint === endpoint) return current;
	if (current) await current.unsubscribe().catch(() => undefined);
	if (!saved.publicKey) return null;
	const fresh = await subscribe(saved.publicKey);
	await save(fresh, time, timezone);
	return fresh;
}
