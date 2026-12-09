export type NavConfig = {
	title: string;
	/** Path for the back control. Omit for no back control. */
	back?: string;
	actionLabel?: string;
	action?: () => void;
	actionBusy?: boolean;
	/** Forms hide the tab bar. */
	hideTabs?: boolean;
	/** Keep the light navbar without the glass capsule. */
	plain?: boolean;
};

/**
 * Lets a page put its title and actions in the shared top bar. A page sets
 * this on mount and clears it when it leaves. Each set gets a token, so a
 * late cleanup cannot clear a nav another page has already set.
 */
class UiState {
	nav = $state<NavConfig | null>(null);
	#token = 0;

	set(nav: NavConfig): () => void {
		const token = ++this.#token;
		this.nav = nav;
		return () => {
			if (this.#token === token) this.nav = null;
		};
	}

	clear() {
		this.#token++;
		this.nav = null;
	}
}

export const ui = new UiState();
