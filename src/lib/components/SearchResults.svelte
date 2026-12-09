<script lang="ts">
	import { goto } from '$app/navigation';
	import { formatDate } from '$lib/dates.ts';
	import { buildIndex, searchChart } from '$lib/search.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { CARD_CLASS, ROW_CLASS } from '$lib/components/ui.ts';
	import { app } from '$lib/jazz.generated.ts';
	import { QuerySubscription } from 'jazz-tools/svelte';
	import Icon from './Icon.svelte';
	import { strings } from '$lib/strings.ts';

	let { query = '', onPick }: { query?: string; onPick: () => void } = $props();

	const doctors = new QuerySubscription(() =>
		appState.activeProfileId
			? app.doctors.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const appointments = new QuerySubscription(() =>
		appState.activeProfileId
			? app.appointments.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const medications = new QuerySubscription(() =>
		appState.activeProfileId
			? app.medications.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const concerns = new QuerySubscription(() =>
		appState.activeProfileId
			? app.concerns.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const entries = new QuerySubscription(() =>
		appState.activeProfileId
			? app.concernEntries.where({ profile_id: appState.activeProfileId })
			: undefined
	);

	const ready = $derived(
		doctors.current !== undefined &&
			appointments.current !== undefined &&
			medications.current !== undefined &&
			concerns.current !== undefined &&
			entries.current !== undefined
	);

	// The index follows the local rows, so typing never waits on the network.
	const index = $derived.by(() =>
		buildIndex({
			doctors: doctors.current ?? [],
			visits: appointments.current ?? [],
			medications: medications.current ?? [],
			concerns: concerns.current ?? [],
			entries: entries.current ?? [],
			visitTitle: (visit) => `${formatDate(visit.starts_at)} · ${visit.reason}`,
			entryTitle: (entry) => entry.note?.trim() || strings.common.severityLabel(entry.severity)
		})
	);
	const groups = $derived.by(() => (query.trim() ? searchChart(index, query) : []));
	const total = $derived(groups.reduce((count, group) => count + group.hits.length, 0));
</script>

<div
	class="fixed inset-x-0 top-[var(--header-total)] bottom-0 z-40 overflow-y-auto overscroll-contain bg-[#f7f7f5] dark:bg-[#121413]"
	role="region"
	aria-label={strings.a11y.searchResults}
>
	<div class="mx-auto w-full max-w-2xl px-4 pb-10 lg:max-w-3xl">
		{#if !ready}
			<div class="mt-3 space-y-2" role="status" aria-label={strings.a11y.loadingResults}>
				<div class="mt-skel h-14 rounded-2xl"></div>
				<div class="mt-skel h-14 rounded-2xl"></div>
			</div>
		{:else if !query.trim()}
			<p class="px-1 pt-3 text-[14px] mt-muted">{strings.app.searchHint}</p>
		{:else if total === 0}
			<p class="px-1 pt-3 text-[14px] mt-muted">{strings.app.searchNoMatch(query.trim())}</p>
		{:else}
			{#each groups as group (group.kind)}
				<p class="px-1 pt-4 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{group.label}
				</p>
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#each group.hits as hit (hit.kind + hit.id)}
						<button
							type="button"
							class="{ROW_CLASS} w-full text-left"
							onclick={() => {
								onPick?.();
								goto(hit.href);
							}}
						>
							<span class="min-w-0 flex-1">
								<span class="block truncate text-[15px] text-black dark:text-white">{hit.title}</span>
								<span class="block truncate text-[12px] mt-muted">{hit.snippet || hit.meta}</span>
							</span>
							<span class="shrink-0 text-icon-disabled">
								<Icon name="chevron-right" size={17} />
							</span>
						</button>
					{/each}
				</div>
			{/each}
		{/if}
	</div>
</div>
