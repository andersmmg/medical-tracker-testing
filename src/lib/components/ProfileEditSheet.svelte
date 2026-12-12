<script lang="ts">
	import { app } from '$lib/jazz.generated.ts';
	import { PROFILE_COLOURS } from '$lib/profiles.ts';
	import { strings } from '$lib/strings.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { getDb } from 'jazz-tools/svelte';
	import AppSheet from './AppSheet.svelte';
	import { sheetDrag } from '$lib/sheet-drag.ts';
	import AppButton from './AppButton.svelte';
	import Icon from './Icon.svelte';
	import Saved from './Saved.svelte';

	const db = getDb();

	let name = $state('');
	let colour = $state<string>(PROFILE_COLOURS[0]);
	let saved = $state<'idle' | 'saving' | 'saved' | 'error'>('idle');
	let error = $state('');
	let filledFor = $state<string | null>(null);
	/** The form stays while the panel goes down, so the height never jumps. */
	let alive = $state(false);

	const profile = $derived(
		appState.isOwner ? (appState.profiles.find((row) => row.id === ui.editProfileId) ?? null) : null
	);

	// The form fills once per profile, so typing is never overwritten.
	$effect(() => {
		if (ui.editProfileId !== null) alive = true;
	});

	$effect(() => {
		if (!profile) {
			filledFor = null;
			return;
		}
		if (filledFor === profile.id) return;
		name = profile.name;
		colour = profile.colour;
		saved = 'idle';
		error = '';
		filledFor = profile.id;
	});

	function close() {
		if (saved === 'saving') return;
		ui.closeEdit();
	}

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (!profile || !appState.isOwner || saved === 'saving') return;
		const clean = name.trim();
		if (!clean) {
			error = strings.profile.nameRequired;
			saved = 'idle';
			return;
		}
		error = '';
		saved = 'saving';
		try {
			// Save locally and let it sync. Waiting for the server would hang with
			// no network, and the name is already on the device.
			await db.update(app.profiles, profile.id, { name: clean, colour });
			saved = 'saved';
			setTimeout(() => {
				if (saved === 'saved') ui.closeEdit();
			}, 600);
		} catch {
			saved = 'error';
			error = strings.errors.save;
		}
	}
</script>

<AppSheet
	opened={ui.editProfileId !== null}
	onBackdropClick={close}
	onClosed={() => (alive = false)}
	class="pb-safe"
>
	{#if alive}
		<div class="contents" use:sheetDrag={{ onClose: close }}>
		<div class="pt-2.5 pb-1 flex justify-center">
			<div class="h-1 w-9 rounded-full bg-black/15 dark:bg-white/20"></div>
		</div>

		<div class="flex items-center justify-between px-5 pt-1 pb-3">
			<h2 class="text-[17px] font-semibold text-black dark:text-white">{strings.profile.editTitle}</h2>
			<Saved state={saved} />
		</div>

		<form class="px-4 pb-6" onsubmit={save}>
			<p class="px-1 pb-4 text-[12px] mt-muted">
				{strings.profile.editHint}
			</p>

			<label class="block">
				<span class="block text-[12px] font-medium mt-muted mb-1.5 px-1">{strings.profile.nameLabel}</span>
				<input
					class="w-full rounded-xl bg-white dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/10 px-4 py-3 text-[15px] text-black dark:text-white outline-none focus:border-accent dark:focus:border-accent"
					type="text"
					bind:value={name}
					placeholder={strings.profile.namePlaceholder}
					autocomplete="off"
					maxlength="60"
				/>
			</label>

			<p class="block text-[12px] font-medium mt-muted mt-4 mb-2 px-1">{strings.profile.colour}</p>
			<div class="flex gap-3 px-1">
				{#each PROFILE_COLOURS as option (option)}
					<button
						type="button"
						class="w-9 h-9 rounded-full flex items-center justify-center active:brightness-95"
						style="background-color: {option}"
						aria-label={strings.profile.colourLabel(option)}
						aria-pressed={colour === option}
						onclick={() => (colour = option)}
					>
						{#if colour === option}
							<span class="text-white"><Icon name="check" size={16} /></span>
						{/if}
					</button>
				{/each}
			</div>

			{#if error}
				<p class="text-[13px] text-[#c2564b] px-1 mt-4" role="alert">{error}</p>
			{/if}

			<AppButton type="submit" class="w-full mt-5" disabled={saved === 'saving'}>
				{saved === 'saving' ? strings.common.saving : strings.nav.save}
			</AppButton>
		</form>
		</div>
	{/if}
</AppSheet>
