<script lang="ts">
	import { formatDate } from '$lib/dates.ts';
	import { buildIndex, searchChart } from '$lib/search.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { app } from '$lib/jazz.generated.ts';
	import { QuerySubscription } from 'jazz-tools/svelte';
	import Icon from './Icon.svelte';

	let query = $state('');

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
			entryTitle: (entry) => entry.note?.trim() || `Severity ${entry.severity}`
		})
	);
	const groups = $derived.by(() => (query.trim() ? searchChart(index, query) : []));
	const total = $derived(groups.reduce((count, group) => count + group.hits.length, 0));

	function clear() {
		query = '';
	}

	function onKey(event: KeyboardEvent) {
		if (event.key === 'Escape') clear();
	}
</script>

<div class="relative">
	<label
		class="flex h-11 items-center gap-2 rounded-xl border border-black/[0.06] bg-black/[0.04] px-3 dark:border-white/[0.08] dark:bg-white/[0.07]"
	>
		<span class="shrink-0 text-black/40 dark:text-white/45"><Icon name="search" size={17} /></span>
		<input
			type="text"
			class="min-w-0 flex-1 bg-transparent text-[15px] text-black placeholder:text-black/35 focus:outline-none dark:text-white dark:placeholder:text-white/35"
			placeholder="Search this chart"
			aria-label="Search this chart"
			enterkeyhint="search"
			autocomplete="off"
			spellcheck="false"
			bind:value={query}
			onkeydown={onKey}
		/>
		{#if query}
			<button
				type="button"
				class="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-black/35 active:bg-black/[0.06] dark:text-white/45 dark:active:bg-white/[0.1]"
				aria-label="Clear search"
				onclick={clear}
			>
				<Icon name="close" size={15} />
			</button>
		{/if}
	</label>

	{#if query.trim()}
		<div
			class="absolute inset-x-0 top-full z-20 mt-2 max-h-[62vh] overflow-y-auto rounded-2xl border border-black/[0.07] bg-white shadow-[0_10px_30px_rgba(20,30,28,0.14)] dark:border-white/[0.1] dark:bg-[#1c1f1e] mt-scroll"
			role="region"
			aria-label="Search results"
		>
			{#if !ready}
				<div class="space-y-2 p-3">
					<div class="mt-skel h-11 rounded-xl"></div>
					<div class="mt-skel h-11 rounded-xl"></div>
				</div>
			{:else if total === 0}
				<p class="px-4 py-6 text-center text-[14px] mt-muted">
					Nothing matches “{query.trim()}”.
				</p>
			{:else}
				{#each groups as group (group.kind)}
					<p class="px-4 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						{group.label}
					</p>
					{#each group.hits as hit (hit.kind + hit.id)}
						<a
							href={hit.href}
							class="flex items-center gap-3 px-4 py-2.5 active:bg-black/[0.04] dark:active:bg-white/[0.06]"
							onclick={clear}
						>
							<span class="min-w-0 flex-1">
								<span class="block truncate text-[15px] text-black dark:text-white">
									{hit.title}
								</span>
								<span class="block truncate text-[12px] mt-muted">
									{hit.snippet || hit.meta}
								</span>
							</span>
							<span class="shrink-0 text-black/20 dark:text-white/25">
								<Icon name="chevron-right" size={17} />
							</span>
						</a>
					{/each}
				{/each}
				<div class="h-2"></div>
			{/if}
		</div>
	{/if}
</div>
