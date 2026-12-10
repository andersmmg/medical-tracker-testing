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

	/**
	 * The signed-in account's own primary profile. Another account's profile stays
	 * theirs even when it is its primary, so it is never this one.
	 */
	get selfProfile(): Profile | null {
		const mine = this.profiles.find(
			(p) => p.is_self && !!this.accountId && p.owner_account_id === this.accountId
		);
		if (mine) return mine;
		// Until the account is known, the first primary keeps the app drawing.
		return this.accountId ? null : (this.profiles.find((p) => p.is_self) ?? null);
	}

	/** Profiles in menu order: my primary, my own profiles, then shared ones. */
	get profileList(): Profile[] {
		const primary = this.selfProfile;
		const rest = this.profiles
			.filter((profile) => profile.id !== primary?.id)
			.sort((a, b) => {
				const aMine = a.owner_account_id === this.accountId ? 0 : 1;
				const bMine = b.owner_account_id === this.accountId ? 0 : 1;
				return aMine - bMine || a.name.localeCompare(b.name);
			});
		return primary ? [primary, ...rest] : rest;
	}

	/** The off-profile bar shows when the active profile is not the signed-in person's own. */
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
				sorted.find((p) => p.id === stored) ??
				sorted.find((p) => p.is_self && p.owner_account_id === this.accountId) ??
				sorted.find((p) => p.is_self) ??
				sorted[0];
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
