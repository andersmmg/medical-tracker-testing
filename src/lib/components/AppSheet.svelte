<script lang="ts">
	import { Sheet } from 'konsta/svelte';
	import { untrack, type Snippet } from 'svelte';
	import { sheetStack } from '$lib/sheets.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';

	let {
		opened = false,
		onBackdropClick,
		onClosed,
		class: className = '',
		style = '',
		children
	}: {
		opened?: boolean;
		onBackdropClick?: () => void;
		/** Runs once the panel is down, so the content can come out. */
		onClosed?: () => void;
		class?: string;
		style?: string;
		children?: Snippet;
	} = $props();

	// The shell keeps its system back off while a sheet is up, so the sheet's own
	// history entry takes the press and closes it.
	$effect(() => {
		if (!opened) return;
		untrack(() => (ui.sheets += 1));
		return () => untrack(() => (ui.sheets -= 1));
	});

	const id = sheetStack.name();
	const panel = () => document.querySelector<HTMLElement>(`[data-sheet="${id}"]`);
	let shown = $state(false);
	/** A panel that has never opened must not paint: a page's slide transform
	 *  makes it the containing block, so the closed sheet would sit at the
	 *  page's foot for the whole slide. After the first open it stays visible,
	 *  or the close slide would vanish. */
	let placed = $state(false);
	let asked = false;

	// The stack runs the move, so two sheets can never move in the same frame.
	$effect(() => {
		const want = opened;
		if (want === asked) return;
		asked = want;
		const setShown = (on: boolean) => (shown = on);
		if (want) {
			placed = true;
			void sheetStack.open(panel, setShown);
			return;
		}
		void sheetStack.close(panel, setShown).then(() => {
			// A quick reopen keeps its content for the new slide. Otherwise the
			// panel is hidden once it is down, so a later page slide cannot show it.
			if (!asked && !shown) {
				placed = false;
				onClosed?.();
			}
		});
	});
</script>

<Sheet {onBackdropClick} opened={shown} {style} class="{className} {placed ? '' : 'invisible'}" data-sheet={id}>
	{@render children?.()}
</Sheet>
