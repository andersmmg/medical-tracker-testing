import { strings } from '$lib/strings.ts';

const HOLD_MS = 4500;
/** The length of the .mt-toast-out animation in app.css. */
const EXIT_MS = 140;

let holdTimer: ReturnType<typeof setTimeout> | undefined;
let exitTimer: ReturnType<typeof setTimeout> | undefined;

function clearTimers() {
	if (holdTimer) clearTimeout(holdTimer);
	if (exitTimer) clearTimeout(exitTimer);
	holdTimer = undefined;
	exitTimer = undefined;
}

/** No slide to finish when motion is reduced, so the toast can go at once. */
function exitMs(): number {
	if (typeof window === 'undefined') return EXIT_MS;
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : EXIT_MS;
}

export type ToastAction = {
	label: string;
	run: () => void | Promise<void>;
};

/** One short line at the bottom of the screen, above the tab bar. */
class Toast {
	message = $state('');
	/** An Undo button, when the line asks for one. */
	action = $state<ToastAction | null>(null);
	/** A new number on every show: the line restarts its entry, with no gap. */
	id = $state(0);
	/** True while the line slides out. The message stays until the slide ends. */
	leaving = $state(false);

	show(text: string, options: { hold?: number; action?: ToastAction } = {}) {
		clearTimers();
		this.message = text;
		this.action = options.action ?? null;
		this.leaving = false;
		this.id += 1;
		holdTimer = setTimeout(() => this.dismiss(), options.hold ?? HOLD_MS);
	}

	/** The tap is taken at once, so a second tap cannot restore twice. */
	async runAction() {
		const action = this.action;
		if (!action) return;
		this.action = null;
		try {
			await action.run();
		} catch {
			this.show(strings.common.alreadyGone);
		}
	}

	dismiss() {
		if (!this.message || this.leaving) return;
		clearTimers();
		this.action = null;
		if (exitMs() === 0) {
			this.message = '';
			this.leaving = false;
			return;
		}
		this.leaving = true;
		exitTimer = setTimeout(() => {
			this.message = '';
			this.leaving = false;
		}, exitMs());
	}

	hide() {
		this.dismiss();
	}
}

export const toast = new Toast();

/** A failed save: say what is wrong, then bring the field into view and focus it. */
export function showFailure(message: string, field?: HTMLElement | null) {
	toast.show(message);
	if (!field) return;
	field.scrollIntoView({ block: 'center', behavior: 'smooth' });
	if (field instanceof HTMLElement) field.focus({ preventScroll: true });
}
