import { browser } from '$app/environment';
import { app } from '$lib/jazz.generated.ts';
import type {
	Appointment,
	Concern,
	ConcernCategory,
	ConcernDoctor,
	ConcernEntry,
	Doctor,
	Medication,
	MedicationChange,
	Pharmacy,
	ProfileMember,
	VisitConcern,
	VisitItem
} from '$lib/jazz.generated.ts';
import { QuerySubscription } from 'jazz-tools/svelte';
import { untrack } from 'svelte';
import { appState } from './app.svelte.ts';

/** Every table that belongs to one profile. */
export type ProfileRows = {
	appointments: Appointment[];
	concernCategories: ConcernCategory[];
	concernDoctors: ConcernDoctor[];
	concernEntries: ConcernEntry[];
	concerns: Concern[];
	doctors: Doctor[];
	medicationChanges: MedicationChange[];
	medications: Medication[];
	pharmacies: Pharmacy[];
	profileMembers: ProfileMember[];
	visitConcerns: VisitConcern[];
	visitItems: VisitItem[];
};

type Table = keyof ProfileRows;

const TABLES: Table[] = [
	'appointments',
	'concernCategories',
	'concernDoctors',
	'concernEntries',
	'concerns',
	'doctors',
	'medicationChanges',
	'medications',
	'pharmacies',
	'profileMembers',
	'visitConcerns',
	'visitItems'
];

const ALL_ANSWERED = (1 << TABLES.length) - 1;

const QUERIES: { [K in Table]: (id: string) => unknown } = {
	appointments: (id) => app.appointments.where({ profile_id: id }),
	concernCategories: (id) => app.concernCategories.where({ profile_id: id }),
	concernDoctors: (id) => app.concernDoctors.where({ profile_id: id }),
	concernEntries: (id) => app.concernEntries.where({ profile_id: id }),
	concerns: (id) => app.concerns.where({ profile_id: id }),
	doctors: (id) => app.doctors.where({ profile_id: id }),
	medicationChanges: (id) => app.medicationChanges.where({ profile_id: id }),
	medications: (id) => app.medications.where({ profile_id: id }),
	pharmacies: (id) => app.pharmacies.where({ profile_id: id }),
	profileMembers: (id) => app.profileMembers.where({ profile_id: id }),
	visitConcerns: (id) => app.visitConcerns.where({ profile_id: id }),
	visitItems: (id) => app.visitItems.where({ profile_id: id })
};

const EMPTY: ProfileRows = {
	appointments: [],
	concernCategories: [],
	concernDoctors: [],
	concernEntries: [],
	concerns: [],
	doctors: [],
	medicationChanges: [],
	medications: [],
	pharmacies: [],
	profileMembers: [],
	visitConcerns: [],
	visitItems: []
};

type Entry = { rows: ProfileRows; answered: number };

/**
 * One live query set for the active profile, kept open, with the rows of every
 * profile opened this session. A screen reads rows that are already there, so
 * it draws complete on its first frame and never flashes a skeleton for a
 * profile it has seen.
 */
class ProfileData {
	#entries = $state<Record<string, Entry>>({});
	#started = false;
	#account: string | null = null;

	get loaded(): boolean {
		const id = appState.activeProfileId;
		return !!id && this.loadedFor(id);
	}

	get appointments(): Appointment[] {
		return this.#rows('appointments');
	}

	get concernCategories(): ConcernCategory[] {
		return this.#rows('concernCategories');
	}

	get concernDoctors(): ConcernDoctor[] {
		return this.#rows('concernDoctors');
	}

	get concernEntries(): ConcernEntry[] {
		return this.#rows('concernEntries');
	}

	get concerns(): Concern[] {
		return this.#rows('concerns');
	}

	get doctors(): Doctor[] {
		return this.#rows('doctors');
	}

	get medicationChanges(): MedicationChange[] {
		return this.#rows('medicationChanges');
	}

	get medications(): Medication[] {
		return this.#rows('medications');
	}

	get pharmacies(): Pharmacy[] {
		return this.#rows('pharmacies');
	}

	get profileMembers(): ProfileMember[] {
		return this.#rows('profileMembers');
	}

	get visitConcerns(): VisitConcern[] {
		return this.#rows('visitConcerns');
	}

	get visitItems(): VisitItem[] {
		return this.#rows('visitItems');
	}

	/** True once every table of that profile has answered at least once. */
	loadedFor(id: string): boolean {
		const entry = this.#entries[id];
		return !!entry && entry.answered === ALL_ANSWERED;
	}

	membersFor(id: string): ProfileMember[] {
		return this.#entries[id]?.rows.profileMembers ?? EMPTY.profileMembers;
	}

	/** Opens the live queries. One call per page load, from SessionSync. */
	start() {
		if (this.#started || !browser) return;
		this.#started = true;
		$effect.root(() => {
			for (const key of TABLES) this.#watch(key);
			// A different account, or a sign out, starts with no rows at all.
			$effect(() => {
				const account = appState.accountId;
				if (this.#account !== null && this.#account !== account) this.reset();
				this.#account = account;
			});
			// A profile removed from the account takes its rows with it.
			$effect(() => {
				const ids = new Set(appState.profiles.map((profile) => profile.id));
				for (const id of Object.keys(this.#entries)) {
					if (!ids.has(id)) delete this.#entries[id];
				}
			});
		});
	}

	reset() {
		this.#entries = {};
	}

	#rows<K extends Table>(key: K): ProfileRows[K] {
		const id = appState.activeProfileId;
		if (!id) return EMPTY[key];
		return this.#entries[id]?.rows[key] ?? EMPTY[key];
	}

	#watch(key: Table) {
		// The id the query was built for. The query effect sets it before it
		// clears `.current`, so an answer is never filed under another profile.
		let owner = '';
		const sub = new QuerySubscription(() => {
			const id = appState.activeProfileId;
			owner = id ?? '';
			return id ? (QUERIES[key](id) as never) : undefined;
		});
		$effect(() => {
			const rows = sub.current;
			if (!owner || rows === undefined) return;
			this.#write(owner, key, rows as ProfileRows[typeof key]);
		});
	}

	// Untracked: the copy effect must not depend on the entry it fills, or every
	// write would schedule the same write again.
	#write<K extends Table>(id: string, key: K, rows: ProfileRows[K]) {
		untrack(() => {
			const entry = this.#entries[id] ?? { rows: { ...EMPTY }, answered: 0 };
			this.#entries[id] = {
				rows: { ...entry.rows, [key]: rows },
				answered: entry.answered | (1 << TABLES.indexOf(key))
			};
		});
	}
}

export const profileData = new ProfileData();
