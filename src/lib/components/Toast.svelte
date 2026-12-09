<script lang="ts">
	import { toast } from '$lib/stores/toast.svelte.ts';

	/** Screens without the bar put the toast near the bottom edge. */
	let { compact = false }: { compact?: boolean } = $props();
</script>

{#if toast.message}
	<div
		class="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4"
		style="bottom: {compact
			? 'calc(var(--safe-b) + 16px)'
			: 'calc(var(--tabbar-h) + var(--safe-b) + 12px)'}"
		role="alert"
		aria-live="assertive"
	>
		{#key toast.id}
			<p
				class="mt-toast max-w-md rounded-2xl bg-[#1f2523] px-4 py-3 text-[14px] leading-snug text-white shadow-[0_8px_24px_rgba(18,26,24,0.35)] dark:bg-[#e9ebe8] dark:text-[#141715] {toast.leaving
					? 'mt-toast-out'
					: ''}"
			>
				{toast.message}
			</p>
		{/key}
	</div>
{/if}
