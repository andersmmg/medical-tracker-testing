import { browser } from '$app/environment';
import type { Appointment, Doctor } from '$lib/jazz.generated.ts';
import { app } from '$lib/jazz.generated.ts';
import { QuerySubscription } from 'jazz-tools/svelte';
import { untrack } from 'svelte';
import { appState } from './app.svelte.ts';

/**
 * The account's own choice of other profiles to show, and their visits. It is
 * keyed by account on the server, so two people who can open the same shared
 * profile each keep their own list.
 */
class SharedVisits {
	/** The master switch on Settings, saved per account. */
	enabled = $state(false);
	/** The profiles the person picked, by id. */
	ids = $state<string[]>([]);
	/** True once the saved choice for this account has answered. */
	loaded = $state(false);

	#visits = $state<Appointment[]>([]);
	#doctors = $state<Doctor[]>([]);
	#rows = $state(0);
	#started = false;
	#account: string | null = null;

	/** Picked profiles that still exist, and never the primary profile itself. */
	get included(): string[] {
		const primary = appState.selfProfile;
		if (!primary || appState.activeProfileId !== primary.id) return [];
		if (!this.enabled) return [];
		const known = new Set(appState.profiles.map((profile) => profile.id));
		return this.ids.filter((id) => id !== primary.id && known.has(id));
	}

	get usable(): boolean {
		return this.included.length > 0;
	}

	get ready(): boolean {
		return this.loaded && this.#rows === 3;
	}

	get visits(): Appointment[] {
		const ids = new Set(this.included);
		return ids.size > 0 ? this.#visits.filter((visit) => ids.has(visit.profile_id)) : [];
	}

	get doctors(): Doctor[] {
		const ids = new Set(this.included);
		return ids.size > 0 ? this.#doctors.filter((doctor) => ids.has(doctor.profile_id)) : [];
	}

	start() {
		if (this.#started || !browser) return;
		this.#started = true;
		$effect.root(() => {
			const visits = new QuerySubscription(app.appointments);
			const doctors = new QuerySubscription(app.doctors);
			$effect(() => {
				const rows = visits.current;
				if (rows === undefined) return;
				untrack(() => {
					this.#visits = rows;
					this.#rows |= 1;
				});
			});
			$effect(() => {
				const rows = doctors.current;
				if (rows === undefined) return;
				untrack(() => {
					this.#doctors = rows;
					this.#rows |= 2;
				});
			});
			// A different account, or a sign out, loads that account's own list.
			$effect(() => {
				const account = appState.accountId;
				if (!account) {
					this.enabled = false;
					this.ids = [];
					this.loaded = false;
					return;
				}
				if (this.#account === account) return;
				this.#account = account;
				void this.load(account);
			});
		});
	}

	reset() {
		this.enabled = false;
		this.ids = [];
		this.loaded = false;
		this.#account = null;
	}

	async load(account: string) {
		this.loaded = false;
		try {
			const response = await fetch('/api/shared-visits');
			if (!response.ok) return;
			const data = (await response.json()) as { enabled?: boolean; profileIds?: string[] };
			if (this.#account !== account) return;
			this.enabled = data.enabled === true;
			this.ids = Array.isArray(data.profileIds) ? data.profileIds : [];
			this.loaded = true;
		} catch {
			// Offline: nothing is combined until the choice arrives.
		}
	}

	/** One save path, so both switches always agree. */
	async save(next: { enabled: boolean; ids: string[] }) {
		const account = this.#account;
		this.enabled = next.enabled;
		this.ids = next.ids;
		try {
			await fetch('/api/shared-visits', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ enabled: next.enabled, profileIds: next.ids })
			});
		} catch {
			if (account) void this.load(account);
		}
	}

	setEnabled(on: boolean) {
		return this.save({ enabled: on, ids: this.ids });
	}

	setPicked(profileId: string, on: boolean) {
		const ids = on
			? [...new Set([...this.ids, profileId])]
			: this.ids.filter((id) => id !== profileId);
		return this.save({ enabled: this.enabled, ids });
	}
}

export const sharedVisits = new SharedVisits();
