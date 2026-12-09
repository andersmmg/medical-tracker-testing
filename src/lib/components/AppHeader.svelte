<script lang="ts">
	import type { NavConfig } from '$lib/stores/ui.svelte.ts';
	import Icon from './Icon.svelte';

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

<header
	class="sticky top-0 z-20 border-b border-black/[0.06] bg-[#f7f7f5]/90 backdrop-blur-md dark:border-white/[0.07] dark:bg-[#121413]/90"
>
	{#if searching}
		<div class="mx-auto flex h-[var(--header-h)] w-full max-w-2xl items-center gap-1 px-4 lg:max-w-3xl">
			<label
				class="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl bg-black/[0.05] px-3 dark:bg-white/[0.08]"
			>
				<span class="shrink-0 text-black/40 dark:text-white/45"><Icon name="search" size={17} /></span>
				<input
					class="min-w-0 flex-1 bg-transparent text-[16px] text-black placeholder:text-black/35 focus:outline-none dark:text-white dark:placeholder:text-white/35"
					type="text"
					placeholder="Search this chart"
					aria-label="Search this chart"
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
				class="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-black/55 active:bg-black/[0.06] dark:text-white/65 dark:active:bg-white/[0.1]"
				onclick={onCloseSearch}
				aria-label="Close search"
			>
				<Icon name="close" size={20} />
			</button>
		</div>
	{:else}
		<div
			class="mx-auto grid h-[var(--header-h)] w-full max-w-2xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 lg:max-w-3xl"
		>
			<div class="flex min-w-0 items-center">
				{#if nav?.back}
					<button
						class="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-accent active:bg-black/[0.05] text-accent dark:active:bg-white/[0.08]"
						onclick={onBack}
						aria-label="Back"
					>
						<Icon name="back" size={24} />
					</button>
				{:else if profile}
					<button
						class="-ml-2 flex h-11 min-w-0 items-center rounded-full"
						onclick={onSwitchProfile}
						aria-label="Switch profile, {profile.name}"
					>
						<span
							class="flex h-9 min-w-0 items-center gap-1.5 rounded-full border border-black/[0.08] bg-black/[0.035] pl-1 pr-2.5 dark:border-white/[0.12] dark:bg-white/[0.06]"
						>
							<span
								class="h-5 w-5 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/20"
								style="background-color: {profile.colour}"
							></span>
							<span class="truncate text-[13px] font-medium text-black dark:text-white">
								{profile.name}
							</span>
							<span class="shrink-0 text-black/40 dark:text-white/50">
								<Icon name="chevron-down" size={13} />
							</span>
						</span>
					</button>
				{/if}
			</div>

			<h1
				class="max-w-[52vw] truncate text-center text-[15px] font-semibold tracking-tight text-black dark:text-white"
			>
				{title}
			</h1>

			<div class="flex min-w-0 items-center justify-end">
				{#if nav?.actionLabel}
					<button
						class="-mr-1 h-11 px-2 text-[15px] font-semibold text-accent disabled:opacity-40 text-accent"
						onclick={() => nav?.action?.()}
						disabled={nav.actionBusy}
					>
						{nav.actionBusy ? 'Saving…' : nav.actionLabel}
					</button>
				{:else}
					{#if searchable}
						<button
							class="flex h-11 w-11 items-center justify-center rounded-full text-black/55 active:bg-black/[0.05] dark:text-white/65 dark:active:bg-white/[0.08]"
							onclick={onOpenSearch}
							aria-label="Search"
						>
							<Icon name="search" size={21} />
						</button>
					{/if}
					{#if showSettings}
						<button
							class="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-black/55 active:bg-black/[0.05] dark:text-white/65 dark:active:bg-white/[0.08]"
							onclick={onSettings}
							aria-label="App settings"
						>
							<Icon name="settings" size={21} />
						</button>
					{/if}
				{/if}
			</div>
		</div>
	{/if}
</header>
