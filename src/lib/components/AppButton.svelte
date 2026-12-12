<script lang="ts">
	import { Button } from 'konsta/svelte';
	import type { Snippet } from 'svelte';

	/** Konsta button with this app's accent skin. 'plain' is the quiet one. */
	let {
		variant = 'fill',
		type = 'button',
		disabled = false,
		onclick,
		class: className = '',
		children
	}: {
		variant?: 'fill' | 'plain';
		type?: 'button' | 'submit';
		disabled?: boolean;
		onclick?: () => void;
		class?: string;
		children?: Snippet;
	} = $props();
</script>

<Button
	{type}
	{disabled}
	{onclick}
	class="mt-btn mt-btn-{variant} {variant === 'fill'
		? 'active:brightness-95'
		: 'active:bg-black/[0.03] dark:active:bg-white/[0.05]'} {className}"
	aria-disabled={disabled || undefined}
>
	{@render children?.()}
</Button>
