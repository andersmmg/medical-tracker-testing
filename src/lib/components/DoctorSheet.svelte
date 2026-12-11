<script lang="ts">
	import AppSheet from './AppSheet.svelte';
	import DoctorForm from './DoctorForm.svelte';
	import DoctorShareSheet from './DoctorShareSheet.svelte';
	import Icon from './Icon.svelte';
	import { shareDoctor, writableProfileIds } from '$lib/data/doctors.ts';
	import type { Doctor, Profile } from '$lib/jazz.generated.ts';
	import { app } from '$lib/jazz.generated.ts';
	import { sheetDrag } from '$lib/sheet-drag.ts';
	import { strings } from '$lib/strings.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { getDb } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	/**
	 * One doctor picker for every form. Single picks close it; multi picks stay
	 * open so a concern can name several. A shared doctor is added to this
	 * profile first, so the record always points at a row here.
	 */
	let {
		open = $bindable(false),
		selected = [],
		multi = false,
		allowNone = false,
		noneLabel = '',
		onPick,
		onToggle,
		onClear
	}: {
		open?: boolean;
		selected?: string[];
		multi?: boolean;
		allowNone?: boolean;
		noneLabel?: string;
		onPick?: (doctor: Doctor) => void;
		onToggle?: (doctor: Doctor) => void;
		onClear?: () => void;
	} = $props();

	const db = getDb();

	type Shared = { doctor: Doctor; profile: Profile };

	let view = $state<'list' | 'new'>('list');
	let query = $state('');
	let shared = $state<Shared[]>([]);
	/** The visible viewport above the keyboard, and where it starts. */
	let viewportHeight = $state(0);
	let viewportTop = $state(0);
	/** The viewport as the sheet opened: the keyboard is measured from here. */
	let openHeight = $state(0);

	let shareOpen = $state(false);
	let shareSource = $state<Doctor | null>(null);
	let writable = $state<Set<string>>(new Set());

	const local = $derived(
		profileData.doctors
			.filter((doctor) => !doctor.archived || selected.includes(doctor.id))
			.slice()
			.sort((a, b) => a.name.localeCompare(b.name))
	);
	const empty = $derived(local.length === 0);
	const term = $derived(query.trim().toLowerCase());

	function matches(doctor: Doctor): boolean {
		if (!term) return true;
		return [doctor.name, doctor.specialty ?? '', doctor.organisation ?? '']
			.join(' ')
			.toLowerCase()
			.includes(term);
	}

	const localRows = $derived(local.filter(matches));
	const sharedRows = $derived(
		empty ? [] : shared.filter((item) => matches(item.doctor))
	);
	const nothingMatches = $derived(
		!empty && term.length > 0 && localRows.length === 0 && sharedRows.length === 0
	);
	const shareProfiles = $derived(
		appState.profiles.filter(
			(profile) => profile.id !== appState.activeProfileId && writable.has(profile.id)
		)
	);

	// The search field waits for a tap, so the sheet opens with the keyboard
	// down. When the keyboard comes up the sheet takes the view above it, and
	// when it goes the sheet returns to its partial height.
	const keyboard = $derived(openHeight > 0 && openHeight - viewportHeight > 120);
	const panelStyle = $derived(
		keyboard
			? `padding-bottom: ${Math.max(0, window.innerHeight - viewportTop - viewportHeight)}px`
			: ''
	);
	const panelHeight = $derived(
		keyboard ? `${Math.max(240, viewportHeight - 8)}px` : '76vh'
	);

	onMount(() => {
		const vv = window.visualViewport;
		const sync = () => {
			viewportHeight = vv?.height ?? window.innerHeight;
			viewportTop = vv?.offsetTop ?? 0;
		};
		sync();
		vv?.addEventListener('resize', sync);
		vv?.addEventListener('scroll', sync);
		window.addEventListener('resize', sync);
		return () => {
			vv?.removeEventListener('resize', sync);
			vv?.removeEventListener('scroll', sync);
			window.removeEventListener('resize', sync);
		};
	});

	$effect(() => {
		if (!open) return;
		const height = window.visualViewport?.height ?? window.innerHeight;
		const top = window.visualViewport?.offsetTop ?? 0;
		viewportHeight = height;
		viewportTop = top;
		openHeight = height;
	});

	// The shared doctors from the other profiles, one row per link. A link this
	// profile already has is left to the list above.
	$effect(() => {
		if (!open || view !== 'list') return;
		const used = new Set(
			profileData.doctors.map((doctor) => doctor.link_id).filter((id) => !!id)
		);
		const profiles = appState.profiles.filter(
			(profile) => profile.id !== appState.activeProfileId
		);
		let live = true;
		void Promise.all(
			profiles.map(async (profile) => {
				const rows = await db.all(app.doctors.where({ profile_id: profile.id }));
				return { profile, rows };
			})
		).then((answers) => {
			if (!live) return;
			const seen = new Set<string>();
			const found: Shared[] = [];
			for (const { profile, rows } of answers) {
				for (const doctor of rows) {
					if (doctor.archived || !doctor.link_id) continue;
					if (used.has(doctor.link_id) || seen.has(doctor.link_id)) continue;
					seen.add(doctor.link_id);
					found.push({ doctor, profile });
				}
			}
			found.sort(
				(a, b) =>
					a.doctor.name.localeCompare(b.doctor.name) ||
					a.profile.name.localeCompare(b.profile.name)
			);
			shared = found;
		});
		return () => {
			live = false;
		};
	});

	$effect(() => {
		if (!open) {
			view = 'list';
			query = '';
			shareOpen = false;
			shareSource = null;
		}
	});

	function close() {
		open = false;
	}

	function choose(doctor: Doctor) {
		if (multi) {
			onToggle?.(doctor);
			return;
		}
		onPick?.(doctor);
		close();
	}

	function chooseShared(item: Shared) {
		const profileId = appState.activeProfileId;
		if (!profileId) return;
		const existing = profileData.doctors.find(
			(doctor) => doctor.link_id === item.doctor.link_id
		);
		const here = existing ?? shareDoctor(db, item.doctor, profileId);
		choose(here);
	}

	function chooseNone() {
		onClear?.();
		close();
	}

	function startNew() {
		view = 'new';
	}

	function saved(doctor: Doctor) {
		view = 'list';
		if (multi) onToggle?.(doctor);
		else onPick?.(doctor);
		close();
	}

	async function startShare(doctor: Doctor) {
		shareSource = doctor;
		shareOpen = true;
		const account = appState.accountId;
		if (!account) {
			writable = new Set();
			return;
		}
		writable = await writableProfileIds(db, account);
	}
