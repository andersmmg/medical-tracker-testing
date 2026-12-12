<script lang="ts">
	import { update } from '$lib/stores/update.svelte.ts';
	import { strings } from '$lib/strings.ts';

	/** Screens without the bar put the banner near the bottom edge. */
	let { compact = false, onUpdate }: { compact?: boolean; onUpdate: () => void } = $props();
</script>

{#if update.available && !update.dismissed}
	<div
		class="fixed inset-x-0 z-40 flex justify-center px-4"
		style="bottom: {compact
			? 'calc(var(--safe-b) + 16px)'
			: 'calc(var(--tabbar-h) + var(--safe-b) + 12px)'}"
		role="status"
		aria-live="polite"
	>
		<div
			class="mt-toast flex w-full max-w-md items-center gap-3 rounded-2xl bg-[#1f2523] px-4 py-2.5 text-white shadow-[0_8px_24px_rgba(18,26,24,0.35)] dark:bg-[#e9ebe8] dark:text-[#141715]"
		>
			<div class="min-w-0 flex-1">
				<p class="text-[14px] font-semibold leading-tight">{strings.app.updateReady}</p>
				<p class="mt-0.5 text-[12px] opacity-70">{update.latestLabel}</p>
			</div>
			<button
				class="h-9 shrink-0 rounded-full bg-accent-fill px-4 text-[13px] font-semibold text-white active:brightness-95 disabled:opacity-60"
				onclick={onUpdate}
				disabled={update.applying}
			>
				{update.applying ? strings.app.updating : strings.app.update}
			</button>
			<button
				class="-mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#b4bcb9] active:bg-white/[0.12] dark:text-[#616966] dark:active:bg-black/[0.06]"
				onclick={() => update.dismiss()}
				aria-label={strings.a11y.dismissUpdate}
			>
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
					<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
				</svg>
			</button>
		</div>
	</div>
{/if}
