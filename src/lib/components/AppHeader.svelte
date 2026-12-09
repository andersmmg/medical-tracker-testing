<script lang="ts">
	import type { NavConfig } from '$lib/stores/ui.svelte.ts';
	import Icon from './Icon.svelte';

	let {
		title,
		nav = null,
		profile = null,
		showSettings = false,
		onBack,
		onSwitchProfile,
		onSettings
	}: {
		title: string;
		nav?: NavConfig | null;
		profile?: { name: string; colour: string } | null;
		showSettings?: boolean;
		onBack?: () => void;
		onSwitchProfile?: () => void;
		onSettings?: () => void;
	} = $props();
</script>

<header
	class="sticky top-0 z-20 border-b border-black/[0.06] bg-[#f7f7f5]/90 backdrop-blur-md dark:border-white/[0.07] dark:bg-[#121413]/90"
>
	<div
		class="mx-auto grid h-[var(--header-h)] w-full max-w-2xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 lg:max-w-3xl"
	>
		<div class="flex min-w-0 items-center">
			{#if nav?.back}
				<button
					class="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-[#2f7d75] active:bg-black/[0.05] dark:text-[#7fbdb4] dark:active:bg-white/[0.08]"
					onclick={onBack}
					aria-label="Back"
				>
					<Icon name="back" size={24} />
				</button>
			{:else if profile}
				<button
					class="-ml-2 flex h-11 min-w-0 items-center gap-2 rounded-full px-2"
					onclick={onSwitchProfile}
					aria-label="Switch profile, {profile.name}"
				>
					<span
						class="h-6 w-6 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/20"
						style="background-color: {profile.colour}"
					></span>
					<span class="truncate text-[14px] font-medium text-black dark:text-white">
						{profile.name}
					</span>
					<span class="shrink-0 text-black/35 dark:text-white/45">
						<Icon name="chevron-down" size={14} />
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
					class="-mr-1 h-11 px-2 text-[15px] font-semibold text-[#2f7d75] disabled:opacity-40 dark:text-[#7fbdb4]"
					onclick={() => nav?.action?.()}
					disabled={nav.actionBusy}
				>
					{nav.actionBusy ? 'Saving…' : nav.actionLabel}
				</button>
			{:else if showSettings}
				<button
					class="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-black/55 active:bg-black/[0.05] dark:text-white/65 dark:active:bg-white/[0.08]"
					onclick={onSettings}
					aria-label="Profile settings"
				>
					<Icon name="settings" size={21} />
				</button>
			{/if}
		</div>
	</div>
</header>
