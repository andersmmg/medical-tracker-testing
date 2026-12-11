<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import AppSheet from './AppSheet.svelte';
	import { sheetDrag } from '$lib/sheet-drag.ts';
	import { unsaved } from '$lib/stores/unsaved.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { onMount } from 'svelte';

	onMount(() => {
		const onPop = () => unsaved.onPop();
		// A real page close or reload while the form holds changes.
		const onUnload = (event: BeforeUnloadEvent) => {
			if (!unsaved.dirty) return;
			event.preventDefault();
			event.returnValue = '';
		};
		window.addEventListener('popstate', onPop);
		window.addEventListener('beforeunload', onUnload);
		return () => {
			window.removeEventListener('popstate', onPop);
			window.removeEventListener('beforeunload', onUnload);
		};
	});

	async function discard() {
		const target = await unsaved.discard();
		if (target) void goto(target, { replaceState: true });
	}
</script>

<AppSheet opened={unsaved.ask} onBackdropClick={() => unsaved.keep()} class="pb-safe">
	{#if unsaved.ask}
		<div class="contents" use:sheetDrag={{ onClose: () => unsaved.keep() }}>
			<div class="pt-2.5 pb-1 flex justify-center">
				<div class="h-1 w-9 rounded-full bg-black/15 dark:bg-white/20"></div>
			</div>

			<div class="px-5 pt-2 pb-1">
				<h2 class="text-[17px] font-semibold text-black dark:text-white">
					{strings.unsaved.title}
				</h2>
				<p class="mt-2 text-[13px] mt-muted">{strings.unsaved.body}</p>
			</div>

			<div class="px-4 pb-6 pt-4">
				<button
					class="w-full h-14 rounded-xl bg-accent-fill text-white text-[16px] font-semibold"
					onclick={() => unsaved.keep()}
				>
					{strings.unsaved.stay}
				</button>
				<button
					class="mt-1 w-full h-12 rounded-xl text-[15px] font-medium text-[#c2564b]"
					onclick={() => void discard()}
				>
					{strings.unsaved.discard}
				</button>
			</div>
		</div>
	{/if}
</AppSheet>
