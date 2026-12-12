<script lang="ts">
	import { CARD_CLASS } from '$lib/components/ui.ts';
	import { backLog, deviceLine } from '$lib/stores/back-log.svelte.ts';
	import { toast } from '$lib/stores/toast.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { BUILD_LABEL } from '$lib/version.ts';
	import { onMount } from 'svelte';

	onMount(() => ui.set({ title: strings.log.title, back: '/settings' }));

	const lines = $derived(backLog.lines);

	async function copy() {
		const done = await backLog.copy();
		toast.show(done ? strings.log.copied : strings.log.copyFailed);
	}
</script>

<div class="px-3 pb-8 space-y-3">
	<p class="px-1 text-[13px] leading-relaxed mt-muted">{strings.log.intro}</p>
	<p class="px-1 text-[12px] mt-code mt-muted">{BUILD_LABEL}</p>
	<p class="px-1 text-[12px] mt-code mt-muted">{deviceLine()}</p>
	<p class="px-1 text-[11px] mt-muted">Temporary screen. Remove it after this build.</p>

	<div class="space-y-2">
		<button
			type="button"
			class="h-12 w-full rounded-xl bg-accent-fill text-[15px] font-semibold text-white active:brightness-95"
			onclick={() => void copy()}
		>
			{strings.log.copy}
		</button>
		<button
			type="button"
			class="h-12 w-full rounded-xl text-[15px] font-medium text-black active:bg-black/[0.04] dark:text-white dark:active:bg-white/[0.06]"
			onclick={() => backLog.clear()}
		>
			{strings.log.clear}
		</button>
		<!-- A full load: the test page must run without the app shell or router. -->
		<a
			href="/debug-back"
			data-sveltekit-reload
			class="flex h-12 w-full items-center justify-center rounded-xl text-[15px] font-medium text-accent active:bg-black/[0.04] dark:active:bg-white/[0.06]"
		>
			Plain back test
		</a>
	</div>

	{#if lines.length === 0}
		<p class="px-1 text-[13px] mt-muted">{strings.log.empty}</p>
	{:else}
		<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			{#each lines as line (line.id)}
				<div class="flex gap-2 px-3 py-1.5">
					<span class="shrink-0 text-[11px] tabular-nums mt-code mt-muted">{line.time}</span>
					<div class="min-w-0 flex-1">
						<p class="break-words text-[12px] text-black dark:text-white">{line.text}</p>
						<p class="break-words text-[10px] tabular-nums mt-code mt-muted">{line.meta}</p>
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>
