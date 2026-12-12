<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { CARD_CLASS, initial, ROW_CLASS } from '$lib/components/ui.ts';
	import { strings } from '$lib/strings.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { onMount } from 'svelte';

	// Pharmacies sit off the tab bar, so the list needs its own way back.
	onMount(() => ui.set({ title: strings.pharmacies.title, back: '/' }));

	const rows = $derived(
		profileData.pharmacies.slice().sort((a, b) => a.name.localeCompare(b.name))
	);
</script>

<div class="flex items-center justify-between gap-3 px-3 pb-2">
	<p class="text-[13px] mt-muted">
		{profileData.loaded
			? strings.pharmacies.count(rows.length)
			: strings.doctors.loadingText}
	</p>
	{#if appState.canEdit}
		<button type="button"
			onclick={() => goto('/pharmacies/new')}
			class="inline-flex items-center gap-1 h-11 px-3.5 rounded-full bg-accent-fill text-white text-[14px] font-medium active:brightness-95"
		>
			<Icon name="plus" size={16} /> {strings.pharmacies.newPharmacy}
		</button>
	{/if}
</div>

{#if !profileData.loaded}
	<div class="space-y-2 px-3" role="status" aria-label={strings.doctors.loading}>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else if rows.length === 0}
	<EmptyState
		icon="pin"
		title={strings.pharmacies.emptyNoPharmacies}
		text={appState.canEdit ? strings.pharmacies.emptyHint : strings.doctors.emptyNoDoctorsViewer}
	/>
{:else}
	<div class="px-3">
		<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			{#each rows as pharmacy (pharmacy.id)}
				<button type="button" onclick={() => goto(`/pharmacies/${pharmacy.id}`)} class={ROW_CLASS}>
					<span
						class="w-9 h-9 rounded-full shrink-0 bg-accent/10 dark:bg-accent/[0.14] text-accent flex items-center justify-center text-[15px] font-semibold"
					>
						{initial(pharmacy.name)}
					</span>
					<span class="min-w-0 flex-1">
						<span class="block text-[15px] font-medium text-black dark:text-white truncate">
							{pharmacy.name}
						</span>
						{#if pharmacy.phone || pharmacy.address}
							<span class="block text-[12px] mt-muted truncate">
								{[pharmacy.phone, pharmacy.address].filter(Boolean).join(' · ')}
							</span>
						{/if}
					</span>
					<span class="text-icon-disabled shrink-0">
						<Icon name="chevron-right" size={18} />
					</span>
				</button>
			{/each}
		</div>
	</div>
{/if}
