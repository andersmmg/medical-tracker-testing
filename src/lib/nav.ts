import { goto as kitGoto } from '$app/navigation';

/**
 * The app decides where a back goes, not the browser's history. Each screen
 * holds one extra history entry with its own URL, so a back stops on that
 * entry. A screen change then replaces the entry below, so the history keeps
 * one entry and a back never lands on a screen the person has left.
 */
const HOLD = 'mtHold';
/** Home keeps two held entries, so one skipped pop still leaves the app open. */
const HOME_HOLDS = 2;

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

/** The first screen has no trail yet. */
export function seed(path: string) {
	if (trail.length === 0) trail = [path];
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

/** True while a held entry of this load sits on the screen now. */
export function isGuard(): boolean {
	return (history.state as Record<string, unknown> | null)?.[HOLD] === boot;
}

/** How many held entries the screen keeps. Home keeps a spare. */
function holdsFor(path: string): number {
	return path === screenOf(roots[0] ?? '/') ? HOME_HOLDS : 1;
}

/**
 * Put held entries above the screen now. The system back stops on one and the
 * app stays open. Each entry is a copy of the screen's own URL, so a back never
 * lands on an older page.
 *
 * Chrome marks an entry added without a user tap as skippable on the system
 * back, so the shell calls this again on every tap and key press. That is the
 * only moment the browser keeps the entry. A pop cannot add one: the browser
 * has already moved, so the entry it adds there is skipped on the next press.
 */
export function armGuard(cap = holdsFor(screenOf(location.pathname))) {
	const state = (history.state ?? {}) as Record<string, unknown>;
	// A hold of this load is on top already, so the screen has its step.
	if (state[HOLD] === boot) return;
	// A sheet, the search field or a form holds its own step; do not stack on it.
	if (state.mtSheet === true || state.mtSearch === true || state.mtUnsaved === true) return;
	for (let step = 0; step < cap; step += 1) {
		history.pushState({ ...history.state, [HOLD]: boot, mtSheet: false }, '');
	}
}

/** A screen that took the held entry over keeps the guard clear. */
export function disarmGuard() {
	if (!isGuard()) return;
	history.replaceState({ ...history.state, [HOLD]: false }, '');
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

/** Give every held entry back, so the next screen takes its place. */
async function release() {
	for (let step = 0; step < 8; step += 1) {
		if (!isGuard()) return;
		if (!(await popHold())) return;
	}
	if (isGuard()) disarmGuard();
}

/**
 * A screen change. The entry under the held one is replaced, so the history
 * keeps one entry only. `replaceState` also replaces the step on the trail,
 * for a form that saves into the screen it came from.
 */
export function goto(href: string, options: { replaceState?: boolean } = {}): Promise<void> {
	remember(screenOf(href), options.replaceState === true);
	const run = async () => {
		await release();
		await kitGoto(href, { replaceState: true });
	};
	queue = queue.then(run).catch(() => undefined);
	return queue;
}
