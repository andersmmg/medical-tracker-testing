<script lang="ts">
	import { authClient } from '$lib/auth-client.ts';
	import Icon from '$lib/components/Icon.svelte';
	import { initial, ROW_CIRCLE_CLASS } from '$lib/components/ui.ts';
	import Saved from '$lib/components/Saved.svelte';
	import { createProfile, PROFILE_COLOURS } from '$lib/profiles.ts';
	import { strings } from '$lib/strings.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { readIdentity, saveIdentity } from '$lib/stores/identity.ts';
	import { sessionMark } from '$lib/stores/session-mark.svelte.ts';
	import { sheetDrag } from '$lib/sheet-drag.ts';
	import { sheetStack } from '$lib/sheets.ts';
	import AppSheet from './AppSheet.svelte';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { getDb, getJazzSession } from 'jazz-tools/svelte';
	import { Button } from 'konsta/svelte';
	import { onMount } from 'svelte';
	import { goto } from '$lib/nav.ts';

	let {
		open = $bindable(false),
		view = $bindable<'list' | 'new'>('list')
	}: { open?: boolean; view?: 'list' | 'new' } = $props();

	const db = getDb();
	const session = getJazzSession();

	let name = $state('');
	let colour = $state<string>(PROFILE_COLOURS[1]);
	let busy = $state(false);
	let error = $state<string | null>(null);
	let saved = $state<'idle' | 'saving' | 'saved' | 'error'>('idle');
	let signingOut = $state(false);
	let sheetNode = $state<HTMLElement>();
	const storedIdentity = readIdentity();
	const accountId = $derived($session.user?.accountId ?? storedIdentity?.accountId ?? null);
	// The saved address shows at once; the session call below only refreshes it.
	let accountEmail = $state<string | null>(storedIdentity?.email ?? null);

	onMount(async () => {
		try {
			const { data } = await authClient.getSession();
			accountEmail = data?.user?.email ?? storedIdentity?.email ?? null;
			if (data?.user && accountId) {
				saveIdentity({ accountId, name: data.user.name ?? '', email: data.user.email ?? '' });
			}
		} catch {
			// Offline: show the saved address instead.
			accountEmail = storedIdentity?.email ?? null;
		}
	});

	function close() {
		open = false;
	}

	/** The list is back once the panel is down, so the height never jumps. */
	function settle() {
		view = 'list';
		name = '';
		error = null;
	}

	function choose(id: string) {
		appState.setActive(id);
		close();
	}

	function startNew() {
		view = 'new';
		name = '';
		error = null;
		saved = 'idle';
	}

	function startJoin() {
		sheetStack.giveWay();
		close();
		ui.openJoin();
	}

	async function createNewProfile(event: SubmitEvent) {
		event.preventDefault();
		if (busy || !accountId) return;
		const clean = name.trim();
		if (!clean) {
			error = strings.profile.nameRequired;
			return;
		}

		busy = true;
		error = null;
		saved = 'saving';
		try {
			const profile = await createProfile(db, {
				name: clean,
				colour,
				isSelf: false,
				accountId
			});
			saved = 'saved';
			appState.setActive(profile.id);
			name = '';
			view = 'list';
		} catch (cause) {
			saved = 'error';
			error = cause instanceof Error ? cause.message : strings.errors.createProfile;
		} finally {
			busy = false;
		}
	}

	async function signOut() {
		if (signingOut) return;
		signingOut = true;
		// Leave at once. The mark is cleared, so this screen and the next open ask
		// for a password, even when offline writes still wait to upload.
		sessionMark.leave();
		appState.reset();
		await session.signOut().catch(() => undefined);
		await authClient.signOut().catch(() => undefined);
		await session.refresh().catch(() => {});
		signingOut = false;
		close();
		await sheetStack.idle();
		await goto('/');
	}

	async function openManage() {
		sheetStack.giveWay();
		close();
		await sheetStack.idle();
		void goto('/profile');
	}
</script>

