<script lang="ts">
	import AppSheet from './AppSheet.svelte';
	import Icon from './Icon.svelte';
	import { isOpen } from '$lib/concerns.ts';
	import { sheetDrag } from '$lib/sheet-drag.ts';
	import { strings } from '$lib/strings.ts';
	import type { Concern } from '$lib/jazz.generated.ts';

	/** A chart shows up to three concerns at once. */
	const MAX = 3;

	let {
		open = $bindable(false),
		concerns = [],
		colours = new Map<string, string>(),
		selected = $bindable<string[]>([])
	}: {
		open?: boolean;
		concerns?: Concern[];
		colours?: Map<string, string>;
		selected?: string[];
	} = $props();

	const rows = $derived(
		concerns.slice().sort((a, b) => {
			if (isOpen(a) !== isOpen(b)) return isOpen(a) ? -1 : 1;
			return a.title.localeCompare(b.title);
		})
	);
	const full = $derived(selected.length >= MAX);

	function close() {
		open = false;
	}

	function colourOf(concern: Concern): string {
		return colours.get(concern.category_id) ?? '';
	}

	function toggle(id: string) {
		if (selected.includes(id)) {
			selected = selected.filter((row) => row !== id);
			return;
		}
		if (full) return;
		selected = [...selected, id];
	}
</script>

<AppSheet opened={open} onBackdropClick={close} class="pb-safe">
	<div class="mx-auto flex max-h-[76vh] w-full max-w-2xl flex-col" use:sheetDrag={{ onClose: close }}>
		<div class="pt-2.5 pb-1 flex justify-center">
			<div class="h-1 w-9 rounded-full bg-black/15 dark:bg-white/20"></div>
		</div>

		<div class="flex items-center justify-between px-5 pt-2 pb-1">
			<h2 class="text-[18px] font-semibold text-black dark:text-white">
				{strings.charts.pickerTitle}
			</h2>
			<button
				type="button"
				class="-mr-3 flex h-11 w-11 items-center justify-center rounded-full text-icon-muted active:bg-black/[0.05] dark:active:bg-white/[0.08]"
				aria-label={strings.nav.close}
				onclick={close}
			>
				<Icon name="close" size={18} />
			</button>
		</div>

		<p class="px-5 pb-2.5 text-[12px] mt-muted">{strings.charts.pickHint}</p>

		<div class="min-h-0 flex-1 overflow-y-auto px-4">
			<div
				class="divide-y divide-black/[0.05] overflow-hidden rounded-2xl bg-black/[0.035] dark:divide-white/[0.07] dark:bg-white/[0.06]"
			>
				{#each rows as concern (concern.id)}
					{@const on = selected.includes(concern.id)}
					<button
						type="button"
						class="flex h-[52px] w-full items-center gap-2.5 px-3.5 text-left active:bg-black/[0.03] disabled:opacity-40 dark:active:bg-white/[0.05]"
						aria-pressed={on}
						disabled={full && !on}
						onclick={() => toggle(concern.id)}
					>
						<span
							class="flex h-4 w-4 shrink-0 items-center justify-center"
							style="color: {colourOf(concern) || 'var(--icon-muted)'}"
						>
							<Icon name="concerns" filled size={16} />
						</span>
						<span class="min-w-0 flex-1 truncate text-[15px] text-black dark:text-white">
							{concern.title}
						</span>
						<span
							class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full {on
								? 'bg-[#98a2a9] text-[#121413]'
								: 'border border-black/20 dark:border-white/25'}"
						>
							{#if on}<Icon name="check" size={14} />{/if}
						</span>
					</button>
				{/each}
			</div>
		</div>

		<div class="px-4 pt-3.5 pb-2">
			<button
				type="button"
				class="h-12 w-full rounded-xl bg-accent-fill text-[16px] font-semibold text-white active:opacity-90"
				onclick={close}
			>
				{strings.charts.done}
			</button>
		</div>
	</div>
</AppSheet>
