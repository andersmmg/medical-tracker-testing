<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import type { Snippet } from 'svelte';
	import { formatPhone } from '$lib/format/phone.ts';
	import Icon from './Icon.svelte';
	import { strings } from '$lib/strings.ts';

	let {
		label,
		value = $bindable(''),
		type = 'text',
		placeholder = '',
		autocomplete = 'off',
		autocapitalize = undefined,
		inputmode = undefined,
		required = false,
		multiline = false,
		rows = 5,
		spellcheck = true,
		hint = '',
		invalid = false,
		phone = false,
		element = $bindable(null),
		trailing = undefined
	}: {
		label: string;
		value?: string;
		type?: string;
		placeholder?: string;
		autocomplete?: HTMLInputAttributes['autocomplete'];
		/** Leave it unset to keep the keyboard's own choice. */
		autocapitalize?: HTMLInputAttributes['autocapitalize'];
		inputmode?: 'text' | 'tel' | 'email' | 'url' | 'numeric' | 'decimal' | 'search';
		required?: boolean;
		multiline?: boolean;
		rows?: number;
		spellcheck?: boolean;
		hint?: string;
		/** Group the digits as they are typed, and keep the caret in place. */
		phone?: boolean;
		/** A failed save puts a ring here and the form scrolls it into view. */
		invalid?: boolean;
		/** Shown at the end of the input row, such as a live preview. */
		trailing?: Snippet;
		element?: HTMLInputElement | HTMLTextAreaElement | null;
	} = $props();

	// A date, time or number you can leave blank needs a way back to blank.
	const clearable = $derived(
		!required && !multiline && (type === 'date' || type === 'time' || type === 'number')
	);

	/** The last formatted value, so a deleted separator can take a digit with it. */
	let lastPhone = value;

	function onPhoneInput(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const raw = input.value;
		const caret = input.selectionStart ?? raw.length;
		const beforeCaret = raw.slice(0, caret).replace(/\D/g, '').length;
		let digits = raw.replace(/\D/g, '');
		let wanted = beforeCaret;

		// A country code other than 1 keeps exactly what the person typed.
		if (raw.trimStart().startsWith('+') && !digits.startsWith('1')) {
			lastPhone = raw;
			value = raw;
			return;
		}

		// Deleting a bracket or a dash should remove the digit next to it, or the
		// same separator would rebuild and the key press would do nothing.
		if (raw.length < lastPhone.length && digits === lastPhone.replace(/\D/g, '')) {
			if (beforeCaret > 0) {
				const index = beforeCaret - 1;
				digits = digits.slice(0, index) + digits.slice(index + 1);
				wanted = index;
			}
		}

		const next = formatPhone(raw, wanted, digits === raw.replace(/\D/g, '') ? undefined : digits);
		lastPhone = next.value;
		value = next.value;
		input.value = next.value;
		input.setSelectionRange(next.caret, next.caret);
	}

	function onTextInput(event: Event) {
		value = (event.currentTarget as HTMLInputElement).value;
	}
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
			{autocapitalize}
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
				oninput={phone ? onPhoneInput : onTextInput}
				{placeholder}
				{autocomplete}
				{autocapitalize}
				{inputmode}
				{required}
				aria-invalid={invalid || undefined}
				bind:this={element}
			/>
			{#if trailing}
				{@render trailing()}
			{/if}
			{#if clearable && value}
				<button
					type="button"
					class="-my-2 -mr-2 w-11 h-11 shrink-0 flex items-center justify-center rounded-full text-icon-muted active:bg-black/[0.06] dark:active:bg-white/[0.1]"
					aria-label={strings.a11y.clearField(label)}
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
