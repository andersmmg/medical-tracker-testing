<script lang="ts">
	import Icon from './Icon.svelte';
	import { strings } from '$lib/strings.ts';

	/** One small indicator. No sync buttons, no dialogs. */
	let {
		state = 'idle'
	}: { state?: 'idle' | 'saving' | 'saved' | 'error' } = $props();
</script>

<span class="inline-flex items-center gap-1 text-[12px] font-medium min-h-4" aria-live="polite">
	{#if state === 'saving'}
		<span class="mt-muted">{strings.common.saving}</span>
	{:else if state === 'saved'}
		<span class="text-accent inline-flex items-center gap-1">
			<Icon name="check" size={13} /> {strings.common.saved}
		</span>
	{:else if state === 'error'}
		<span class="text-[#c2564b]">{strings.common.notSaved}</span>
	{/if}
</span>
