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
	/** The join sheet opens from the switcher or from Home. */
	joinOpen = $state(false);
	/** The profile whose name and colour is open for editing, or null. */
	editProfileId = $state<string | null>(null);
	/** Sheets on screen now. A system back closes one before it moves the app. */
	sheets = $state(0);
	#token = 0;

	openJoin() {
		this.joinOpen = true;
	}

	closeJoin() {
		this.joinOpen = false;
	}

	editProfile(id: string) {
		this.editProfileId = id;
	}

	closeEdit() {
		this.editProfileId = null;
	}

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
