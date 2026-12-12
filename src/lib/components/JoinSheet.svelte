<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import { strings } from '$lib/strings.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { toast } from '$lib/stores/toast.svelte.ts';
	import { Button } from 'konsta/svelte';
	import AppSheet from './AppSheet.svelte';
	import { sheetDrag } from '$lib/sheet-drag.ts';
	import { sheetStack } from '$lib/sheets.ts';
	import Icon from './Icon.svelte';

	let {
		open = false,
		onClose,
		onJoined
	}: { open?: boolean; onClose?: () => void; onJoined?: (profileId: string) => void } = $props();

	let code = $state('');
	let busy = $state(false);
	let message = $state('');
	let failed = $state(false);

	const clean = $derived(code.toUpperCase().replace(/[^A-Z0-9]/g, ''));
	const ready = $derived(clean.length === 8);

	function close() {
		if (busy) return;
		code = '';
		message = '';
		onClose?.();
	}

	function onInput(event: Event) {
		code = (event.currentTarget as HTMLInputElement).value.toUpperCase();
	}

	/** The membership syncs back from the server, so give it a moment. */
	async function waitForProfile(id: string): Promise<boolean> {
		for (let attempt = 0; attempt < 40; attempt++) {
			if (appState.profiles.some((profile) => profile.id === id)) return true;
			await new Promise((resolve) => setTimeout(resolve, 250));
		}
		return false;
	}

	async function join(event: SubmitEvent) {
		event.preventDefault();
		if (busy || !ready) return;
		// The code is checked on the server, so joining needs a connection.
		if (!navigator.onLine) {
			fail(strings.offline.needConnection);
			return;
		}
		busy = true;
		message = '';
		failed = false;
		try {
			const response = await fetch('/api/join', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ code: clean })
			});
			const data = await response.json().catch(() => ({}));
			if (!response.ok) {
				fail(
					data.error === 'own_profile'
						? strings.errors.joinOwn
						: data.error === 'signed_out'
							? strings.errors.joinSignedOut
							: strings.errors.joinCode
				);
				return;
			}
			if (!(await waitForProfile(data.profileId))) {
				fail(strings.errors.joinSlow);
				return;
			}
			appState.setActive(data.profileId);
			code = '';
			onJoined?.(data.profileId);
			onClose?.();
			// Let the panel go down first, so the page does not move with it.
			await sheetStack.idle();
			await goto('/');
		} catch {
			fail(strings.errors.joinFailed);
		} finally {
			busy = false;
		}
	}

	function fail(text: string) {
		message = text;
		failed = true;
		toast.show(text);
	}
</script>

<AppSheet opened={open} onBackdropClick={close} class="pb-safe">
	<div class="contents" use:sheetDrag={{ onClose: close }}>
	<div class="pt-2.5 pb-1 flex justify-center">
		<div class="h-1 w-9 rounded-full bg-black/15 dark:bg-white/20"></div>
	</div>

	<div class="flex items-center justify-between px-5 pt-1 pb-3">
		<h2 class="text-[17px] font-semibold text-black dark:text-white">{strings.profile.joinTitle}</h2>
		<button
			class="text-[15px] font-medium text-accent active:bg-black/[0.03] disabled:opacity-50 dark:active:bg-white/[0.05]"
			onclick={close}
			disabled={busy}
		>
			{strings.profile.close}
		</button>
	</div>

	<form class="px-4 pb-6" onsubmit={join}>
		<div class="flex items-center gap-2 px-1 text-black/50 dark:text-white/60">
			<span class="text-icon-muted"><Icon name="users" size={18} /></span>
			<p class="text-[12px]">{strings.profile.joinCodeHint}</p>
		</div>

		<label class="mt-4 block">
			<span class="sr-only">{strings.profile.joinCodeLabel}</span>
			<input
				class="w-full rounded-xl bg-white dark:bg-white/[0.07] border px-4 py-3.5 text-center text-[19px] mt-code text-black dark:text-white outline-none focus:border-accent dark:focus:border-accent placeholder:tracking-normal placeholder:text-[15px] placeholder:font-sans placeholder:text-black/30 dark:placeholder:text-white/30 disabled:opacity-60 {failed
					? 'border-[#c2564b]/60'
					: 'border-black/[0.08] dark:border-white/10'}"
				type="text"
				value={code}
				oninput={onInput}
				placeholder={strings.profile.joinPlaceholder}
				inputmode="text"
				autocapitalize="characters"
				autocomplete="off"
				autocorrect="off"
				spellcheck="false"
				maxlength="20"
				disabled={busy}
			/>
		</label>

		{#if message}
			<p class="mt-3 px-1 text-[13px] text-[#c2564b]" role="alert">{message}</p>
		{/if}

		<Button large rounded type="submit" class="w-full mt-5 active:brightness-95" disabled={busy || !ready}>
			{busy ? strings.profile.joinSubmitting : strings.profile.joinSubmit}
		</Button>
	</form>
	</div>
</AppSheet>
