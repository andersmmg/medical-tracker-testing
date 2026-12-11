<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import { sheetStack } from '$lib/sheets.ts';
	import AppSheet from './AppSheet.svelte';
	import { sheetDrag } from '$lib/sheet-drag.ts';
	import { unsaved } from '$lib/stores/unsaved.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { onMount } from 'svelte';

	// Only a real page close or reload asks here: an in-app back never reaches it.
	onMount(() => {
		const onUnload = (event: BeforeUnloadEvent) => {
			if (!unsaved.dirty) return;
			event.preventDefault();
			event.returnValue = '';
		};
		window.addEventListener('beforeunload', onUnload);
		return () => window.removeEventListener('beforeunload', onUnload);
	});

	let alive = $state(false);
	let saving = $state(false);

	$effect(() => {
		if (unsaved.ask) alive = true;
	});

	/** The form saves as its own Save button would. A refusal shows its error. */
	async function save() {
		const handler = unsaved.saveHandler;
		if (!handler || saving) return;
		saving = true;
		let saved = false;
		try {
			saved = (await handler()) !== false;
		} catch (cause) {
			console.error('Could not save from the unsaved sheet', cause);
		}
		saving = false;
		// The form could not save: close the sheet so its own error is on show.
		if (!saved) unsaved.keep();
	}

	async function discard() {
		const target = unsaved.discard();
		if (!target) return;
		// The panel goes down first, so it never leaves in the middle of a slide.
		await sheetStack.idle();
		void goto(target, { replaceState: true });
	}
</script>

<AppSheet
	opened={unsaved.ask}
	onBackdropClick={() => unsaved.keep()}
	onClosed={() => (alive = false)}
	class="pb-safe"
>
	{#if alive}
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
				<div class="flex flex-col gap-1 rounded-2xl bg-black/[0.06] p-1 dark:bg-white/[0.08]">
					{#if unsaved.saveHandler}
						<button
							type="button"
							class="h-12 w-full rounded-xl bg-accent-fill text-[15px] font-medium text-white disabled:opacity-60"
							disabled={saving}
							onclick={save}
						>
							{strings.unsaved.save}
						</button>
					{/if}
					<button
						type="button"
						class="h-12 w-full rounded-xl bg-[#c2564b]/10 text-[15px] font-medium text-[#c2564b] disabled:opacity-60 dark:bg-[#c2564b]/20"
						disabled={saving}
						onclick={() => void discard()}
					>
						{strings.unsaved.discard}
					</button>
					<button
						type="button"
						class="h-12 w-full rounded-xl bg-white text-[15px] font-medium text-black disabled:opacity-60 dark:bg-white/[0.14] dark:text-white"
						disabled={saving}
						onclick={() => unsaved.keep()}
					>
						{strings.unsaved.stay}
					</button>
				</div>
			</div>
		</div>
	{/if}
</AppSheet>
