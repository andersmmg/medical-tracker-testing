<script lang="ts">
	import { Navbar } from 'konsta/svelte';
	import type { NavConfig } from '$lib/stores/ui.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import Icon from './Icon.svelte';
	import { initial } from './ui.ts';

	let {
		title,
		nav = null,
		profile = null,
		showSettings = false,
		searchable = false,
		searching = false,
		query = $bindable(''),
		onBack,
		onSwitchProfile,
		onSettings,
		onOpenSearch,
		onCloseSearch,
		onEscape
	}: {
		title: string;
		nav?: NavConfig | null;
		profile?: { name: string; colour: string } | null;
		showSettings?: boolean;
		searchable?: boolean;
		searching?: boolean;
		query?: string;
		onBack?: () => void;
		onSwitchProfile?: () => void;
		onSettings?: () => void;
		onOpenSearch?: () => void;
		onCloseSearch?: () => void;
		onEscape?: () => void;
	} = $props();

	// The field appears on a tap, so the browser needs a nudge to focus it.
	function focusNow(node: HTMLInputElement) {
		node.focus();
	}
</script>

<Navbar class="mt-navbar" innerClass="mt-navbar-inner">
	{#if searching}
		<div class="mx-auto flex h-full w-full max-w-2xl items-center gap-1 px-4 lg:max-w-3xl">
			<label
				class="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl bg-black/[0.05] px-3 dark:bg-white/[0.08]"
			>
				<span class="shrink-0 text-icon-muted"><Icon name="search" size={17} /></span>
				<input
					class="min-w-0 flex-1 bg-transparent text-[16px] text-black placeholder:text-black/35 focus:outline-none dark:text-white dark:placeholder:text-white/35"
					type="text"
					placeholder={strings.nav.searchPlaceholder}
					aria-label={strings.a11y.searchField}
					enterkeyhint="search"
					autocomplete="off"
					spellcheck="false"
					use:focusNow
					bind:value={query}
					onkeydown={(event) => {
						if (event.key === 'Escape') onEscape?.();
					}}
				/>
			</label>
			<button
				class="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-icon-muted active:bg-black/[0.06] dark:active:bg-white/[0.1]"
				onclick={onCloseSearch}
				aria-label={strings.a11y.closeSearch}
			>
				<Icon name="close" size={20} />
			</button>
		</div>
	{:else}
		<div
			class="mx-auto grid h-full w-full max-w-2xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 lg:max-w-3xl"
		>
			<div class="flex min-w-0 items-center">
				{#if nav?.back}
					<button
						class="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-accent active:bg-black/[0.05] dark:active:bg-white/[0.08]"
						onclick={onBack}
						aria-label={strings.a11y.back}
					>
						<Icon name="back" size={24} />
					</button>
				{:else if profile}
					<button
						class="-ml-2 flex h-11 min-w-0 items-center rounded-full active:bg-black/[0.03] dark:active:bg-white/[0.05]"
						onclick={onSwitchProfile}
						aria-label={strings.a11y.switchProfile(profile.name)}
					>
						<span
							class="flex min-w-0 items-center gap-1.5 rounded-full border border-black/[0.08] bg-black/[0.035] p-2 dark:border-white/[0.12] dark:bg-white/[0.06]"
						>
							<span
								class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white ring-1 ring-black/10 dark:ring-white/20"
								style="background-color: {profile.colour}"
							>
								{initial(profile.name)}
							</span>
							<span class="truncate text-[13px] font-medium text-black dark:text-white">
								{profile.name}
							</span>
							<span class="shrink-0 text-icon-muted">
								<Icon name="chevron-down" size={13} />
							</span>
						</span>
					</button>
				{/if}
			</div>

			<h1
				class="mt-header-title max-w-[52vw] truncate text-center text-[15px] font-semibold tracking-tight text-black dark:text-white"
			>
				{title}
			</h1>

			<div class="flex min-w-0 items-center justify-end">
				{#if nav?.actionLabel}
					<button
						class="-mr-1 h-11 px-2 text-[15px] font-semibold text-accent active:bg-black/[0.03] disabled:opacity-40 dark:active:bg-white/[0.05]"
						onclick={() => nav?.action?.()}
						disabled={nav.actionBusy}
					>
						{nav.actionBusy ? strings.common.saving : nav.actionLabel}
					</button>
				{:else}
					{#if searchable}
						<button
							class="flex h-11 w-11 items-center justify-center rounded-full text-icon-muted active:bg-black/[0.05] dark:active:bg-white/[0.08]"
							onclick={onOpenSearch}
							aria-label={strings.a11y.search}
						>
							<Icon name="search" size={21} />
						</button>
					{/if}
					{#if showSettings}
						<button
							class="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-icon-muted active:bg-black/[0.05] dark:active:bg-white/[0.08]"
							onclick={onSettings}
							aria-label={strings.a11y.appSettings}
						>
							<Icon name="settings" size={21} />
						</button>
					{/if}
				{/if}
			</div>
		</div>
	{/if}
</Navbar>
