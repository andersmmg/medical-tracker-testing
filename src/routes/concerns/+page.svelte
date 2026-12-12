<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import QuietMark from '$lib/components/QuietMark.svelte';
	import { CARD_CLASS, ROW_CLASS } from '$lib/components/ui.ts';
	import {
		currentSeverity,
		isQuiet,
		lastActivity,
		lastEntryText,
		severityWord
	} from '$lib/concerns.ts';
	import { ensureDefaultCategories } from '$lib/data/concerns.ts';
	import { daysFromToday } from '$lib/dates.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { getDb } from 'jazz-tools/svelte';

	const db = getDb();

	const categories = $derived(profileData.concernCategories);
	const concerns = $derived(profileData.concerns);
	const entries = $derived(profileData.concernEntries);

	let filter = $state<string>('all');
	let showClosed = $state(false);

	// A new profile gets the starting list once, the first time this tab opens.
	$effect(() => {
		if (!appState.canEdit || !appState.activeProfileId) return;
		if (!profileData.loaded) return;
		if (categories.length === 0) ensureDefaultCategories(db, appState.activeProfileId);
	});

	const categoryRows = $derived(categories.slice().sort((a, b) => a.sort_order - b.sort_order));
	const categoryById = $derived(new Map(categoryRows.map((category) => [category.id, category])));

	const allConcerns = $derived(concerns);
	const entriesFor = $derived((concernId: string) =>
		entries.filter((entry) => entry.concern_id === concernId)
	);

	const visible = $derived(
		allConcerns.filter((concern) => filter === 'all' || concern.category_id === filter)
	);

	function byNewest(
		a: (typeof allConcerns)[number],
		b: (typeof allConcerns)[number]
	): number {
		const at = lastActivity(a, entriesFor(a.id))?.getTime() ?? 0;
		const bt = lastActivity(b, entriesFor(b.id))?.getTime() ?? 0;
		return bt - at || a.title.localeCompare(b.title);
	}

	const active = $derived(
		visible
			.filter((concern) => concern.status === 'active')
			.slice()
			.sort(byNewest)
	);
	const closed = $derived(
		visible
			.filter((concern) => concern.status !== 'active')
			.slice()
			.sort(byNewest)
	);

	/** Active concerns grouped by category, in the owner's order. Empty groups are dropped. */
	const groups = $derived(
		categoryRows
			.map((category) => ({
				category,
				rows: active.filter((concern) => concern.category_id === category.id)
			}))
			.filter((group) => group.rows.length > 0)
	);

	const orphanRows = $derived(
		active.filter((concern) => !categoryById.has(concern.category_id))
	);

	function severityText(severity: number): string {
		return strings.concerns.severityText(severity, severityWord(severity));
	}

	function daysText(concernId: string): string {
		const entryList = entriesFor(concernId);
		if (entryList.length > 0) return lastEntryText(entryList);
		return strings.concerns.noEntries;
	}

	function ageColour(concernId: string): string {
		const latest = lastActivity(
			allConcerns.find((row) => row.id === concernId) ?? { started_on: null },
			entriesFor(concernId)
		);
		if (!latest) return 'text-black/40 dark:text-white/45';
		const days = -daysFromToday(latest);
		if (days <= 2) return 'text-accent';
		return 'text-black/45 dark:text-white/50';
	}
</script>

