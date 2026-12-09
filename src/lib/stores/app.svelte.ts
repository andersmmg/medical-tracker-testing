import type { Profile, ProfileMemberRole } from '$lib/jazz.generated.ts';

const ACTIVE_KEY = 'mt.active-profile';

class AppState {
	profiles = $state<Profile[]>([]);
	activeProfileId = $state<string | null>(null);
	/** True until the first profile query answer arrives. */
	loading = $state(true);
	/** Set while the first (self) profile is being created. */
	bootstrapping = $state(false);
	/** The signed-in account's role on the active profile. */
	role = $state<ProfileMemberRole | null>(null);
	/** The signed-in Jazz account id. */
	accountId = $state<string | null>(null);

	get activeProfile(): Profile | null {
		return this.profiles.find((p) => p.id === this.activeProfileId) ?? null;
	}

	/** Owners and editors may write. Viewers only read, and the UI hides controls. */
	get canEdit(): boolean {
		return this.role === 'owner' || this.role === 'editor';
	}

	get isOwner(): boolean {
		return this.role === 'owner';
	}

	get selfProfile(): Profile | null {
		return this.profiles.find((p) => p.is_self) ?? null;
	}

	/** The off-profile bar shows when the active chart is not the signed-in person's own. */
	get showProfileBar(): boolean {
		const active = this.activeProfile;
		if (!active) return false;
		if (!active.is_self) return true;
		return !!this.accountId && active.owner_account_id !== this.accountId;
	}

	setProfiles(rows: Profile[]) {
		const sorted = [...rows].sort((a, b) => {
			if (a.is_self !== b.is_self) return a.is_self ? -1 : 1;
			return a.name.localeCompare(b.name);
		});
		this.profiles = sorted;
		this.loading = false;

		const stored = this.readStoredId();
		const stillThere = sorted.some((p) => p.id === this.activeProfileId);
		if (!stillThere) {
			const next =
				sorted.find((p) => p.id === stored) ?? sorted.find((p) => p.is_self) ?? sorted[0];
			this.activeProfileId = next?.id ?? null;
		}
		if (this.activeProfileId) this.remember(this.activeProfileId);
	}

	setActive(id: string) {
		if (!this.profiles.some((p) => p.id === id)) return;
		this.activeProfileId = id;
		this.remember(id);
	}

	reset() {
		this.profiles = [];
		this.activeProfileId = null;
		this.role = null;
		this.accountId = null;
		this.loading = true;
	}

	private readStoredId(): string | null {
		try {
			return localStorage.getItem(ACTIVE_KEY);
		} catch {
			return null;
		}
	}

	private remember(id: string) {
		try {
			localStorage.setItem(ACTIVE_KEY, id);
		} catch {
			// Private mode: the active profile still lives in memory for this visit.
		}
	}
}

export const appState = new AppState();
