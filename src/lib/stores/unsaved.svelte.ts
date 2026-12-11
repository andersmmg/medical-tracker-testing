import { untrack } from 'svelte';

/**
 * One form is open at a time. While it holds changes, the store keeps one
 * history entry in front of it, so a back gesture lands there and the person
 * is asked first. The entry goes as soon as the form is clean or saved, so a
 * clean screen still needs one back and never two.
 */
class UnsavedState {
	dirty = $state(false);
	ask = $state(false);
	/** Where the top bar back was going, or null for one step back. */
	target = $state<string | null>(null);
	/** The form's own save, offered as a choice. Null hides the choice. */
	saveHandler = $state<(() => boolean | Promise<boolean>) | null>(null);
	#held = false;
	#href = '';

	/** A form offers its save to the sheet; the returned function takes it back. */
	offerSave(handler: () => boolean | Promise<boolean>): () => void {
		this.saveHandler = handler;
		return () => {
			if (this.saveHandler === handler) this.saveHandler = null;
		};
	}

	/** The open form reports whether it holds changes. */
	mark(value: boolean) {
		// Read the stored flag without tracking it: a discard clears it on purpose,
		// and the form must not put it back before the person has gone.
		if (value === untrack(() => this.dirty)) return;
		this.dirty = value;
		if (value) {
			this.hold();
			return;
		}
		this.ask = false;
		this.target = null;
		void this.release();
	}

	/** The top bar back asks before it goes. */
	askToLeave(target: string) {
		this.target = target;
		this.ask = true;
		this.hold();
	}

	/** A back gesture or the browser back button reached the held entry. */
	onPop() {
		if (!this.dirty) {
			this.#held = false;
			return;
		}
		this.#held = false;
		this.target = null;
		this.ask = true;
		this.hold();
	}

	/** Stay: the form keeps every value the person typed. */
	keep() {
		this.ask = false;
		this.target = null;
		this.hold();
	}

	/**
	 * Drop the held entry and forget the form, e.g. after a save. The person
	 * lands on the next screen with no extra step behind them.
	 */
	async saved(): Promise<void> {
		this.dirty = false;
		this.ask = false;
		this.target = null;
		await this.release();
	}

	/** Discard: leave the form. Returns a path to open, or null for one step back. */
	async discard(): Promise<string | null> {
		const target = this.target;
		const held = this.#held;
		this.dirty = false;
		this.ask = false;
		this.target = null;
		this.#held = false;
		const marked = held && history.state?.mtUnsaved === true;
		if (target) {
			// Drop the mark in place; the caller opens the path the person aimed at.
			if (marked) history.replaceState({ ...history.state, mtUnsaved: false }, '');
			return target;
		}
		// A back gesture already moved onto the form, so the guard sits in front
		// of it: two steps reach the screen the person came from.
		if (marked) history.go(-2);
		else history.back();
		return null;
	}

	/** The form closed with no save: clear the flags and drop the entry. */
	reset() {
		this.dirty = false;
		this.ask = false;
		this.target = null;
		void this.release();
	}

	/** Give the held entry back, so it never sits in front of a clean screen. */
	async release(): Promise<void> {
		const href = this.#href;
		if (!this.#held) return;
		this.#held = false;
		if (!history.state?.mtUnsaved || location.href !== href) return;
		await new Promise<void>((resolve) => {
			const done = () => {
				clearTimeout(timer);
				resolve();
			};
			const timer = setTimeout(done, 150);
			window.addEventListener('popstate', done, { once: true });
			history.back();
		});
	}

	private hold() {
		// A swipe or a close can leave the flag set with its entry spent. Check the
		// entry itself, so the next back still lands on an ask.
		if (this.#held && location.href === this.#href && history.state?.mtUnsaved === true) return;
		this.#held = true;
		this.#href = location.href;
		history.pushState({ ...history.state, mtUnsaved: true }, '');
	}
}

/** The first real touch of a form, so the values before it count as the ones it opened with. */
export function startOnEdit(node: HTMLElement, mark: () => void) {
	const start = () => mark();
	node.addEventListener('pointerdown', start);
	node.addEventListener('keydown', start);
	return {
		destroy() {
			node.removeEventListener('pointerdown', start);
			node.removeEventListener('keydown', start);
		}
	};
}

export const unsaved = new UnsavedState();
