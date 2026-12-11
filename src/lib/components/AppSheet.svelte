<script lang="ts">
	import { Sheet } from 'konsta/svelte';
	import type { Snippet } from 'svelte';
	import { sheetStack } from '$lib/sheets.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';

	let {
		opened = false,
		onBackdropClick,
		onClosed,
		class: className = '',
		children
	}: {
		opened?: boolean;
		onBackdropClick?: () => void;
		/** Runs once the panel is down, so the content can come out. */
		onClosed?: () => void;
		class?: string;
		children?: Snippet;
	} = $props();

	// The shell keeps its system back off while a sheet is up, so the sheet's own
	// history entry takes the press and closes it.
	$effect(() => {
		if (!opened) return;
		ui.sheets += 1;
		return () => {
			ui.sheets -= 1;
		};
	});

	const id = sheetStack.name();
	const panel = () => document.querySelector<HTMLElement>(`[data-sheet="${id}"]`);
	let shown = $state(false);
	let asked = false;

	// The stack runs the move, so two sheets can never move in the same frame.
	$effect(() => {
		const want = opened;
		if (want === asked) return;
		asked = want;
		const setShown = (on: boolean) => (shown = on);
		if (want) {
			void sheetStack.open(panel, setShown);
			return;
		}
		void sheetStack.close(panel, setShown).then(() => {
			// A quick reopen keeps its content for the new slide.
			if (!asked && !shown) onClosed?.();
		});
	});
</script>

<Sheet {onBackdropClick} opened={shown} class={className} data-sheet={id}>
	{@render children?.()}
</Sheet>
