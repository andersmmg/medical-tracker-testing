import { APP_VERSION, BUILD_COMMIT } from '$lib/version.ts';

/** The shortest line that still says what it is. A phone shows about 30 at once. */
const LIMIT = 120;

export type BackLogLine = {
	/** Rises with each line, so a list keeps its order and its key. */
	id: number;
	time: string;
	text: string;
};

function stamp(at: number): string {
	const date = new Date(at);
	const pad = (value: number, width = 2) => String(value).padStart(width, '0');
	return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

/**
 * What the app hears while Josh tries the back gesture, in memory only. Nothing
 * is written to storage and nothing is sent anywhere: the log leaves the phone
 * only when the person taps Copy.
 */
class BackLog {
	lines = $state<BackLogLine[]>([]);
	#next = 1;

	/** Newest first, so the last thing that happened shows at the top. */
	add(text: string) {
		const at = Date.now();
		this.lines = [{ id: this.#next++, time: stamp(at), text }, ...this.lines].slice(0, LIMIT);
	}

	clear() {
		this.lines = [];
	}

	/** The whole log as plain text, newest first, with the build it came from. */
	text(): string {
		const head = [
			'Medical Tracker back gesture log',
			`${APP_VERSION} · ${BUILD_COMMIT}`,
			typeof navigator === 'undefined' ? '' : navigator.userAgent,
			`${this.lines.length} lines, newest first`,
			''
		];
		return [...head, ...this.lines.map((line) => `${line.time}  ${line.text}`)].join('\n');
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
