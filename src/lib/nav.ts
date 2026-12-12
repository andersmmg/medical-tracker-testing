import { goto as kitGoto } from '$app/navigation';
import { backLog } from './stores/back-log.svelte.ts';

/**
 * The app decides where a back goes, not the browser's history. Every screen
 * holds one extra entry above it, and a back on that entry is the person's back.
 *
 * A press on the app's first entry closes it on Android, so a floor entry sits
 * under every screen and the history only grows forward.
 */
const HOLD = 'mtHold';

/** The four bar tabs. A back on one of them goes Home. */
let roots: string[] = ['/'];
/** Screens this person opened, oldest first. The last one is the screen now. */
let trail: string[] = [];
/** Pops this code caused itself, so the shell can ignore them. */
let quiet = 0;
let queue: Promise<void> = Promise.resolve();
/**
 * This load's mark on its held entries. A hold left by an earlier load, from a
 * reload of the app, does not count, so the app arms itself again.
 */
const boot = `${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 8)}`;

export function setRoots(paths: string[]) {
	roots = [...new Set(paths)];
}

export function isRoot(path: string): boolean {
	return roots.includes(path);
}

/** The path only: a query string never splits one screen into two. */
export function screenOf(href: string): string {
	const cut = href.search(/[?#]/);
	return (cut === -1 ? href : href.slice(0, cut)) || '/';
}

/** Where this entry sits in the history. Only the first entry is unsafe. */
function depth(): number {
	const nav = (globalThis as { navigation?: { currentEntry?: { index?: number } } }).navigation;
	return nav?.currentEntry?.index ?? 0;
}

/** True while the app sits on its first entry, where a back closes it. */
export function atBottom(): boolean {
	return depth() === 0;
}

/**
 * The first screen has no trail yet. A screen the app opened off the bar sits
 * above Home, so its back goes Home.
 */
export function seed(path: string) {
	if (trail.length > 0) return;
	trail = roots.includes(path) ? [path] : [roots[0] ?? '/', path];
}

function remember(path: string, replace: boolean) {
	if (roots.includes(path)) {
		trail = [path];
		return;
	}
	if (replace) {
		if (trail.length === 0) {
			trail = [path];
			return;
		}
		trail[trail.length - 1] = path;
		// A form that saves into the screen before it adds no step to go back to.
		if (trail.length > 1 && trail[trail.length - 2] === path) trail.pop();
		return;
	}
	if (trail[trail.length - 1] !== path) trail.push(path);
}

/** The screen a back leaves to. A tab has none: a back there goes Home. */
export function previous(path: string): string | null {
	while (trail.length > 0 && trail[trail.length - 1] === path) trail.pop();
	return trail[trail.length - 1] ?? null;
}

/** True once for each pop this code caused itself. */
export function isQuietPop(): boolean {
	if (quiet === 0) return false;
	quiet -= 1;
	return true;
}

/**
 * Put one held entry above the screen, a copy of its own URL, so a back stops
 * here. A floor goes in first when the screen is on the app's first entry, so
 * the next back lands on the floor instead of closing the app.
 */
export function armGuard() {
	const state = (history.state ?? {}) as Record<string, unknown>;
	// A hold of this load is on top already, so the screen has its step.
	if (state[HOLD] === boot) {
		backLog.add('guard: none, held');
		return;
	}
	// A sheet, the search field or a form holds its own step; do not stack on it.
	if (state.mtSheet === true || state.mtSearch === true) {
		backLog.add('guard: none, sheet');
		return;
	}
	if (atBottom()) {
		history.pushState({ ...history.state, mtHold: false }, '');
		backLog.add('guard: floor');
	}
	history.pushState({ ...history.state, [HOLD]: boot, mtSheet: false }, '');
	backLog.add('guard: added');
}

/** One pop, with the shell told to ignore it. */
function popHold(): Promise<boolean> {
	return new Promise((resolve) => {
		let settled = false;
		const done = (popped: boolean) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			window.removeEventListener('popstate', onPop);
			if (!popped) quiet = Math.max(0, quiet - 1);
			resolve(popped);
		};
		const onPop = () => done(true);
		const timer = setTimeout(() => done(false), 120);
		window.addEventListener('popstate', onPop);
		quiet += 1;
		history.back();
	});
}

/** A pop the app asks for itself, so the shell does not read it as a back. */
export function popHistory(): void {
	backLog.add('pop: own');
	void popHold();
}

/**
 * A screen change. The held entry takes the new URL over, so the history keeps
 * one entry per screen and grows forward only: the app never steps back onto an
 * entry it has left. `replaceState` also replaces the step on the trail, for a
 * form that saves into the screen it came from. `keepBack` leaves the record the
 * person came from behind a tab, so a back there returns to it.
 */
export function goto(
	href: string,
	options: { replaceState?: boolean; keepBack?: boolean } = {}
): Promise<void> {
	const screen = screenOf(href);
	const from = trail[trail.length - 1];
	backLog.add(`go: ${from ?? '?'} to ${screen}`);
	if (options.keepBack && from && !roots.includes(from)) trail = [from, screen];
	else remember(screen, options.replaceState === true);
	const run = async () => {
		// The entry the app stands on takes the new screen, then a hold goes above.
		history.replaceState({ ...history.state, mtHold: false }, '');
		await kitGoto(href, { replaceState: true });
	};
	queue = queue.then(run).catch(() => undefined);
	return queue;
}
