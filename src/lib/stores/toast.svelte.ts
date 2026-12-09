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

/** One short line at the bottom of the screen, above the tab bar. */
class Toast {
	message = $state('');
	/** A new number on every show: the line restarts its entry, with no gap. */
	id = $state(0);
	/** True while the line slides out. The message stays until the slide ends. */
	leaving = $state(false);

	show(text: string) {
		clearTimers();
		this.message = text;
		this.leaving = false;
		this.id += 1;
		holdTimer = setTimeout(() => this.dismiss(), HOLD_MS);
	}

	dismiss() {
		if (!this.message || this.leaving) return;
		clearTimers();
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
