<script lang="ts">
	import { goto } from '$app/navigation';
	import Field from '$lib/components/Field.svelte';
	import { CARD_CLASS } from '$lib/components/ui.ts';
	import { CONCERN_COLOURS } from '$lib/concerns.ts';
	import {
		createCategory,
		deleteCategory,
		updateCategory
	} from '$lib/data/concerns.ts';
	import type { ConcernCategory } from '$lib/jazz.generated.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { showFailure } from '$lib/stores/toast.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { getDb } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	let {
		category = null,
		id = null,
		nextOrder = 0,
		concernCount = 0
	}: {
		category?: ConcernCategory | null;
		id?: string | null;
		nextOrder?: number;
		concernCount?: number;
	} = $props();

	const db = getDb();
	const editing = $derived(id !== null);
	const backPath = '/concerns/categories';
	let profileIdAtStart: string | null = appState.activeProfileId;

	let name = $state('');
	let colour = $state<string>(CONCERN_COLOURS[0]);
	let loaded = $state(false);
	let error = $state<string | null>(null);
	let invalid = $state(false);
	let saving = $state(false);
	let deleting = $state(false);
	let nameInput = $state<HTMLInputElement | null>(null);

	onMount(() =>
		ui.set({
			title: editing ? 'Edit category' : 'New category',
			back: backPath,
			actionLabel: 'Save',
			action: save,
			hideTabs: true
		})
	);

	$effect(() => {
		if (loaded) return;
		if (editing) {
			if (!category) return;
			name = category.name;
			colour = category.colour;
			loaded = true;
			return;
		}
		loaded = true;
	});

	$effect(() => {
		if (ui.nav) ui.nav.actionBusy = saving;
	});

	$effect(() => {
		if (!appState.loading && appState.role && !appState.canEdit) void goto(backPath);
	});

	$effect(() => {
		const current = appState.activeProfileId;
		if (!profileIdAtStart) {
			profileIdAtStart = current;
			return;
		}
		if (current && current !== profileIdAtStart) void goto(backPath);
	});

	function save() {
		if (saving || !loaded) return;
		if (!name.trim()) {
			error = 'Enter a name';
			invalid = true;
			showFailure('Enter a name', nameInput);
			return;
		}
		if (!profileIdAtStart) {
			error = 'Choose a profile first';
			showFailure('Choose a profile first');
			return;
		}
		error = null;
		invalid = false;
		saving = true;
		try {
			if (editing && id) {
				updateCategory(db, id, { name, colour });
			} else {
				createCategory(db, profileIdAtStart, { name, colour, sort_order: nextOrder });
			}
			// From the edit form, go back to the list without a new entry, so back
			// does not open the edit form again.
			void goto(backPath, { replaceState: editing });
		} catch (cause) {
			console.error('Could not save the category', cause);
			error = 'Could not save. Try again.';
			showFailure('Could not save. Try again.');
			saving = false;
		}
	}

	function remove() {
		if (!id || concernCount > 0) return;
		deleting = true;
		try {
			deleteCategory(db, id);
			void goto(backPath, { replaceState: true });
		} catch (cause) {
			console.error('Could not delete the category', cause);
			error = 'Could not delete. Try again.';
			showFailure('Could not delete. Try again.');
			deleting = false;
		}
	}

	function onSubmit(event: SubmitEvent) {
		event.preventDefault();
		save();
	}
</script>

{#if !loaded}
	<div class="space-y-2 px-4" role="status" aria-label="Loading">
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else}
	<form class="px-4 pb-8 space-y-4" onsubmit={onSubmit}>
		<section class="{CARD_CLASS}">
			<Field
				label="Name"
				bind:value={name}
				bind:element={nameInput}
				invalid={invalid}
				placeholder="Pain"
				required
			/>
			<div class="px-4 py-3">
				<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					Colour
				</span>
				<div class="mt-2 flex flex-wrap gap-2.5">
					{#each CONCERN_COLOURS as option (option)}
						<button
							type="button"
							class="w-9 h-9 rounded-full ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#1c1f1e] transition-shadow {colour ===
							option
								? 'ring-black/60 dark:ring-white/70'
								: 'ring-transparent'}"
							style="background-color: {option}"
							aria-label="Colour {option}"
							aria-pressed={colour === option}
							onclick={() => (colour = option)}
						></button>
					{/each}
				</div>
			</div>
		</section>

		{#if editing}
			<section class={CARD_CLASS}>
				<div class="px-4 py-3.5 flex items-center justify-between gap-3">
					<div>
						<p class="text-[14px] font-medium text-black dark:text-white">Delete category</p>
						<p class="text-[12px] mt-muted">
							{concernCount > 0
								? `It has ${concernCount} ${concernCount === 1 ? 'concern' : 'concerns'}. Move them to another category first, then delete this one.`
								: 'It has no concerns. This cannot be undone.'}
						</p>
					</div>
					<button
						type="button"
						class="shrink-0 h-10 px-4 rounded-xl text-[14px] font-medium text-[#c2564b] bg-black/[0.04] dark:bg-white/[0.07] disabled:opacity-40"
						disabled={concernCount > 0 || deleting}
						onclick={remove}
					>
						Delete
					</button>
				</div>
			</section>
		{/if}

		{#if error}
			<p class="px-1 text-[13px] text-[#c2564b]" role="alert">{error}</p>
		{/if}
	</form>
{/if}
