<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import DeleteSheet from '$lib/components/DeleteSheet.svelte';
	import Field from '$lib/components/Field.svelte';
	import { CARD_CLASS } from '$lib/components/ui.ts';
	import { CONCERN_COLOURS } from '$lib/concerns.ts';
	import {
		createCategory,
		deleteCategory,
		updateCategory
	} from '$lib/data/concerns.ts';
	import { restoreCategory } from '$lib/data/restore.ts';
	import { offerUndo } from '$lib/deletes.ts';
	import type { ConcernCategory } from '$lib/jazz.generated.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { showFailure } from '$lib/stores/toast.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { startOnEdit, unsaved } from '$lib/stores/unsaved.svelte.ts';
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
	let confirming = $state(false);
	let nameInput = $state<HTMLInputElement | null>(null);

	const snapshot = () => JSON.stringify([name, colour]);
	let opening = $state<string | null>(null);
	const dirty = $derived(opening !== null && snapshot() !== opening);

	function startEditing() {
		if (opening === null) opening = snapshot();
	}

	onMount(() =>
		ui.set({
			title: editing ? strings.concerns.categoryEditTitle : strings.concerns.categoryNewTitle,
			back: backPath,
			actionLabel: strings.concerns.save,
			action: save,
			hideTabs: true
		})
	);

	onMount(() => () => unsaved.reset());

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

	$effect(() => unsaved.mark(dirty));

	// The sheet's Save runs this form's own save, and closes on a refused one.
	onMount(() =>
		unsaved.offerSave(async () => {
			await save();
			return !unsaved.dirty;
		})
	);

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

	async function save() {
		if (saving || !loaded) return;
		if (!name.trim()) {
			error = strings.concerns.errorName;
			invalid = true;
			showFailure(strings.concerns.errorName, nameInput);
			return;
		}
		if (!profileIdAtStart) {
			error = strings.concerns.errorProfile;
			showFailure(strings.concerns.errorProfile);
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
			await unsaved.saved();
			// From the edit form, go back to the list without a new entry, so back
			// does not open the edit form again.
			void goto(backPath, { replaceState: true });
		} catch (cause) {
			console.error('Could not save the category', cause);
			error = strings.concerns.errorSave;
			showFailure(strings.concerns.errorSave);
			saving = false;
		}
	}

	async function remove() {
		if (!id || !category || concernCount > 0) return;
		const row = { ...category };
		deleting = true;
		try {
			deleteCategory(db, id);
			confirming = false;
			offerUndo(strings.concerns.categoryDeleted, () => restoreCategory(db, row), 'category');
			await unsaved.saved();
			void goto(backPath, { replaceState: true });
		} catch (cause) {
			console.error('Could not delete the category', cause);
			error = strings.concerns.errorDelete;
			showFailure(strings.concerns.errorDelete);
			deleting = false;
		}
	}

	function onSubmit(event: SubmitEvent) {
		event.preventDefault();
		save();
	}
</script>

{#if !loaded}
	<div class="space-y-2 px-4" role="status" aria-label={strings.concerns.loading}>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else}
	<form class="px-4 pb-8 space-y-4" onsubmit={onSubmit} use:startOnEdit={startEditing}>
		<section class="{CARD_CLASS}">
			<Field
				label={strings.concerns.categoryName}
				bind:value={name}
				bind:element={nameInput}
				invalid={invalid}
				placeholder={strings.concerns.categoryNamePlaceholder}
				required
			/>
			<div class="px-4 py-3">
				<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.concerns.categoryColour}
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
							aria-label={strings.concerns.categoryColourLabel(option)}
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
						<p class="text-[14px] font-medium text-black dark:text-white">
							{strings.concerns.categoryDeleteTitle}
						</p>
						<p class="text-[12px] mt-muted">
							{concernCount > 0
								? strings.concerns.categoryDeleteBlocked(concernCount)
								: strings.concerns.categoryDeleteFree}
						</p>
					</div>
					<button
						type="button"
						class="shrink-0 h-10 px-4 rounded-xl text-[14px] font-medium text-[#c2564b] bg-black/[0.04] dark:bg-white/[0.07] disabled:opacity-40"
						disabled={concernCount > 0 || deleting}
						onclick={() => (confirming = true)}
					>
						{strings.concerns.categoryDelete}
					</button>
				</div>
			</section>
		{/if}

		{#if error}
			<p class="px-1 text-[13px] text-[#c2564b]" role="alert">{error}</p>
		{/if}
	</form>

	{#if editing && category}
		<DeleteSheet
			bind:open={confirming}
			title={strings.concerns.categoryDeleteConfirm}
			name={category.name}
			body={strings.concerns.categoryDeleteFree}
			confirmLabel={strings.nav.delete}
			cancelLabel={strings.nav.cancel}
			tier="category"
			busy={deleting}
			onConfirm={remove}
		/>
	{/if}
{/if}
