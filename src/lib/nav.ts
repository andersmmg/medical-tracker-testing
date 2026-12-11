import { goto as kitGoto } from '$app/navigation';

/**
 * The app decides where a back goes, not the browser's history. Each screen
 * holds one extra history entry with its own URL, so a back stops on that
 * entry. A screen change then replaces the entry below, so the history keeps
 * one entry and a back never lands on a screen the person has left.
 */
const HOLD = 'mtHold';
/** The two backs at Home must come within this time. */
export const EXIT_MS = 2000;

/** The four bar tabs. A back there goes Home; only Home offers to leave. */
let roots: string[] = ['/'];
/** Screens this person opened, oldest first. The last one is the screen now. */
let trail: string[] = [];
/** Pops this code caused itself, so the shell can ignore them. */
let quiet = 0;
let queue: Promise<void> = Promise.resolve();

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

/** The screen a back leaves to. A tab has none: a back there offers to exit. */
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

/** One entry that catches the system back on the screen now. */
export function armGuard() {
	if (history.state?.[HOLD] === true) return;
	history.pushState({ ...history.state, [HOLD]: true, mtSheet: false }, '');
}

/**
 * After the guard's own pop: clean the screen's entry, then hold a new one.
 * Forced, because the popped entry may have left its flag on this one.
 */
export function rearmGuard() {
	history.replaceState({ ...history.state, [HOLD]: false }, '');
	history.pushState({ ...history.state, [HOLD]: true, mtSheet: false }, '');
}

/** A screen that took the held entry over keeps the guard clear. */
export function disarmGuard() {
	if (history.state?.[HOLD] !== true) return;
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

/**
 * Leave the app: one pop below the screen's own entry, with the shell told to
 * ignore it. Resolves false when the browser has nothing to go back to.
 */
export function stepOut(): Promise<boolean> {
	return popHold();
}

/** Give every held entry back, so the next screen takes its place. */
async function release() {
	for (let step = 0; step < 4; step += 1) {
		if (history.state?.[HOLD] !== true) return;
		if (!(await popHold())) return;
	}
	if (history.state?.[HOLD] === true) disarmGuard();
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