<div class="flex h-[52px] items-center justify-between gap-3 px-3 pb-2">
	<p class="text-[13px] mt-muted">
		{#if !profileData.loaded}{strings.concerns.loadingText}{:else}{strings.concerns.openCount(
				active.length
			)}{/if}
	</p>
	{#if appState.canEdit}
		<button type="button"
			onclick={() => goto('/concerns/new')}
			class="inline-flex items-center gap-1 h-11 px-3.5 rounded-full bg-accent-fill text-white text-[14px] font-medium active:brightness-95"
		>
			<Icon name="plus" size={16} /> {strings.concerns.newConcern}
		</button>
	{/if}
</div>

{#snippet categoryPills()}
	{#each categoryRows as category (category.id)}
		<button
			class="shrink-0 h-10 pl-2.5 pr-3.5 rounded-full text-[13px] font-medium inline-flex items-center gap-1.5 {filter ===
			category.id
				? 'bg-black/[0.08] dark:bg-white/[0.14] text-black dark:text-white active:bg-black/[0.12] dark:active:bg-white/[0.18]'
				: 'bg-black/[0.035] dark:bg-white/[0.05] text-black/55 dark:text-white/60 active:bg-black/[0.06] dark:active:bg-white/[0.09]'}"
			onclick={() => (filter = category.id)}
		>
			<span class="w-2 h-2 rounded-full" style="background-color: {category.colour}"></span>
			{category.name}
		</button>
	{/each}
{/snippet}

<!-- The pill row keeps its 52px from the first frame: the pills fill it in
     place, and a waiting profile shows pill-shaped placeholders. -->
<div
	class="flex h-[52px] items-start gap-2 overflow-x-auto px-3 pb-3 [scrollbar-width:none]"
	data-pill-row
>
	<button
		class="shrink-0 h-10 px-3.5 rounded-full text-[13px] font-medium {filter === 'all'
			? 'bg-black/[0.08] dark:bg-white/[0.14] text-black dark:text-white active:bg-black/[0.12] dark:active:bg-white/[0.18]'
			: 'bg-black/[0.035] dark:bg-white/[0.05] text-black/55 dark:text-white/60 active:bg-black/[0.06] dark:active:bg-white/[0.09]'}"
		onclick={() => (filter = 'all')}
	>
		{strings.concerns.all}
	</button>
	{#if !profileData.loaded}
		{#each [1, 2, 3, 4] as slot (slot)}
			<div class="mt-skel h-10 w-20 shrink-0 rounded-full"></div>
		{/each}
	{:else}
		{@render categoryPills()}
	{/if}
	<button type="button"
		onclick={() => goto('/concerns/categories')}
		class="shrink-0 h-10 px-3.5 rounded-full text-[13px] font-medium text-black/50 dark:text-white/55 inline-flex items-center active:bg-black/[0.03] dark:active:bg-white/[0.05]"
	>
		{strings.concerns.categories}
	</button>
</div>

{#if !profileData.loaded}
	<div class="space-y-2 px-3" role="status" aria-label={strings.concerns.loading}>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else if allConcerns.length === 0}
	<EmptyState
		icon="concerns"
		title={strings.concerns.emptyTitle}
		text={appState.canEdit ? strings.concerns.emptyText : strings.concerns.emptyTextReadOnly}
	/>
{:else if active.length === 0 && closed.length === 0}
	<p class="px-3 py-8 text-center text-[14px] mt-muted">{strings.concerns.noneInCategory}</p>
{:else}
	<div class="px-3 space-y-3" data-concerns-list>
		{#each groups as group (group.category.id)}
			<div>
				<div class="flex items-center gap-2 px-1 pb-2">
					<span class="w-2 h-2 rounded-full" style="background-color: {group.category.colour}"></span>
					<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						{group.category.name}
					</p>
				</div>
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#each group.rows as concern (concern.id)}
						<button type="button" onclick={() => goto(`/concerns/${concern.id}`)} class={ROW_CLASS}>
							<span
								class="w-2.5 h-2.5 rounded-full shrink-0"
								style="background-color: {group.category.colour}"
							></span>
							<span class="min-w-0 flex-1">
								<span class="flex min-w-0 items-center gap-1.5">
									<span class="truncate text-[15px] font-medium text-black dark:text-white">
										{concern.title}
									</span>
									{#if isQuiet(concern, entriesFor(concern.id))}<QuietMark />{/if}
								</span>
								<span class="block text-[12px] {ageColour(concern.id)}">
									{daysText(concern.id)}
								</span>
							</span>
							<span class="shrink-0 text-[13px] font-medium text-black/60 dark:text-white/65">
								{severityText(currentSeverity(concern, entriesFor(concern.id)))}
							</span>
							<span class="text-icon-disabled shrink-0">
								<Icon name="chevron-right" size={17} />
							</span>
						</button>
					{/each}
				</div>
			</div>
		{/each}

		{#if orphanRows.length > 0}
			<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
				{#each orphanRows as concern (concern.id)}
					<button type="button" onclick={() => goto(`/concerns/${concern.id}`)} class={ROW_CLASS}>
						<span class="min-w-0 flex-1">
							<span class="flex min-w-0 items-center gap-1.5">
								<span class="truncate text-[15px] font-medium text-black dark:text-white">
									{concern.title}
								</span>
								{#if isQuiet(concern, entriesFor(concern.id))}<QuietMark />{/if}
							</span>
							<span class="block text-[12px] mt-muted">{daysText(concern.id)}</span>
						</span>
						<span class="shrink-0 text-[13px] font-medium text-black/60 dark:text-white/65">
							{severityText(currentSeverity(concern, entriesFor(concern.id)))}
						</span>
					</button>
				{/each}
			</div>
		{/if}

		{#if closed.length > 0}
			<button
				class="w-full flex items-center justify-between px-1 py-2 text-[13px] mt-muted active:bg-black/[0.03] dark:active:bg-white/[0.05]"
				onclick={() => (showClosed = !showClosed)}
			>
				<span>{strings.concerns.closedGroup(closed.length)}</span>
				<span class="flex items-center gap-1">
					{showClosed ? strings.concerns.hide : strings.concerns.show}
					<span class="transition-transform {showClosed ? 'rotate-180' : ''} inline-flex">
						<Icon name="chevron-down" size={15} />
					</span>
				</span>
			</button>

			{#if showClosed}
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#each closed as concern (concern.id)}
						<button type="button" onclick={() => goto(`/concerns/${concern.id}`)} class={ROW_CLASS}>
							<span
								class="w-2.5 h-2.5 rounded-full shrink-0"
								style="background-color: {categoryById.get(concern.category_id)?.colour ?? '#9a9f9d'}"
							></span>
							<span class="min-w-0 flex-1">
								<span class="block text-[15px] font-medium text-black dark:text-white truncate">
									{concern.title}
								</span>
								<span class="block text-[12px] mt-muted">
									{concern.status === 'watching'
										? strings.concerns.statusWatching
										: strings.concerns.statusResolved} · {daysText(concern.id)}
								</span>
							</span>
							<span class="shrink-0 text-[13px] font-medium text-black/60 dark:text-white/65">
								{severityText(currentSeverity(concern, entriesFor(concern.id)))}
							</span>
						</button>
					{/each}
				</div>
			{/if}
		{/if}
	</div>
{/if}
