<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import MedLook from '$lib/components/MedLook.svelte';
	import { CARD_CLASS, ROW_CLASS } from '$lib/components/ui.ts';
	import { hasLook } from '$lib/med-look.ts';
	import { isCurrent, viewLabel, viewStatus } from '$lib/medications.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { strings } from '$lib/strings.ts';

	let showStopped = $state(false);

	const rows = $derived(profileData.medications);
	const current = $derived(
		rows
			.filter((med) => isCurrent(med))
			.slice()
			.sort((a, b) => a.name.localeCompare(b.name))
	);
	const stopped = $derived(
		rows
			.filter((med) => !isCurrent(med))
			.slice()
			.sort((a, b) => a.name.localeCompare(b.name))
	);
</script>

<div class="flex items-center justify-between gap-3 px-3 pb-2">
	<p class="text-[13px] mt-muted">
		{#if !profileData.loaded}{strings.medications.loadingCount}{:else}{strings.medications.medicineCount(
				current.length
			)}{/if}
	</p>
	{#if appState.canEdit}
		<button type="button"
			onclick={() => goto('/meds/new')}
			class="inline-flex items-center gap-1 h-11 px-3.5 rounded-full bg-accent-fill text-white text-[14px] font-medium active:brightness-95"
		>
			<Icon name="plus" size={16} /> {strings.medications.newMedication}
		</button>
	{/if}
</div>

{#if !profileData.loaded}
	<div class="space-y-2 px-3" role="status" aria-label={strings.medications.loadingAria}>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else if rows.length === 0}
	<EmptyState
		icon="meds"
		title={strings.medications.emptyTitle}
		text={appState.canEdit
			? strings.medications.emptyAddText
			: strings.medications.emptyNoMeds}
	/>
{:else}
	<div class="px-3">
		{#if current.length > 0}
			<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
				{#each current as med (med.id)}
					<button type="button" onclick={() => goto(`/meds/${med.id}`)} class={ROW_CLASS}>
						<span class="min-w-0 flex-1">
							<span class="flex min-w-0 items-center gap-1.5 text-[15px] font-medium text-black dark:text-white">
								{#if hasLook(med)}<MedLook shape={med.look_shape} colour={med.look_color} size={14} />{/if}
								<span class="truncate">{strings.medications.nameWithStrength(med.name, med.strength)}</span>
							</span>
							<span class="block text-[13px] mt-muted truncate">
								{strings.medications.doseLine(med.dosage, med.frequency)}
							</span>
						</span>
						{#if viewStatus(med) === 'paused'}
							<span
								class="shrink-0 text-[11px] font-medium text-black/50 dark:text-white/55 bg-black/[0.05] dark:bg-white/[0.08] rounded-full px-2 py-0.5"
							>
								{strings.medications.statusPaused}
							</span>
						{/if}
						<span class="shrink-0 text-icon-disabled">
							<Icon name="chevron-right" size={18} />
						</span>
					</button>
				{/each}
			</div>
		{:else}
			<p class="px-1 py-3 text-[14px] mt-muted">{strings.medications.noActiveMedicines}</p>
		{/if}

		{#if stopped.length > 0}
			<button
				class="mt-4 w-full flex items-center justify-between px-1 py-2 text-[13px] mt-muted active:bg-black/[0.03] dark:active:bg-white/[0.05]"
				onclick={() => (showStopped = !showStopped)}
			>
				<span>{strings.medications.stoppedToggle(stopped.length)}</span>
				<span class="flex items-center gap-1">
					{showStopped ? strings.medications.hide : strings.medications.show}
					<span
						class="transition-transform {showStopped ? 'rotate-180' : ''} inline-flex"
					>
						<Icon name="chevron-down" size={15} />
					</span>
				</span>
			</button>

			{#if showStopped}
				<div
					class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]"
				>
					{#each stopped as med (med.id)}
						<button type="button" onclick={() => goto(`/meds/${med.id}`)} class={ROW_CLASS}>
							<span class="min-w-0 flex-1">
								<span class="block text-[15px] font-medium text-black dark:text-white truncate">
									{strings.medications.nameWithStrength(med.name, med.strength)}
								</span>
								<span class="block text-[13px] mt-muted truncate">
									{strings.medications.doseLine(med.dosage, med.frequency)}
								</span>
							</span>
							<span class="shrink-0 text-[11px] mt-muted">{viewLabel(viewStatus(med))}</span>
							<span class="shrink-0 text-icon-disabled">
								<Icon name="chevron-right" size={18} />
							</span>
						</button>
					{/each}
				</div>
			{/if}
		{/if}
	</div>
{/if}
