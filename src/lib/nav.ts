import { goto as kitGoto } from '$app/navigation';

/**
 * One history entry per screen, and its URL is the screen's own. The router
 * draws every entry, so a back is a plain browser traversal: the app writes
 * nothing during it or after it, apart from a fresh copy of Home.
 *
 * The one spare entry: at launch one extra entry holds a copy of the launch
 * screen above it, so the first back lands there, never on the entry Android
 * closes the app from.
 */
const HOME = '/';

let queue: Promise<void> = Promise.resolve();

/** The path only: a query string never splits one screen into two. */
export function screenOf(href: string): string {
	const cut = href.search(/[?#]/);
	return (cut === -1 ? href : href.slice(0, cut)) || '/';
}

/** A history write this app makes itself, outside the router's own bookkeeping. */
export function ownPush(state: Record<string, unknown>, href = '') {
	history.pushState(state, '', href);
}

/** Rename the entry the app stands on, without drawing anything. */
function rename(href: string) {
	history.replaceState(history.state, '', href);
}

/**
 * Open a screen. The router pushes one entry with the screen's own URL, and that
 * entry is what a back returns to.
 */
export function goto(href: string, options: { replaceState?: boolean } = {}): Promise<void> {
	const run = async () => {
		await kitGoto(href, { replaceState: options.replaceState === true });
	};
	queue = queue.then(run).catch(() => undefined);
	return queue;
}

/**
 * A bar tab. A back on a tab goes Home, so the entry the tab sits on is renamed
 * Home first; the router then pushes the tab above it.
 */
export function goTab(href: string): Promise<void> {
	if (screenOf(href) !== HOME && screenOf(location.pathname) !== HOME) {
		rename(HOME);
	}
	return goto(href);
}

/** The in-app back: one traversal, and the router draws the entry below. */
export function goBack(): void {
	history.back();
}

/** A saved form leaves no page behind: back one entry to the record it came from. */
export function returnOne(): void {
	history.back();
}

/** A sheet, search or form gives its own entry back. */
export function popSheet(): void {
	history.back();
}

/**
 * The one spare entry, put in at launch. It carries the launch screen's own URL,
 * so the address bar never disagrees with the screen: on Home it is a copy of
 * Home, and the first back lands there with no write.
 */
export function spare(): void {
	const at = screenOf(location.pathname);
	ownPush(history.state ?? {}, at);
}

/** A back landed on Home: a fresh copy goes above it, so the next one stops too. */
export function copyHome(): void {
	ownPush(history.state ?? {}, HOME);
}