</script>

<AppSheet opened={open} onBackdropClick={close} class="pb-safe" style={panelStyle}>
	<div
		class="mx-auto flex max-h-[76vh] w-full max-w-2xl flex-col"
		style="max-height: {panelHeight}"
		use:sheetDrag={{ onClose: close }}
	>
		<div class="pt-2.5 pb-1 flex justify-center">
			<div class="h-1 w-9 rounded-full bg-black/15 dark:bg-white/20"></div>
		</div>

		<div class="flex items-center justify-between px-5 pt-2 pb-1">
			{#if view === 'new'}
				<button
					class="-ml-2 flex h-11 items-center gap-1 pl-2 pr-1 text-[15px] font-medium text-accent"
					onclick={() => (view = 'list')}
				>
					<Icon name="back" size={17} /> {strings.a11y.back}
				</button>
				<h2 class="text-[17px] font-semibold text-black dark:text-white">
					{strings.doctors.newDoctor}
				</h2>
			{:else}
				<h2 class="text-[17px] font-semibold text-black dark:text-white">
					{strings.visits.pickADoctor}
				</h2>
				<button class="h-11 px-1 text-[15px] font-medium text-accent" onclick={close}>
					{strings.nav.close}
				</button>
			{/if}
		</div>

		{#if view === 'new'}
			<div class="min-h-0 flex-1 overflow-y-auto pb-4">
				<DoctorForm embedded onSaved={saved} />
			</div>
		{:else}
			{#if !empty}
				<div class="px-4 pb-2 pt-1">
					<div
						class="flex items-center gap-2 rounded-xl bg-black/[0.04] px-3 dark:bg-white/[0.07]"
					>
						<Icon name="search" size={16} class="shrink-0 text-icon-muted" />
						<input
							bind:value={query}
							type="search"
							autocomplete="off"
							placeholder={strings.doctors.searchDoctors}
							aria-label={strings.doctors.searchDoctors}
							class="h-11 min-w-0 flex-1 bg-transparent text-[15px] text-black outline-none placeholder:text-black/30 dark:text-white dark:placeholder:text-white/30"
						/>
						{#if query}
							<button
								type="button"
								class="flex h-11 w-11 items-center justify-center text-icon-muted"
								aria-label={strings.a11y.clearField(strings.doctors.searchDoctors)}
								onclick={() => (query = '')}
							>
								<Icon name="close" size={15} />
							</button>
						{/if}
					</div>
				</div>
			{/if}

			<div class="min-h-0 flex-1 overflow-y-auto px-4">
				{#if empty}
					<p class="px-1 py-3 text-[13px] mt-muted">{strings.concerns.noDoctors}</p>
				{:else if nothingMatches}
					<p class="px-1 py-3 text-[13px] mt-muted">
						{strings.app.searchNoMatch(query.trim())}
					</p>
				{:else}
					{#if localRows.length > 0}
						<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
							{strings.doctors.thisProfile}
						</p>
						<div
							class="divide-y divide-black/[0.05] overflow-hidden rounded-2xl bg-black/[0.035] dark:divide-white/[0.07] dark:bg-white/[0.06]"
						>
							{#each localRows as doctor (doctor.id)}
								<div class="flex items-center">
									<button
										type="button"
										onclick={() => choose(doctor)}
										aria-pressed={selected.includes(doctor.id)}
										class="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-4 py-2 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
									>
										<span class="min-w-0 flex-1">
											<span class="block truncate text-[15px] font-medium text-black dark:text-white">
												{doctor.name}
											</span>
											{#if doctor.specialty || doctor.organisation}
												<span class="block truncate text-[12px] mt-muted">
													{[doctor.specialty, doctor.organisation]
														.filter(Boolean)
														.join(' · ')}
												</span>
											{/if}
										</span>
										{#if selected.includes(doctor.id)}
											<span class="shrink-0 text-accent">
												<Icon name="check" size={18} />
											</span>
										{/if}
									</button>
									<button
										type="button"
										class="mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-icon-muted active:bg-black/[0.05] dark:active:bg-white/[0.08]"
										aria-label={`${strings.doctors.share}: ${doctor.name}`}
										onclick={() => startShare(doctor)}
									>
										<Icon name="users" size={17} />
									</button>
								</div>
							{/each}
						</div>
					{/if}

					{#if sharedRows.length > 0}
						<p
							class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted {localRows.length >
							0
								? 'pt-4'
								: ''}"
						>
							{strings.doctors.sharedProfiles}
						</p>
						<p class="px-1 pb-2 text-[12px] mt-muted">{strings.doctors.sharedPick}</p>
						<div
							class="divide-y divide-black/[0.05] overflow-hidden rounded-2xl bg-black/[0.035] dark:divide-white/[0.07] dark:bg-white/[0.06]"
						>
							{#each sharedRows as item (item.doctor.id)}
								<button
									type="button"
									onclick={() => chooseShared(item)}
									class="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
								>
									<span class="min-w-0 flex-1">
										<span class="block truncate text-[15px] font-medium text-black dark:text-white">
											{item.doctor.name}
										</span>
										<span class="block truncate text-[12px] mt-muted">
											{item.profile.name}
										</span>
									</span>
									<span class="shrink-0 text-icon-disabled">
										<Icon name="chevron-right" size={17} />
									</span>
								</button>
							{/each}
						</div>
					{/if}
				{/if}
			</div>

			<div class="mt-2 border-t border-black/[0.06] px-4 py-2 dark:border-white/[0.08]">
				{#if allowNone && !empty}
					<button
						type="button"
						class="flex min-h-11 w-full items-center gap-3 px-1 text-left text-[15px] text-black/70 dark:text-white/75"
						onclick={chooseNone}
					>
						<span class="flex h-8 w-8 items-center justify-center rounded-full bg-black/[0.04] text-icon-muted dark:bg-white/[0.08]">
							<Icon name="close" size={16} />
						</span>
						{noneLabel}
					</button>
				{/if}
				<button
					type="button"
					class="flex min-h-12 w-full items-center gap-3 px-1 text-left"
					onclick={startNew}
				>
					<span
						class="flex h-8 w-8 items-center justify-center rounded-full bg-accent/10 text-accent dark:bg-accent/[0.14]"
					>
						<Icon name="plus" size={18} />
					</span>
					<span class="flex-1 text-[15px] font-medium text-black dark:text-white">
						{strings.doctors.addNew}
					</span>
				</button>
			</div>
		{/if}
	</div>
</AppSheet>

{#if shareSource}
	<DoctorShareSheet
		bind:open={shareOpen}
		doctor={shareSource}
		profiles={shareProfiles}
		onDone={() => (shareOpen = false)}
	/>
{/if}
