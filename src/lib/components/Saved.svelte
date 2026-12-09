<script lang="ts">
	import Icon from './Icon.svelte';

	/** One small indicator. No sync buttons, no dialogs. */
	let {
		state = 'idle'
	}: { state?: 'idle' | 'saving' | 'saved' | 'error' } = $props();
</script>

<span class="inline-flex items-center gap-1 text-[12px] font-medium min-h-4" aria-live="polite">
	{#if state === 'saving'}
		<span class="mt-muted">Saving…</span>
	{:else if state === 'saved'}
		<span class="text-[#2f7d75] dark:text-[#7fbdb4] inline-flex items-center gap-1">
			<Icon name="check" size={13} /> Saved
		</span>
	{:else if state === 'error'}
		<span class="text-[#c2564b]">Not saved</span>
	{/if}
</span>
