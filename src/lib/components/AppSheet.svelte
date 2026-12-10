<script lang="ts">
	import { Sheet } from 'konsta/svelte';
	import type { Snippet } from 'svelte';
	import { sheetStack } from '$lib/sheets.ts';

	let {
		opened = false,
		onBackdropClick,
		class: className = '',
		children
	}: {
		opened?: boolean;
		onBackdropClick?: () => void;
		class?: string;
		children?: Snippet;
	} = $props();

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
		if (want) void sheetStack.open(panel, setShown);
		else void sheetStack.close(panel, setShown);
	});
</script>

<Sheet {onBackdropClick} opened={shown} class={className} data-sheet={id}>
	{@render children?.()}
</Sheet>
