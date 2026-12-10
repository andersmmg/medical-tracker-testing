/**
 * One sheet moves at a time. A swap runs the old panel down fast, then the new
 * one up, and the dim behind them stays at one level, so a change never
 * stutters and never fades twice.
 */
const FAST_CLOSE_MS = 140;
const OPEN_MS = 300;
const CLOSE_MS = 300;
/** How long a held dim waits for the next sheet before it lets go. */
const HOLD_MS = 500;

let queue: Promise<void> = Promise.resolve();
/** The backdrop kept at full strength while two sheets swap places. */
let held: HTMLElement | null = null;
let giveWayNext = false;
/** Sheets that asked to open and have not moved yet. */
let waitingOpens = 0;
let nextId = 0;

type Panel = () => HTMLElement | null;

function wait(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/** One screen frame, so two moves never share a frame. */
function frame(): Promise<void> {
	return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function enqueue(task: () => Promise<void>): Promise<void> {
	queue = queue.then(task, task).catch(() => {});
	return queue;
}

function backdropOf(panel: HTMLElement | null): HTMLElement | null {
	return (panel?.previousElementSibling as HTMLElement | null) ?? null;
}

function release(el: HTMLElement) {
	// Hide with no transition, or the dim fades out under the new sheet.
	el.style.transition = 'none';
	el.style.opacity = '';
	el.style.visibility = '';
	if (held === el) held = null;
	requestAnimationFrame(() =>
		requestAnimationFrame(() => {
			el.style.transition = '';
		})
	);
}

export const sheetStack = {
	/** A name for a panel, so its element can be found again. */
	name(): string {
		nextId += 1;
		return `mt-sheet-${nextId}`;
	},

	/** The next close gives way to another sheet, so it runs fast. */
	giveWay() {
		giveWayNext = true;
	},

	open(panel: Panel, setShown: (on: boolean) => void) {
		waitingOpens += 1;
		return enqueue(async () => {
			waitingOpens -= 1;
			await frame();
			const el = panel();
			const backdrop = backdropOf(el);
			if (el) el.style.transitionDuration = `${OPEN_MS}ms`;
			if (backdrop && held && held !== backdrop) {
				// The new dim takes over in the same frame, so it never dips.
				backdrop.style.transition = 'none';
				backdrop.style.visibility = 'visible';
				backdrop.style.opacity = '1';
				const old = held;
				held = null;
				release(old);
			}
			setShown(true);
			await wait(OPEN_MS);
			if (el) el.style.transitionDuration = '';
			if (backdrop && backdrop.style.transition === 'none') release(backdrop);
		});
	},

	close(panel: Panel, setShown: (on: boolean) => void) {
		const giveWay = giveWayNext;
		giveWayNext = false;
		return enqueue(async () => {
			// Let the same tap's open request land, then tell a swap from a close.
			await wait(0);
			const fast = giveWay && waitingOpens > 0;
			const el = panel();
			const backdrop = backdropOf(el);
			const ms = fast ? FAST_CLOSE_MS : CLOSE_MS;
			if (el) el.style.transitionDuration = `${ms}ms`;
			if (backdrop) {
				backdrop.style.transitionDuration = `${ms}ms`;
				backdrop.style.visibility = 'visible';
				if (fast) {
					// Keep the dim up until the next sheet carries it on.
					backdrop.style.transition = 'none';
					backdrop.style.opacity = '1';
					held = backdrop;
					setTimeout(() => {
						if (held === backdrop) release(backdrop);
					}, HOLD_MS);
				}
			}
			setShown(false);
			await wait(ms);
			await frame();
			if (el) el.style.transitionDuration = '';
			if (backdrop && !fast) {
				backdrop.style.transitionDuration = '';
				backdrop.style.visibility = '';
			}

		});
	},

	/** Resolves once every queued move has finished. */
	async idle(): Promise<void> {
		await wait(0);
		await queue;
	}
};
