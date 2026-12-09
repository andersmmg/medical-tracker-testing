<script lang="ts">
	import { ListItem } from 'konsta/svelte';
	import type { Snippet } from 'svelte';

	/** A Konsta list row that keeps this app's padding and tap feedback. */
	let {
		onclick,
		class: className = '',
		children
	}: { onclick?: () => void; class?: string; children?: Snippet } = $props();
</script>

<ListItem
	component="div"
	class="mt-row {className}"
	contentClass="mt-row-content"
	innerClass="mt-row-inner"
	link
	linkComponent="button"
	linkProps={{ type: 'button' }}
	dividers={false}
	chevron={false}
	{onclick}
>
	{#snippet inner()}
		{@render children?.()}
	{/snippet}
</ListItem>
