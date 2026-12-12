<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { byName, CARD_CLASS, initial, ROW_CLASS } from '$lib/components/ui.ts';
	import { syncDoctors } from '$lib/data/doctors.ts';
	import type { Doctor, Profile } from '$lib/jazz.generated.ts';
	import { strings } from '$lib/strings.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { sharedVisits } from '$lib/stores/shared-visits.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { getDb } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	const db = getDb();

	// Doctors sit off the tab bar, so the list needs its own way back.
	onMount(() => ui.set({ title: strings.doctors.title, back: '/' }));

	let showArchived = $state(false);

	// A newer edit made in another account is copied here when the list opens.
	$effect(() => {
		const account = appState.accountId;
		const ids = appState.profiles.map((profile) => profile.id);
		if (!account || ids.length === 0) return;
		void syncDoctors(db, account, ids);
	});

	const rows = $derived(profileData.doctors);
	const active = $derived(rows.filter((d) => !d.archived).sort(byName));
	const archived = $derived(rows.filter((d) => d.archived).sort(byName));

	type Shared = { doctor: Doctor; profiles: Profile[] };

	/**
	 * Linked, unarchived doctors from the picked profiles, one per link. A link
	 * this profile already has stays in its own list above.
	 */
	const shared = $derived.by(() => {
		if (!sharedVisits.usable || !sharedVisits.ready) return [];
		const used = new Set(rows.map((doctor) => doctor.link_id).filter((id) => !!id));
		const byLink = new Map<string, Shared>();
		for (const doctor of sharedVisits.doctors) {
			if (doctor.archived || !doctor.link_id || used.has(doctor.link_id)) continue;
			const profile = appState.profiles.find((row) => row.id === doctor.profile_id);
			if (!profile) continue;
			const found = byLink.get(doctor.link_id);
			if (found) {
				if (!found.profiles.some((row) => row.id === profile.id)) found.profiles.push(profile);
			} else {
				byLink.set(doctor.link_id, { doctor, profiles: [profile] });
			}
		}
		const list = [...byLink.values()];
		for (const item of list) item.profiles.sort((a, b) => a.name.localeCompare(b.name));
		return list.sort((a, b) => byName(a.doctor, b.doctor));
	});

	const ready = $derived(
		profileData.loaded && (sharedVisits.usable ? sharedVisits.ready : true)
	);
	const count = $derived(active.length + shared.length);
</script>

<div class="flex items-center justify-between gap-3 px-3 pb-2">
	<p class="text-[13px] mt-muted">
		{ready ? strings.doctors.doctorCount(count) : strings.doctors.loadingText}
	</p>
	{#if appState.canEdit}
		<button type="button"
			onclick={() => goto('/doctors/new')}
			class="inline-flex items-center gap-1 h-11 px-3.5 rounded-full bg-accent-fill text-white text-[14px] font-medium active:brightness-95"
		>
			<Icon name="plus" size={16} /> {strings.doctors.newDoctor}
		</button>
	{/if}
</div>

{#if !ready}
	<div class="space-y-2 px-3" role="status" aria-label={strings.doctors.loading}>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else if active.length === 0 && archived.length === 0 && shared.length === 0}
	<EmptyState
		icon="doctors"
		title={strings.doctors.emptyNoDoctors}
		text={appState.canEdit
			? strings.doctors.emptyNoDoctorsHint
			: strings.doctors.emptyNoDoctorsViewer}
	/>
{:else}
	<div class="px-3">
		{#if active.length > 0}
			<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
				{#each active as doctor (doctor.id)}
					<button type="button" onclick={() => goto(`/doctors/${doctor.id}`)} class={ROW_CLASS}>
						<span
							class="w-9 h-9 rounded-full shrink-0 bg-accent/10 dark:bg-accent/[0.14] text-accent flex items-center justify-center text-[15px] font-semibold"
						>
							{initial(doctor.name)}
						</span>
						<span class="min-w-0 flex-1">
							<span class="block text-[15px] font-medium text-black dark:text-white truncate">
								{doctor.name}
							</span>
							{#if doctor.specialty || doctor.organisation}
								<span class="block text-[12px] mt-muted truncate">
									{[doctor.specialty, doctor.organisation].filter(Boolean).join(' · ')}
								</span>
							{/if}
						</span>
						<span class="text-icon-disabled shrink-0">
							<Icon name="chevron-right" size={18} />
						</span>
					</button>
				{/each}
			</div>
		{:else if archived.length > 0}
			<p class="px-1 text-[13px] mt-muted">{strings.doctors.emptyNoActive}</p>
		{/if}

		{#if archived.length > 0}
			<button
				class="mt-3 w-full text-center text-[13px] mt-muted py-2 active:bg-black/[0.03] dark:active:bg-white/[0.05]"
				onclick={() => (showArchived = !showArchived)}
			>
				{strings.doctors.archivedToggle(archived.length, showArchived)}
			</button>

			{#if showArchived}
				<div
					class="mt-1 {CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]"
				>
					{#each archived as doctor (doctor.id)}
						<button type="button" onclick={() => goto(`/doctors/${doctor.id}`)} class={ROW_CLASS}>
							<span
								class="w-9 h-9 rounded-full shrink-0 bg-black/[0.05] dark:bg-white/[0.08] text-black/45 dark:text-white/50 flex items-center justify-center text-[15px] font-semibold"
							>
								{initial(doctor.name)}
							</span>
							<span class="min-w-0 flex-1">
								<span class="block text-[15px] font-medium text-black dark:text-white truncate">
									{doctor.name}
								</span>
								<span class="block text-[12px] mt-muted">{strings.doctors.archived}</span>
							</span>
						</button>
					{/each}
				</div>
			{/if}
		{/if}

		{#if shared.length > 0}
			<p
				class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted {active.length >
					0 || archived.length > 0
					? 'pt-4'
					: ''}"
			>
				{strings.doctors.sharedProfiles}
			</p>
			<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
				{#each shared as item (item.doctor.link_id)}
					<button
						type="button"
						onclick={() => goto(`/doctors/${item.doctor.id}`)}
						class={ROW_CLASS}
					>
						<span
							class="w-9 h-9 rounded-full shrink-0 bg-accent/10 dark:bg-accent/[0.14] text-accent flex items-center justify-center text-[15px] font-semibold"
						>
							{initial(item.doctor.name)}
						</span>
						<span class="min-w-0 flex-1">
							<span class="block text-[15px] font-medium text-black dark:text-white truncate">
								{item.doctor.name}
							</span>
							{#if item.doctor.specialty || item.doctor.organisation}
								<span class="block text-[12px] mt-muted truncate">
									{[item.doctor.specialty, item.doctor.organisation]
										.filter(Boolean)
										.join(' · ')}
								</span>
							{/if}
							<span class="mt-1 flex min-w-0 flex-wrap items-center gap-1.5">
								{#each item.profiles as profile (profile.id)}
									<span
										class="inline-flex max-w-full items-center gap-1.5 rounded-full bg-black/[0.04] dark:bg-white/[0.08] px-2 py-0.5"
									>
										<span
											class="h-1.5 w-1.5 shrink-0 rounded-full"
											style="background-color: {profile.colour}"
										></span>
										<span
											class="truncate text-[11px] font-medium text-black/60 dark:text-white/65"
											>{profile.name}</span
										>
									</span>
								{/each}
							</span>
						</span>
						<span class="text-icon-disabled shrink-0">
							<Icon name="chevron-right" size={18} />
						</span>
					</button>
				{/each}
			</div>
		{/if}
	</div>
{/if}
