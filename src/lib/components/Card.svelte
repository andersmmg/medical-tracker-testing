<script lang="ts">
	import { Card } from 'konsta/svelte';
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	/** Konsta card shell. The surface, radius and padding come from app.css. */
	let {
		class: className = '',
		children,
		...rest
	}: HTMLAttributes<HTMLDivElement> & { class?: string; children?: Snippet } = $props();
</script>

<Card contentWrap={false} class="mt-card {className}" {...rest}>
	{@render children?.()}
</Card>
