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
