import { goto as kitGoto } from '$app/navigation';
import { backLog, standalone } from './stores/back-log.svelte.ts';

/**
 * One history entry per screen, and its URL is the screen's own. The router
 * draws every entry, so a back is a plain browser traversal: the app writes
 * nothing during it or after it, apart from a fresh copy of Home.
 *
 * The one spare entry: at launch one extra entry holds Home's URL above the
 * launch entry, so the first back lands on Home, never on the entry Android
 * closes the app from.
 */
const HOME = '/';

let queue: Promise<void> = Promise.resolve();
/** Writes this app makes itself, so the log can name the router's calls. */
let own = 0;

type NavEntry = { index?: number; url?: string };
type NavEvent = { navigationType?: string; userInitiated?: boolean; destination?: NavEntry };
type Nav = {
	currentEntry?: NavEntry;
	entries?: () => NavEntry[];
	addEventListener: (type: string, run: (event: NavEvent) => void) => void;
};

function navApi(): Nav | undefined {
	return (globalThis as { navigation?: Nav }).navigation;
}

function pathOf(href?: string): string {
	if (!href) return '?';
	try {
		const url = new URL(href);
		return url.pathname + url.search;
	} catch {
		return href;
	}
}

/** The path only: a query string never splits one screen into two. */
export function screenOf(href: string): string {
	const cut = href.search(/[?#]/);
	return (cut === -1 ? href : href.slice(0, cut)) || '/';
}

/** A history write this app makes itself. The log names it `own`. */
export function ownPush(state: Record<string, unknown>, href = '') {
	own += 1;
	history.pushState(state, '', href);
	own -= 1;
}

/** Rename the entry the app stands on, without drawing anything. */
function rename(href: string) {
	own += 1;
	history.replaceState(history.state, '', href);
	own -= 1;
}

/**
 * Open a screen. The router pushes one entry with the screen's own URL, and that
 * entry is what a back returns to.
 */
export function goto(href: string, options: { replaceState?: boolean } = {}): Promise<void> {
	backLog.add(`open ${screenOf(href)}${options.replaceState ? ' replace' : ''}`, 'open');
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
		backLog.add('write: tab, home below', 'write');
	}
	return goto(href);
}

/** The in-app back: one traversal, and the router draws the entry below. */
export function goBack(): void {
	backLog.add('back: traversal', 'button');
	history.back();
}

/** A saved form leaves no page behind: back one entry to the record it came from. */
export function returnOne(): void {
	backLog.add('back: saved form', 'button');
	history.back();
}

/** A sheet, search or form gives its own entry back. */
export function popSheet(): void {
	backLog.add('back: own step', 'sheet');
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
	backLog.add(`write: spare ${at}`, 'write');
}

/** A back landed on Home: a fresh copy goes above it, so the next one stops too. */
export function copyHome(): void {
	ownPush(history.state ?? {}, HOME);
	backLog.add('write: home copy', 'write');
}

/** Records every back the browser sends and every write, and takes no part. */
export function watchHistory() {
	if (typeof window === 'undefined') return;
	const api = navApi();
	const all = api?.entries?.() ?? [];
	const first = all[0];
	backLog.add(
		`start ${screenOf(location.href)} base=${api?.currentEntry?.index ?? 0} first=${first ? pathOf(first.url) : 'none'} stand=${standalone() ? 1 : 0}`,
		'boot'
	);

	api?.addEventListener('navigate', (event: NavEvent) => {
		const type = event.navigationType ?? '?';
		// A traversal is the browser's; only a push or a replace is a write.
		const by = type === 'traverse' ? 'browser' : own > 0 ? 'own' : 'router';
		backLog.add(
			`nav ${type} ${by} to ${pathOf(event.destination?.url)} i${event.destination?.index ?? '?'} u${event.userInitiated ? 1 : 0}`,
			'nav'
		);
	});

	window.addEventListener('pagehide', (event) => {
		backLog.add(`pagehide kept=${(event as PageTransitionEvent).persisted ? 1 : 0}`, 'page');
		backLog.saveNow();
	});
	document.addEventListener('visibilitychange', () => {
		backLog.add(`visible=${document.visibilityState === 'visible' ? 1 : 0}`, 'page');
		if (document.visibilityState === 'hidden') backLog.saveNow();
	});
}
