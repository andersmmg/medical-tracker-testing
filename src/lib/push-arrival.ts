/** Reads the time a push last reached this phone, written by the worker. */

export type Arrival = { at: number; ok: boolean; title?: string; reason?: string };

const CACHE = 'mt-push-arrival';
const KEY = '/__push-arrival';

/** The worker's record, or null when no push has reached this phone yet. */
export async function readArrival(): Promise<Arrival | null> {
	if (typeof caches === 'undefined') return null;
	try {
		const cache = await caches.open(CACHE);
		const response = await cache.match(KEY);
		if (!response) return null;
		const data = (await response.json()) as Arrival;
		return typeof data?.at === 'number' ? data : null;
	} catch {
		return null;
	}
}
