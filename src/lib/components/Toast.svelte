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
			<div
				class="mt-toast pointer-events-auto flex max-w-md items-center gap-1 rounded-2xl bg-[#1f2523] py-2 text-[14px] leading-snug text-white shadow-[0_8px_24px_rgba(18,26,24,0.35)] dark:bg-[#e9ebe8] dark:text-[#141715] {toast.action
					? 'pl-4 pr-1.5'
					: 'px-4'} {toast.leaving ? 'mt-toast-out' : ''}"
			>
				<span class="min-w-0 flex-1 py-1">{toast.message}</span>
				{#if toast.action}
					<button
						type="button"
						class="flex min-h-11 shrink-0 items-center rounded-xl px-2.5 text-[14px] font-semibold text-[#9ad9cd] active:bg-white/10 dark:text-[#2f7d75] dark:active:bg-black/10"
						onclick={() => void toast.runAction()}
					>
						{toast.action.label}
					</button>
				{/if}
			</div>
		{/key}
	</div>
{/if}
