import { goto as kitGoto } from '$app/navigation';
import { backLog, standalone } from './stores/back-log.svelte.ts';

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
/**
 * The entry this load started on. Anything at or below it belongs to the app
 * launch, not to a screen, so a back there can close the app.
 */
let base = 0;
/**
 * How long a browser back is left alone. No guard write lands in this window,
 * so the browser finishes its gesture before the history changes under it.
 */
const SETTLE = 300;
let settleUntil = 0;
let armTimer: ReturnType<typeof setTimeout> | null = null;

type NavEntry = { index?: number; url?: string };
type NavEvent = {
	navigationType?: string;
	userInitiated?: boolean;
	cancelable?: boolean;
	destination?: NavEntry;
	preventDefault?: () => void;
	intercept?: (options: { handler: () => void | Promise<void> }) => void;
};
type Nav = {
	currentEntry?: NavEntry;
	entries?: () => NavEntry[];
	canGoBack?: boolean;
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
	return navApi()?.currentEntry?.index ?? 0;
}

/** True while the app sits on its first entry, where a back closes it. */
export function atBottom(): boolean {
	return depth() <= base;
}

/** The screens the app holds, for the log. */
export function stackDepth(): number {
	return trail.length;
}

backLog.setDepth(stackDepth);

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
function armNow(late: boolean) {
	const state = (history.state ?? {}) as Record<string, unknown>;
	// A hold of this load is on top already, so the screen has its step.
	if (state[HOLD] === boot) {
		backLog.add('guard: none, held', 'guard');
		return;
	}
	// A sheet, the search field or a form holds its own step; do not stack on it.
	if (state.mtSheet === true || state.mtSearch === true) {
		backLog.add('guard: none, sheet', 'guard');
		return;
	}
	if (atBottom()) {
		history.pushState({ ...history.state, mtHold: false }, '');
		backLog.add('guard: floor', 'guard');
	}
	history.pushState({ ...history.state, [HOLD]: boot, mtSheet: false }, '');
	backLog.add(late ? 'guard: armed-late' : 'guard: added', 'guard');
}

/** One arm, once the back that asked for it has settled. */
function armLater() {
	if (armTimer !== null) return;
	armTimer = setTimeout(
		() => {
			armTimer = null;
			armNow(true);
		},
		Math.max(0, settleUntil - performance.now()) + 16
	);
}

/**
 * Put one held entry above the screen, so a back stops here instead of leaving
 * the app. A browser back holds every history write for its settle, so the
 * gesture is never read while the history moves under it.
 */
export function armGuard() {
	if (performance.now() < settleUntil) {
		armLater();
		return;
	}
	armNow(false);
}

/** Frames a browser back waits before the app changes the screen. */
const FRAMES = 2;
/**
 * The least time those frames count as. A two-callback wait ran in 11 ms on the
 * phone, which is not two frames, so the frame count and the clock both hold.
 */
const FRAME_MS = 20;

/**
 * Hold the history still until a back the browser sent has finished, then run.
 * The timer covers a hidden page, where no frame is drawn.
 */
export function settle(run: () => void) {
	settleUntil = performance.now() + SETTLE;
	const from = performance.now();
	let frames = 0;
	let done = false;
	const once = () => {
		if (done) return;
		done = true;
		run();
	};
	const frame = () => {
		if (done) return;
		frames += 1;
		if (frames >= FRAMES && performance.now() - from >= FRAME_MS) {
			once();
			return;
		}
		requestAnimationFrame(frame);
	};
	requestAnimationFrame(frame);
	setTimeout(once, 120);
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
	backLog.add('pop: own', 'pop');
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
	backLog.add(`go: ${from ?? '?'} to ${screen}`, 'slide');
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

/**
 * Reads the entries this launch was given and records every back the browser
 * sends. A traversal to the bottom entry is cancelled and run by the app
 * instead, so the browser never leaves the app on its lowest entry.
 */
export function watchHistory(onBottomBack: () => void) {
	if (typeof window === 'undefined') return;
	const api = navApi();
	base = api?.currentEntry?.index ?? 0;
	const all = api?.entries?.() ?? [];
	const under = base > 0 ? all[base - 1] : undefined;
	const first = all[0];
	backLog.add(
		`start ${screenOf(location.href)} base=${base} under=${under ? pathOf(under.url) : 'none'} first=${first ? pathOf(first.url) : 'none'} stand=${standalone() ? 1 : 0}`,
		'boot'
	);

	const listen = (event: NavEvent) => {
		const type = event.navigationType ?? '?';
		const dest = event.destination ?? {};
		backLog.add(
			`nav ${type} to ${pathOf(dest.url)} i${dest.index ?? '?'} u${event.userInitiated ? 1 : 0}${event.cancelable ? '' : ' locked'}`,
			'nav'
		);
		if (type !== 'traverse') return;
		// A locked traversal cannot be stopped, so it is only recorded.
		if (!event.cancelable) return;
		// Anything above the bottom is a normal back: the browser keeps it, and
		// its pop carries the app back after the same settle.
		if ((dest.index ?? 0) > base) return;
		// At the bottom the app takes the traversal itself: the browser finishes
		// its swipe on a real navigation, and the app writes history only after.
		if (typeof event.intercept === 'function') {
			event.intercept({ handler: () => undefined });
			backLog.add('nav: intercepted, back after settle', 'guard');
			settle(() => armGuard());
			return;
		}
		event.preventDefault?.();
		backLog.add('nav: cancelled, app back', 'guard');
		settle(() => {
			armGuard();
			onBottomBack();
		});
	};

	api?.addEventListener('navigate', listen);
	window.addEventListener('pagehide', (event) => {
		backLog.add(`pagehide kept=${(event as PageTransitionEvent).persisted ? 1 : 0}`, 'page');
		backLog.saveNow();
	});
	document.addEventListener('visibilitychange', () => {
		backLog.add(`visible=${document.visibilityState === 'visible' ? 1 : 0}`, 'page');
		if (document.visibilityState === 'hidden') backLog.saveNow();
	});
}
