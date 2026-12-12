<script module lang="ts">
	/** The picks last for the session only, one list for each profile. */
	const picks = new Map<string, string[]>();
</script>

<script lang="ts">
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import ConcernPickerSheet from '$lib/components/ConcernPickerSheet.svelte';
	import { CARD_CLASS } from '$lib/components/ui.ts';
	import {
		axisIndexes,
		bucketLabel,
		bucketsFor,
		isMonthly,
		severitySeries,
		tagComparisons,
		type ChartRange
	} from '$lib/charts.ts';
	import { lastEntryAt } from '$lib/concerns.ts';
	import type { Concern } from '$lib/jazz.generated.ts';
	import { strings } from '$lib/strings.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { settings } from '$lib/stores/settings.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { onMount } from 'svelte';

	onMount(() =>
		ui.set({
			title: strings.charts.title,
			back: settings.tabs.includes('/charts') ? undefined : '/'
		})
	);

	const RANGES: { key: ChartRange; label: string }[] = [
		{ key: 'week', label: strings.charts.rangeWeek },
		{ key: '30', label: strings.charts.range30 },
		{ key: '90', label: strings.charts.range90 },
		{ key: 'year', label: strings.charts.rangeYear },
		{ key: 'all', label: strings.charts.rangeAll }
	];

	let range = $state<ChartRange>('30');
	let pickerOpen = $state(false);
	let selected = $state<string[]>([]);
	/** The profile whose picks are in `selected`, so a switch loads its own. */
	let pickedFor = '';

	const concerns = $derived(profileData.concerns);
	const entries = $derived(profileData.concernEntries);
	const colours = $derived(
		new Map(profileData.concernCategories.map((category) => [category.id, category.colour]))
	);
	const chosen = $derived(
		selected
			.map((id) => concerns.find((concern) => concern.id === id))
			.filter((concern): concern is Concern => !!concern)
	);

	const buckets = $derived(bucketsFor(range, entries));
	const monthly = $derived(isMonthly(range));
	const series = $derived(
		severitySeries(
			entries,
			chosen.map((concern) => ({
				id: concern.id,
				colour: colourOf(concern) || 'var(--icon-muted)'
			})),
			buckets
		)
	);
	const labels = $derived(axisIndexes(buckets.length).map((index) => bucketLabel(buckets[index], monthly)));

	const first = $derived(chosen[0] ?? null);
	const compare = $derived(
		first ? tagComparisons(entries, first.id, buckets) : { shown: [], hidden: 0 }
	);

	// A new profile starts with its two most recently logged concerns.
	$effect(() => {
		const id = appState.activeProfileId ?? '';
		if (!id || !profileData.loaded || pickedFor === id) return;
		pickedFor = id;
		const saved = picks.get(id);
		selected = saved ? [...saved] : recentPicks();
		picks.set(id, [...selected]);
	});

	function colourOf(concern: Concern): string {
		return colours.get(concern.category_id) ?? '';
	}

	function entriesFor(concernId: string): typeof entries {
		return entries.filter((entry) => entry.concern_id === concernId);
	}

	function recentPicks(): string[] {
		return concerns
			.slice()
			.sort(
				(a, b) =>
					lastEntryAt(entriesFor(b.id)) - lastEntryAt(entriesFor(a.id)) ||
					a.title.localeCompare(b.title)
			)
			.slice(0, 2)
			.map((concern) => concern.id);
	}

	function removeConcern(id: string) {
		selected = selected.filter((row) => row !== id);
	}

	// Every change, from a chip or the sheet, belongs to this profile's list.
	$effect(() => {
		const list = [...selected];
		if (pickedFor) picks.set(pickedFor, list);
	});

	function one(value: number): string {
		return value.toFixed(1);
	}

	function diffText(diff: number): { text: string; strong: boolean } {
		if (Math.abs(diff) < 0.2) return { text: strings.charts.aboutSame, strong: false };
		const amount = Math.abs(diff).toFixed(1);
		return {
			text: diff > 0 ? strings.charts.higherBy(amount) : strings.charts.lowerBy(amount),
			strong: true
		};
	}

	function compareLine(tag: { withAvg: number; withCount: number; withoutAvg: number; withoutCount: number }): string {
		return strings.charts.compare(
			one(tag.withAvg),
			strings.charts.entries(tag.withCount),
			one(tag.withoutAvg),
			strings.charts.entries(tag.withoutCount)
		);
	}
</script>

