<script lang="ts">
	import { goto } from '$app/navigation';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { byName, CARD_CLASS, initial, ROW_CLASS } from '$lib/components/ui.ts';
	import { strings } from '$lib/strings.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { app } from '$lib/jazz.generated.ts';
	import { QuerySubscription } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	// Doctors sit off the tab bar, so the list needs its own way back.
	onMount(() => ui.set({ title: strings.doctors.title, back: '/' }));

	const doctors = new QuerySubscription(() =>
		appState.activeProfileId
			? app.doctors.where({ profile_id: appState.activeProfileId })
			: undefined
	);

	let showArchived = $state(false);

	const rows = $derived(doctors.current);
	const active = $derived((rows ?? []).filter((d) => !d.archived).sort(byName));
	const archived = $derived((rows ?? []).filter((d) => d.archived).sort(byName));
</script>

<div class="flex items-center justify-between gap-3 px-4 pb-2">
	<p class="text-[13px] mt-muted">
		{rows === undefined ? strings.doctors.loadingText : strings.doctors.doctorCount(active.length)}
	</p>
	{#if appState.canEdit}
		<button type="button"
			onclick={() => goto('/doctors/new')}
			class="inline-flex items-center gap-1 h-11 px-4 rounded-full bg-accent-fill text-white text-[14px] font-medium"
		>
			<Icon name="plus" size={16} /> {strings.doctors.newDoctor}
		</button>
	{/if}
</div>

{#if rows === undefined}
	<div class="space-y-2 px-4" role="status" aria-label={strings.doctors.loading}>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else if active.length === 0 && archived.length === 0}
	<EmptyState
		icon="doctors"
		title={strings.doctors.emptyNoDoctors}
		text={appState.canEdit
			? strings.doctors.emptyNoDoctorsHint
			: strings.doctors.emptyNoDoctorsViewer}
	/>
{:else}
	<div class="px-4">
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
			{#if active.length === 0}
				<p class="px-4 py-5 text-[14px] mt-muted">{strings.doctors.emptyNoActive}</p>
			{/if}
		</div>

		{#if archived.length > 0}
			<button
				class="mt-3 w-full text-center text-[13px] mt-muted py-2"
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
	</div>
{/if}
