import { untrack } from 'svelte';

/**
 * One form is open at a time. While it holds changes, the form screen's close
 * watcher owns the back press: it cancels the press and opens this ask. The ask
 * keeps no history entry of its own, so opening or closing the sheet can never
 * spend the step a back needs.
 */
class UnsavedState {
	dirty = $state(false);
	ask = $state(false);
	/** Where the back was going, or null for one step back. */
	target = $state<string | null>(null);
	/** The form's own save, offered as a choice. Null hides the choice. */
	saveHandler = $state<(() => boolean | Promise<boolean>) | null>(null);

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
		if (!value) {
			this.ask = false;
			this.target = null;
		}
	}

	/** A back press asks before it goes. */
	askToLeave(target: string | null) {
		this.target = target;
		this.ask = true;
	}

	/** Stay, a swipe down or a backdrop tap: the form keeps every value. */
	keep() {
		this.ask = false;
		this.target = null;
	}

	/** A save went through: the form is clean and the ask is gone. */
	async saved(): Promise<void> {
		this.dirty = false;
		this.ask = false;
		this.target = null;
	}

	/** Discard: returns the path to open, or null when there is none. */
	discard(): string | null {
		const target = this.target;
		this.dirty = false;
		this.ask = false;
		this.target = null;
		return target;
	}

	/** The form closed with no save: clear the flags. */
	reset() {
		this.dirty = false;
		this.ask = false;
		this.target = null;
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