{#if !profileData.loaded}
	<div class="space-y-2 px-4" role="status" aria-label={strings.doctors.loading}>
		<div class="mt-skel h-9 rounded-full"></div>
		<div class="mt-skel h-8 rounded-full"></div>
		<div class="mt-skel h-52 rounded-2xl"></div>
	</div>
{:else if concerns.length === 0}
	<EmptyState
		icon="chart"
		title={strings.charts.emptyNoConcerns}
		text={strings.charts.emptyNoConcernsText}
	/>
{:else}
	<div class="px-4">
		<div class="flex flex-wrap gap-1.5">
			{#each RANGES as item (item.key)}
				<button
					type="button"
					class="h-9 rounded-full px-2.5 text-[12px] font-medium {range === item.key
						? 'bg-accent-fill text-white active:brightness-95'
						: 'bg-black/[0.04] text-black/70 active:bg-black/[0.07] dark:bg-white/[0.06] dark:text-white/70'}"
					aria-pressed={range === item.key}
					onclick={() => (range = item.key)}
				>
					{item.label}
				</button>
			{/each}
		</div>

		<div class="mt-3 flex flex-wrap items-center gap-1.5">
			{#each chosen as concern (concern.id)}
				<span
					class="inline-flex max-w-full items-center gap-1.5 rounded-full py-1 pl-2.5 pr-1 {colourOf(
						concern
					)
						? ''
						: 'bg-black/[0.05] dark:bg-white/[0.08]'}"
					style={colourOf(concern) ? `background-color: ${colourOf(concern)}1f` : undefined}
				>
					<span
						class="shrink-0"
						style="color: {colourOf(concern) || 'var(--icon-muted)'}"
					>
						<Icon name="concerns" filled size={13} />
					</span>
					<span
						class="min-w-0 truncate text-[12px] font-medium"
						style="color: {colourOf(concern) || 'var(--icon-muted)'}"
					>
						{concern.title}
					</span>
					<button
						type="button"
						class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-black/40 active:bg-black/[0.06] dark:text-white/45 dark:active:bg-white/[0.1]"
						aria-label={strings.charts.remove(concern.title)}
						onclick={() => removeConcern(concern.id)}
					>
						<Icon name="close" size={12} />
					</button>
				</span>
			{/each}
			<button
				type="button"
				class="inline-flex h-8 items-center gap-1.5 rounded-full bg-black/[0.04] px-2.5 text-[12px] font-medium text-black active:bg-black/[0.07] dark:bg-white/[0.06] dark:text-white"
				aria-haspopup="dialog"
				onclick={() => (pickerOpen = true)}
			>
				<span class="text-icon-muted"><Icon name="plus" size={12} /></span>
				{strings.charts.addConcern}
			</button>
		</div>

		<div class="{CARD_CLASS} mt-3.5 p-3.5">
			<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
				{strings.charts.severity}
			</p>
			{#if chosen.length === 0}
				<p class="mt-2 text-[13px] mt-muted">{strings.charts.noPickChart}</p>
			{:else}
				<div class="mt-2.5 flex gap-2.5">
					<div class="relative h-[116px] w-3 shrink-0 text-[10px] mt-muted" aria-hidden="true">
						<span class="absolute right-0 top-0 leading-none">5</span>
						<span class="absolute right-0 top-[40%] leading-none">3</span>
						<span class="absolute right-0 top-[80%] leading-none">1</span>
					</div>
					<div class="flex h-[116px] min-w-0 flex-1 items-end gap-2" aria-hidden="true">
						{#each series as group, index (buckets[index].start)}
							<div class="flex h-full min-w-0 flex-1 items-end justify-center gap-[3px]">
								{#each group as bar, column (column)}
									{#if bar}
										<span
											class="w-full max-w-[14px] rounded-[3px]"
											style="height: {(bar.severity / 5) * 100}%; background-color: {bar.colour}"
										></span>
									{:else}
										<span class="w-full max-w-[14px]"></span>
									{/if}
								{/each}
							</div>
						{/each}
					</div>
				</div>
				<div class="mt-1.5 flex justify-between pl-[22px] text-[10px] mt-muted">
					{#each labels as label, index (index)}
						<span>{label}</span>
					{/each}
				</div>
			{/if}
		</div>

		<div class="{CARD_CLASS} mt-3.5 p-3.5">
			<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
				{strings.charts.relationships}
			</p>
			{#if !first}
				<p class="mt-2 text-[13px] mt-muted">{strings.charts.noPickTags}</p>
			{:else if compare.shown.length === 0}
				<p class="mt-2 text-[13px] mt-muted">
					{compare.hidden > 0
						? strings.charts.moreTags(compare.hidden)
						: strings.charts.noTags}
				</p>
			{:else}
				<p class="mt-1 truncate text-[16px] font-semibold text-black dark:text-white">
					{first.title}
				</p>
				<div class="mt-3 flex flex-col gap-3">
					{#each compare.shown as tag, index (tag.name)}
						{#if index > 0}
							<div class="h-px bg-black/[0.05] dark:bg-white/[0.07]"></div>
						{/if}
						{@const verdict = diffText(tag.diff)}
						<div>
							<div class="flex items-center justify-between gap-3">
								<span class="min-w-0 truncate text-[14px] font-medium text-black dark:text-white">
									{tag.name}
								</span>
								<span
									class="shrink-0 text-[12px] {verdict.strong
										? 'font-semibold text-accent'
										: 'mt-muted'}"
								>
									{verdict.text}
								</span>
							</div>
							<div class="mt-1.5 flex flex-col gap-1">
								<span
									class="h-2 rounded-full bg-accent"
									style="width: {(tag.withAvg / 5) * 100}%"
								></span>
								<span
									class="h-2 rounded-full bg-black/[0.12] dark:bg-white/[0.16]"
									style="width: {(tag.withoutAvg / 5) * 100}%"
								></span>
							</div>
							<p class="mt-1.5 text-[12px] mt-muted">{compareLine(tag)}</p>
						</div>
					{/each}
				</div>
				{#if compare.hidden > 0}
					<p class="mt-3 text-[12px] mt-muted">{strings.charts.moreTags(compare.hidden)}</p>
				{/if}
			{/if}
		</div>
	</div>

	<ConcernPickerSheet
		bind:open={pickerOpen}
		{concerns}
		{colours}
		bind:selected
	/>
{/if}
