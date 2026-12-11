<script lang="ts">
	import Icon from './Icon.svelte';

	/** One grouped action row: an optional 32 px circle, a short label and a chevron. */
	let {
		label,
		onclick,
		icon = '',
		tone = 'plain',
		disabled = false,
		chevron = true
	}: {
		label: string;
		onclick: () => void;
		icon?: string;
		tone?: 'plain' | 'danger' | 'accent';
		disabled?: boolean;
		chevron?: boolean;
	} = $props();
</script>

<button
	type="button"
	class="flex min-h-12 w-full items-center gap-3 px-3.5 py-2 text-left active:bg-black/[0.03] disabled:opacity-40 dark:active:bg-white/[0.05]"
	{disabled}
	{onclick}
>
	{#if icon}
		<span
			class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full {tone === 'danger'
				? 'bg-[#c2564b]/10 text-[#c2564b]'
				: 'bg-black/[0.04] text-black/55 dark:bg-white/[0.08] dark:text-white/60'}"
		>
			<Icon name={icon} size={17} />
		</span>
	{/if}
	<span
		class="min-w-0 flex-1 truncate text-[15px] font-medium {tone === 'danger'
			? 'text-[#c2564b]'
			: tone === 'accent'
				? 'text-accent'
				: 'text-black dark:text-white'}">{label}</span
	>
	{#if chevron}
		<span class="shrink-0 text-icon-disabled"><Icon name="chevron-right" size={17} /></span>
	{/if}
</button>
