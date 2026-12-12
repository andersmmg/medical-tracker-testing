import { APP_VERSION, BUILD_COMMIT } from '$lib/version.ts';

/** The shortest line that still says what it is. A phone shows about 30 at once. */
const LIMIT = 120;
/** Kept on the phone, so the last events are still there after the app closes. */
const KEY = 'mt.backlog.v1';

export type BackLogLine = {
	/** Rises with each line, so a list keeps its order and its key. */
	id: number;
	time: string;
	text: string;
	/** The history facts at that moment: handler, length, entry index, stack. */
	meta: string;
};

type Nav = {
	currentEntry?: { index?: number };
	entries?: () => { index?: number; url?: string }[];
	canGoBack?: boolean;
};

function nav(): Nav | undefined {
	return (window as unknown as { navigation?: Nav }).navigation;
}

function stamp(at: number): string {
	const date = new Date(at);
	const pad = (value: number, width = 2) => String(value).padStart(width, '0');
	return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

/** True when the app runs from the home screen, not a browser tab. */
export function standalone(): boolean {
	if (typeof window === 'undefined') return false;
	if (window.matchMedia?.('(display-mode: standalone)').matches) return true;
	return (navigator as { standalone?: boolean }).standalone === true;
}

/** The device facts that decide how a back behaves, in one line. */
export function deviceLine(): string {
	if (typeof window === 'undefined') return '';
	const api = nav();
	const mode = window.matchMedia?.('(display-mode: standalone)').matches
		? 'standalone'
		: window.matchMedia?.('(display-mode: browser)').matches
			? 'browser'
			: 'other';
	const count = api?.entries?.().length ?? history.length;
	const can = api?.canGoBack;
	return `standalone=${standalone() ? 'yes' : 'no'} mode=${mode} entries=${count} h=${history.length} can=${can === undefined ? '?' : can ? '1' : '0'}`;
}

/**
 * What the app hears while Josh tries the back gesture. Kept in memory and in
 * localStorage, never sent anywhere: the log leaves the phone only on Copy.
 */
class BackLog {
	lines = $state<BackLogLine[]>([]);
	#next = 1;
	/** How many screens `nav.ts` holds, so a line shows the app's own depth. */
	#depth: () => number = () => 0;
	#timer: ReturnType<typeof setTimeout> | null = null;

	setDepth(depth: () => number) {
		this.#depth = depth;
	}

	/** The lines from the run before this one, under the ones of this run. */
	load() {
		if (typeof localStorage === 'undefined') return;
		try {
			const rows = JSON.parse(localStorage.getItem(KEY) ?? '[]') as BackLogLine[];
			if (!Array.isArray(rows) || rows.length === 0) return;
			const kept = rows
				.filter((row) => row && typeof row.text === 'string')
				.slice(0, LIMIT)
				.map((row, index) => ({
					id: index + 1,
					time: String(row.time ?? ''),
					text: String(row.text),
					meta: String(row.meta ?? '')
				}));
			this.#next = kept.length + 1;
			this.lines = [...this.lines, ...kept];
		} catch {
			// A blocked or full store leaves the log in memory only.
		}
	}

	/** Newest first, so the last thing that happened shows at the top. */
	add(text: string, by = 'app') {
		if (typeof window === 'undefined') return;
		const api = nav();
		const index = api?.currentEntry?.index;
		const count = api?.entries?.().length;
		const can = api?.canGoBack;
		const meta = [
			by,
			`h${history.length}`,
			index === undefined ? 'i?' : `i${index}${count === undefined ? '' : `/${count}`}`,
			can === undefined ? 'cb?' : can ? 'cb1' : 'cb0',
			`d${this.#depth()}`
		].join(' ');
		this.lines = [{ id: this.#next++, time: stamp(Date.now()), text, meta }, ...this.lines].slice(
			0,
			LIMIT
		);
		this.#save();
	}

	clear() {
		this.lines = [];
		this.saveNow();
	}

	/** A burst of touch lines writes once, not on every move. */
	#save() {
		if (this.#timer) return;
		this.#timer = setTimeout(() => {
			this.#timer = null;
			this.saveNow();
		}, 250);
	}

	/** Written at once, for a page that is about to go away. */
	saveNow() {
		if (typeof localStorage === 'undefined') return;
		if (this.#timer) {
			clearTimeout(this.#timer);
			this.#timer = null;
		}
		try {
			localStorage.setItem(KEY, JSON.stringify(this.lines));
		} catch {
			// Full or blocked: the screen still shows the log.
		}
	}

	/** The whole log as plain text, newest first, with the build it came from. */
	text(): string {
		const head = [
			'Medical Tracker back gesture log',
			`${APP_VERSION} · ${BUILD_COMMIT}`,
			typeof navigator === 'undefined' ? '' : navigator.userAgent,
			deviceLine(),
			`${this.lines.length} lines, newest first`,
			''
		];
		return [
			...head,
			...this.lines.map((line) => `${line.time}  ${line.text}  [${line.meta}]`)
		].join('\n');
	}

	async copy(): Promise<boolean> {
		const body = this.text();
		try {
			await navigator.clipboard.writeText(body);
			return true;
		} catch {
			// An older browser, or a page without the permission: copy by hand.
			try {
				const field = document.createElement('textarea');
				field.value = body;
				field.setAttribute('readonly', '');
				field.style.position = 'fixed';
				field.style.top = '-1000px';
				document.body.appendChild(field);
				field.select();
				const done = document.execCommand('copy');
				field.remove();
				return done;
			} catch {
				return false;
			}
		}
	}
}

export const backLog = new BackLog();
