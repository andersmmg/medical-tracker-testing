<script lang="ts">
	import { goto } from '$app/navigation';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { CARD_CLASS, ROW_CLASS } from '$lib/components/ui.ts';
	import { app } from '$lib/jazz.generated.ts';
	import { isCurrent, viewLabel, viewStatus } from '$lib/medications.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { QuerySubscription } from 'jazz-tools/svelte';

	const medications = new QuerySubscription(() =>
		appState.activeProfileId
			? app.medications.where({ profile_id: appState.activeProfileId })
			: undefined
	);

	let showStopped = $state(false);

	const rows = $derived(medications.current);
	const current = $derived(
		(rows ?? [])
			.filter((med) => isCurrent(med))
			.slice()
			.sort((a, b) => a.name.localeCompare(b.name))
	);
	const stopped = $derived(
		(rows ?? [])
			.filter((med) => !isCurrent(med))
			.slice()
			.sort((a, b) => a.name.localeCompare(b.name))
	);
</script>

<div class="flex items-center justify-between gap-3 px-4 pb-2">
	<p class="text-[13px] mt-muted">
		{#if rows === undefined}Loading…{:else}{current.length}
			{current.length === 1 ? 'medicine' : 'medicines'}{/if}
	</p>
	{#if appState.canEdit}
		<button type="button"
			onclick={() => goto('/meds/new')}
			class="inline-flex items-center gap-1 h-11 px-4 rounded-full bg-accent-fill text-white text-[14px] font-medium"
		>
			<Icon name="plus" size={16} /> New medication
		</button>
	{/if}
</div>

{#if rows === undefined}
	<div class="space-y-2 px-4" role="status" aria-label="Loading">
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else if rows.length === 0}
	<EmptyState
		icon="meds"
		title="Nothing here yet"
		text={appState.canEdit
			? 'Add a medicine and write the prescription as it appears on the label.'
			: 'No medications have been added to this profile.'}
	/>
{:else}
	<div class="px-4">
		{#if current.length > 0}
			<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
				{#each current as med (med.id)}
					<button type="button" onclick={() => goto(`/meds/${med.id}`)} class={ROW_CLASS}>
						<span class="min-w-0 flex-1">
							<span class="block text-[15px] font-medium text-black dark:text-white truncate">
								{med.name}{med.strength ? ` ${med.strength}` : ''}
							</span>
							<span class="block text-[13px] mt-muted truncate">
								{med.dosage} · {med.frequency}
							</span>
						</span>
						{#if viewStatus(med) === 'paused'}
							<span
								class="shrink-0 text-[11px] font-medium text-black/50 dark:text-white/55 bg-black/[0.05] dark:bg-white/[0.08] rounded-full px-2 py-0.5"
							>
								Paused
							</span>
						{/if}
						<span class="text-black/20 dark:text-white/25 shrink-0">
							<Icon name="chevron-right" size={18} />
						</span>
					</button>
				{/each}
			</div>
		{:else}
			<p class="px-1 py-3 text-[14px] mt-muted">No active medicines.</p>
		{/if}

		{#if stopped.length > 0}
			<button
				class="mt-4 w-full flex items-center justify-between px-1 py-2 text-[13px] mt-muted"
				onclick={() => (showStopped = !showStopped)}
			>
				<span>Stopped ({stopped.length})</span>
				<span class="flex items-center gap-1">
					{showStopped ? 'Hide' : 'Show'}
					<span
						class="transition-transform {showStopped ? 'rotate-180' : ''} inline-flex"
					>
						<Icon name="chevron-down" size={15} />
					</span>
				</span>
			</button>

			{#if showStopped}
				<div
					class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07] opacity-80"
				>
					{#each stopped as med (med.id)}
						<button type="button" onclick={() => goto(`/meds/${med.id}`)} class={ROW_CLASS}>
							<span class="min-w-0 flex-1">
								<span class="block text-[15px] font-medium text-black dark:text-white truncate">
									{med.name}{med.strength ? ` ${med.strength}` : ''}
								</span>
								<span class="block text-[13px] mt-muted truncate">
									{med.dosage} · {med.frequency}
								</span>
							</span>
							<span class="shrink-0 text-[11px] mt-muted">{viewLabel(viewStatus(med))}</span>
							<span class="text-black/20 dark:text-white/25 shrink-0">
								<Icon name="chevron-right" size={18} />
							</span>
						</button>
					{/each}
				</div>
			{/if}
		{/if}
	</div>
{/if}
