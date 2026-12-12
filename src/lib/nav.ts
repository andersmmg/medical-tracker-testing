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
/** A browser back has landed and no write has been made since. */
let armPending = false;
/** A depth of this app's own writes, so the log can name the router's calls. */
let own = 0;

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

/** A history write this app makes itself. The log names it `own`. */
export function ownPush(state: Record<string, unknown>) {
	own += 1;
	history.pushState(state, '');
	own -= 1;
}

/** A history write this app makes itself. The log names it `own`. */
export function ownReplace(state: Record<string, unknown>) {
	own += 1;
	history.replaceState(state, '');
	own -= 1;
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
		ownPush({ ...history.state, mtHold: false });
		backLog.add('guard: floor', 'guard');
	}
	ownPush({ ...history.state, [HOLD]: boot, mtSheet: false });
	backLog.add(late ? 'guard: armed-late' : 'guard: added', 'guard');
}

/**
 * Put one held entry above the screen, so a back stops here. After a browser
 * back the history is left alone until the person touches the screen: a write
 * under a swipe, or just before the next one, is what closed the app.
 */
export function armGuard() {
	if (armPending) {
		backLog.add('guard: waits for a touch', 'guard');
		return;
	}
	armNow(false);
}

/** The first touch, tap or key after a back: the guard goes in now. */
export function armOnTouch() {
	if (!armPending) return;
	armPending = false;
	backLog.add('guard: armed-on-touch', 'guard');
	armNow(false);
}

/** Home puts its own step back at once: a press there must never close the app. */
export function armHome() {
	armPending = false;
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
 * Hold the history still until a back the browser sent has landed, then run.
 * The timer covers a hidden page, where no frame is drawn.
 */
function settle(run: () => void) {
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

/**
 * A back the browser sent has landed. Nothing is written from here: the screen
 * changes with the one write it needs, and the guard waits for a touch.
 */
export function browserBack(run: () => void) {
	armPending = true;
	settle(run);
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
 *
 * This is the only write a browser back makes: the router's one replace. The
 * step on top goes in later, on the person's next touch.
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
		await kitGoto(href, { replaceState: true });
	};
	queue = queue.then(run).catch(() => undefined);
	return queue;
}

/**
 * Reads the entries this launch was given and records every back the browser
 * sends. A back above the bottom is taken over with `intercept`, so the browser
 * hands the traversal to the app; a back at the bottom is cancelled, because
 * committing it would put the app on the entry that closes it.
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
		// A traversal is the browser's; only a push or a replace is a write.
		const by = type === 'traverse' ? 'browser' : own > 0 ? 'own' : 'router';
		backLog.add(
			`nav ${type} ${by} to ${pathOf(dest.url)} i${dest.index ?? '?'} u${event.userInitiated ? 1 : 0}${event.cancelable ? '' : ' locked'}`,
			'nav'
		);
		if (type !== 'traverse') return;
		// A locked traversal cannot be stopped, so it is only recorded.
		if (!event.cancelable) return;
		// Above the bottom the app takes the back over, and the pop carries it.
		if ((dest.index ?? 0) > base) {
			if (event.userInitiated && typeof event.intercept === 'function') {
				event.intercept({ handler: () => undefined });
				backLog.add('nav: intercepted, app back', 'guard');
			}
			return;
		}
		// At the bottom the traversal would land on the entry that closes the app.
		event.preventDefault?.();
		backLog.add('nav: cancelled, app back', 'guard');
		browserBack(onBottomBack);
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
