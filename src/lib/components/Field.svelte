<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';

	let {
		label,
		value = $bindable(''),
		type = 'text',
		placeholder = '',
		autocomplete = 'off',
		inputmode = undefined,
		required = false,
		multiline = false,
		rows = 5,
		spellcheck = true,
		hint = ''
	}: {
		label: string;
		value?: string;
		type?: string;
		placeholder?: string;
		autocomplete?: HTMLInputAttributes['autocomplete'];
		inputmode?: 'text' | 'tel' | 'email' | 'url' | 'numeric' | 'decimal' | 'search';
		required?: boolean;
		multiline?: boolean;
		rows?: number;
		spellcheck?: boolean;
		hint?: string;
	} = $props();
</script>

<label class="block px-4 py-3">
	<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">{label}</span>
	{#if multiline}
		<textarea
			class="mt-1.5 block w-full resize-y bg-transparent text-[16px] leading-relaxed text-black dark:text-white placeholder:text-black/25 dark:placeholder:text-white/25 focus:outline-none"
			{value}
			oninput={(event) => (value = event.currentTarget.value)}
			{rows}
			{placeholder}
			{required}
			{spellcheck}
		></textarea>
	{:else}
		<input
			class="mt-1.5 block w-full bg-transparent text-[16px] text-black dark:text-white placeholder:text-black/25 dark:placeholder:text-white/25 focus:outline-none"
			{type}
			{value}
			oninput={(event) => (value = event.currentTarget.value)}
			{placeholder}
			{autocomplete}
			{inputmode}
			{required}
		/>
	{/if}
	{#if hint}
		<span class="block mt-1 text-[11px] mt-muted">{hint}</span>
	{/if}
</label>
