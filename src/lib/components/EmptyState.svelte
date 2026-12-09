<script lang="ts">
	import Icon from './Icon.svelte';
	import { strings } from '$lib/strings.ts';

	let {
		icon = 'home',
		title = strings.common.nothingHereYet,
		text = ''
	}: { icon?: string; title?: string; text?: string } = $props();
</script>

<div class="flex flex-col items-center justify-center text-center px-8 py-12">
	<div
		class="w-14 h-14 rounded-2xl bg-black/[0.035] dark:bg-white/[0.06] flex items-center justify-center text-icon-muted"
	>
		<Icon name={icon} size={26} />
	</div>
	<p class="mt-4 text-[15px] font-medium text-black dark:text-white">{title}</p>
	{#if text}
		<p class="mt-1 text-[13px] mt-muted max-w-[16rem] leading-relaxed">{text}</p>
	{/if}
</div>
