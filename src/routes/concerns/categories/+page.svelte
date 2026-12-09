<script lang="ts">
	import { goto } from '$app/navigation';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { CARD_CLASS } from '$lib/components/ui.ts';
	import { ensureDefaultCategories, moveCategory } from '$lib/data/concerns.ts';
	import { app } from '$lib/jazz.generated.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { getDb, QuerySubscription } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	const db = getDb();

	const categories = new QuerySubscription(() =>
		appState.activeProfileId
			? app.concernCategories.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const concerns = new QuerySubscription(() =>
		appState.activeProfileId
			? app.concerns.where({ profile_id: appState.activeProfileId })
			: undefined
	);

	onMount(() => ui.set({ title: strings.concerns.categories, back: '/concerns' }));

	$effect(() => {
		if (!ui.nav) return;
		ui.nav.actionLabel = appState.canEdit ? strings.concerns.newCategory : undefined;
		ui.nav.action = appState.canEdit ? () => goto('/concerns/categories/new') : undefined;
	});

	$effect(() => {
		if (!appState.canEdit || !appState.activeProfileId) return;
		if (categories.current === undefined) return;
		if (categories.current.length === 0) ensureDefaultCategories(db, appState.activeProfileId);
	});

	const rows = $derived(
		(categories.current ?? []).slice().sort((a, b) => a.sort_order - b.sort_order)
	);

	function countFor(categoryId: string): number {
		return (concerns.current ?? []).filter((concern) => concern.category_id === categoryId).length;
	}

	// Swap with the neighbour. If two rows share an order, give both a fresh one.
	function move(index: number, direction: -1 | 1) {
		const row = rows[index];
		const other = rows[index + direction];
		if (!row || !other) return;
		if (row.sort_order === other.sort_order) {
			moveCategory(db, row.id, index);
			moveCategory(db, other.id, index + direction);
			return;
		}
		const rowOrder = row.sort_order;
		moveCategory(db, row.id, other.sort_order);
		moveCategory(db, other.id, rowOrder);
	}
</script>

<div class="px-4 space-y-3">
	<p class="px-1 text-[13px] mt-muted">{strings.concerns.categoriesHelp}</p>

	{#if categories.current === undefined}
		<div class="space-y-2 px-4" role="status" aria-label={strings.concerns.loading}>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
	{:else if rows.length === 0}
		<EmptyState
			icon="concerns"
			title={strings.concerns.noCategories}
			text={strings.concerns.noCategoriesText}
		/>
	{:else}
		<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			{#each rows as category, index (category.id)}
				<div class="flex items-center gap-2 px-4 py-3">
					<button type="button" onclick={() => goto(`/concerns/categories/${category.id}`)} class="flex items-center gap-3 min-w-0 flex-1 py-1">
						<span class="w-3 h-3 rounded-full shrink-0" style="background-color: {category.colour}"></span>
						<span class="min-w-0 flex-1">
							<span class="block text-[15px] font-medium text-black dark:text-white truncate">
								{category.name}
							</span>
							<span class="block text-[12px] mt-muted">
								{strings.concerns.concernCount(countFor(category.id))}
							</span>
						</span>
					</button>
					{#if appState.canEdit}
						<div class="flex items-center gap-1 shrink-0">
							<button
								class="w-8 h-8 rounded-lg bg-black/[0.04] dark:bg-white/[0.07] flex items-center justify-center text-icon-muted disabled:text-icon-disabled"
								aria-label={strings.concerns.moveUp(category.name)}
								disabled={index === 0}
								onclick={() => move(index, -1)}
							>
								<span class="rotate-180 inline-flex"><Icon name="chevron-down" size={16} /></span>
							</button>
							<button
								class="w-8 h-8 rounded-lg bg-black/[0.04] dark:bg-white/[0.07] flex items-center justify-center text-icon-muted disabled:text-icon-disabled"
								aria-label={strings.concerns.moveDown(category.name)}
								disabled={index === rows.length - 1}
								onclick={() => move(index, 1)}
							>
								<Icon name="chevron-down" size={16} />
							</button>
						</div>
					{/if}
				</div>
			{/each}
		</div>
	{/if}
</div>
