<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import Icon from './Icon.svelte';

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
		hint = '',
		invalid = false,
		element = $bindable(null)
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
		/** A failed save puts a ring here and the form scrolls it into view. */
		invalid?: boolean;
		element?: HTMLInputElement | HTMLTextAreaElement | null;
	} = $props();

	// A date, time or number you can leave blank needs a way back to blank.
	const clearable = $derived(
		!required && !multiline && (type === 'date' || type === 'time' || type === 'number')
	);
</script>

<label class="block px-4 py-3">
	<span
		class="block text-[11px] font-semibold uppercase tracking-[0.09em] {invalid
			? 'text-[#c2564b]'
			: 'mt-muted'}">{label}</span
	>
	{#if multiline}
		<textarea
			class="mt-1.5 block w-full resize-y bg-transparent text-[16px] leading-relaxed text-black dark:text-white placeholder:text-black/25 dark:placeholder:text-white/25 focus:outline-none {invalid
				? '-m-1.5 rounded-lg p-1.5 ring-1 ring-[#c2564b]/50'
				: ''}"
			{value}
			oninput={(event) => (value = event.currentTarget.value)}
			{rows}
			{placeholder}
			{required}
			{spellcheck}
			aria-invalid={invalid || undefined}
			bind:this={element}
		></textarea>
	{:else}
		<div class="mt-1.5 flex items-center gap-2">
			<input
				class="min-w-0 flex-1 bg-transparent text-[16px] text-black dark:text-white placeholder:text-black/25 dark:placeholder:text-white/25 focus:outline-none {invalid
					? '-mx-1.5 rounded-lg px-1.5 py-1 ring-1 ring-[#c2564b]/50'
					: ''}"
				{type}
				{value}
				oninput={(event) => (value = event.currentTarget.value)}
				{placeholder}
				{autocomplete}
				{inputmode}
				{required}
				aria-invalid={invalid || undefined}
				bind:this={element}
			/>
			{#if clearable && value}
				<button
					type="button"
					class="-my-2 -mr-2 w-11 h-11 shrink-0 flex items-center justify-center rounded-full text-black/35 dark:text-white/45 active:bg-black/[0.06] dark:active:bg-white/[0.1]"
					aria-label="Clear {label.toLowerCase()}"
					onclick={() => (value = '')}
				>
					<Icon name="close" size={16} />
				</button>
			{/if}
		</div>
	{/if}
	{#if hint}
		<span class="block mt-1 text-[11px] mt-muted">{hint}</span>
	{/if}
</label>