<AppSheet opened={open} onBackdropClick={close} onClosed={settle} class="pb-safe">
	<div class="contents" bind:this={sheetNode} use:sheetDrag={{ onClose: close }}>
	<div class="pt-2.5 pb-1 flex justify-center">
		<div class="h-1 w-9 rounded-full bg-black/15 dark:bg-white/20"></div>
	</div>

	<div class="flex items-center justify-between px-5 pt-1 pb-3">
		{#if view === 'new'}
			<button
				class="flex items-center gap-1 -ml-1 text-[15px] font-medium text-accent active:bg-black/[0.03] dark:active:bg-white/[0.05]"
				onclick={() => (view = 'list')}
			>
				<Icon name="back" size={17} /> {strings.profile.profiles}
			</button>
			<Saved state={saved} />
		{:else}
			<h2 class="text-[17px] font-semibold text-black dark:text-white">{strings.profile.profiles}</h2>
			<button
				class="text-[15px] font-medium text-accent active:bg-black/[0.03] dark:active:bg-white/[0.05]"
				onclick={close}
			>
				{strings.profile.done}
			</button>
		{/if}
	</div>

	{#if view === 'list'}
		<div class="px-4 pb-2">
			<div
				class="rounded-2xl bg-black/[0.03] dark:bg-white/[0.06] divide-y divide-black/[0.05] dark:divide-white/[0.07] overflow-hidden"
			>
				{#each appState.profileList as profile (profile.id)}
					<button
						class="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
						onclick={() => choose(profile.id)}
					>
						<span
							class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold text-white"
							style="background-color: {profile.colour}"
						>
							{initial(profile.name)}
						</span>
						<span class="min-w-0 flex-1">
							<span class="block text-[16px] font-medium text-black dark:text-white truncate">
								{profile.name}
							</span>
													<span class="block text-[12px] mt-muted">
							{profile.owner_account_id === accountId
								? profile.is_self
									? strings.profile.primaryProfile
									: strings.profile.secondaryProfile
								: strings.profile.sharedWithYou}
						</span>
					</span>
					{#if profile.owner_account_id !== accountId}
						<span
							class="shrink-0 rounded-full bg-black/[0.05] dark:bg-white/[0.08] px-2 py-0.5 text-[11px] font-medium text-black/55 dark:text-white/60"
						>
							{strings.profile.shared}
						</span>
					{/if}
					{#if appState.activeProfileId === profile.id}
							<span class="text-accent">
								<Icon name="check" size={20} />
							</span>
						{/if}
					</button>
				{/each}

				{#if appState.loading || appState.bootstrapping}
					<div class="px-4 py-4 text-[14px] mt-muted">{strings.profile.loadingProfiles}</div>
				{:else if appState.profiles.length === 0}
					<div class="px-4 py-4 text-[14px] mt-muted">{strings.profile.noProfiles}</div>
				{/if}
			</div>

			<div
				class="mt-3 overflow-hidden rounded-2xl bg-black/[0.03] divide-y divide-black/[0.05] dark:bg-white/[0.06] dark:divide-white/[0.07]"
			>
				<button class={ROW_CIRCLE_CLASS} onclick={startNew}>
					<span
						class="w-8 h-8 rounded-full bg-accent/10 dark:bg-accent/[0.14] text-accent flex items-center justify-center"
					>
						<Icon name="plus" size={18} />
					</span>
					<span class="flex-1 text-[15px] font-medium text-black dark:text-white">{strings.profile.addProfile}</span>
					<span class="text-icon-disabled"><Icon name="chevron-right" /></span>
				</button>

				{#if appState.activeProfile}
					<button class={ROW_CIRCLE_CLASS} onclick={openManage}>
						<span
							class="w-8 h-8 rounded-full bg-accent/10 dark:bg-accent/[0.14] text-accent flex items-center justify-center"
						>
							<Icon name="settings" size={17} />
						</span>
						<span class="flex-1 text-[15px] font-medium text-black dark:text-white">
							{strings.profile.manage}
						</span>
						<span class="text-icon-disabled"><Icon name="chevron-right" /></span>
					</button>
				{/if}

				<button class={ROW_CIRCLE_CLASS} onclick={startJoin}>
					<span
						class="w-8 h-8 rounded-full bg-accent/10 dark:bg-accent/[0.14] text-accent flex items-center justify-center"
					>
						<Icon name="users" size={18} />
					</span>
					<span class="flex-1 text-[15px] font-medium text-black dark:text-white">{strings.profile.joinAction}</span>
					<span class="text-icon-disabled"><Icon name="chevron-right" /></span>
				</button>
			</div>

			<button
				class="mt-3 rounded-2xl bg-black/[0.03] dark:bg-white/[0.06] {ROW_CIRCLE_CLASS}"
				onclick={signOut}
				disabled={signingOut}
			>
				<span class="text-[#c2564b]"><Icon name="logout" /></span>
				<span class="flex-1 text-[15px] font-medium text-[#c2564b]">
					{signingOut ? strings.profile.signingOut : strings.profile.signOut}
				</span>
			</button>

			<p class="text-[11px] mt-muted text-center mt-4">
				{strings.profile.signedInAs(accountEmail ?? strings.profile.accountFallback)}
			</p>
		</div>
	{:else}
		<form class="px-4 pb-4" onsubmit={createNewProfile}>
			<label class="block">
				<span class="block text-[12px] font-medium mt-muted mb-1.5 px-1">{strings.profile.nameLabel}</span>
				<input
					class="w-full rounded-xl bg-white dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/10 px-4 py-3 text-[15px] text-black dark:text-white outline-none focus:border-accent dark:focus:border-accent"
					type="text"
					bind:value={name}
					placeholder={strings.profile.namePlaceholder}
					autocomplete="off"
					required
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

			<Button large rounded type="submit" class="w-full mt-5 active:brightness-95" disabled={busy}>
				{busy ? strings.profile.creating : strings.profile.create}
			</Button>
			<p class="text-[11px] mt-muted text-center mt-3">
				{strings.profile.owned}
			</p>
		</form>
	{/if}
	</div>
</AppSheet>
