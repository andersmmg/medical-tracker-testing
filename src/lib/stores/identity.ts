import { browser } from '$app/environment';

const KEY = 'mt.identity.v1';

export type SavedIdentity = { accountId: string; name: string; email: string };

/**
 * Who is signed in, kept on the device. The auth session is a network call, so
 * without this the app loses the account id and every profile when offline.
 */
export function saveIdentity(value: SavedIdentity) {
	if (!browser) return;
	try {
		localStorage.setItem(KEY, JSON.stringify(value));
	} catch {
		// A full or blocked store only costs the offline name on the next open.
	}
}

export function readIdentity(): SavedIdentity | null {
	if (!browser) return null;
	try {
		const raw = localStorage.getItem(KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as Partial<SavedIdentity>;
		if (!parsed.accountId) return null;
		return {
			accountId: parsed.accountId,
			name: parsed.name ?? '',
			email: parsed.email ?? ''
		};
	} catch {
		return null;
	}
}

export function forgetIdentity() {
	if (!browser) return;
	try {
		localStorage.removeItem(KEY);
	} catch {
		// Nothing to clean up.
	}
}
