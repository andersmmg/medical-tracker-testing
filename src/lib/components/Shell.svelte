<script lang="ts">
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { App, Navbar, Page, Tabbar, TabbarLink } from 'konsta/svelte';
	import { onMount, type Snippet } from 'svelte';
	import Icon from './Icon.svelte';
	import ProfileSwitcher from './ProfileSwitcher.svelte';
	import SessionSync from './SessionSync.svelte';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';

	let { children }: { children: Snippet } = $props();

	const tabs = [
		{ href: '/', label: 'Home', icon: 'home' },
		{ href: '/visits', label: 'Visits', icon: 'visits' },
		{ href: '/meds', label: 'Meds', icon: 'meds' },
		{ href: '/concerns', label: 'Concerns', icon: 'concerns' },
		{ href: '/doctors', label: 'Doctors', icon: 'doctors' }
	] as const;

	let theme = $state<'ios' | 'material'>('ios');
	let switcherOpen = $state(false);

	const path = $derived($page.url.pathname);
	const nav = $derived(ui.nav);
	const title = $derived(
		nav?.title ??
			(path === '/profile'
				? 'Profile'
				: (tabs.find((tab) => tab.href === path)?.label ?? 'Medical Tracker'))
	);
	const barTextColour = $derived(contrastText(appState.activeProfile?.colour ?? '#2f7d75'));

	onMount(() => {
		theme = /Android/i.test(navigator.userAgent) ? 'material' : 'ios';
	});

	function isActive(href: string) {
		return href === '/' ? path === '/' : path.startsWith(href);
	}

	function goBack() {
		if (nav?.back) goto(nav.back);
	}

	function contrastText(hex: string) {
		const value = hex.replace('#', '');
		const r = parseInt(value.slice(0, 2), 16);
		const g = parseInt(value.slice(2, 4), 16);
		const b = parseInt(value.slice(4, 6), 16);
		return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#1a1d1c' : '#ffffff';
	}
</script>

<App {theme} class="bg-[#f7f7f5] dark:bg-[#121413]">
	<Page>
		<div class="sticky top-0 z-20">
			<Navbar title={title} style="position: relative">
				{#snippet left()}
					{#if nav?.back}
						<button
							class="flex items-center gap-0.5 -ml-2 px-1 py-1 text-[#2f7d75] dark:text-[#7fbdb4]"
							onclick={goBack}
							aria-label="Back"
						>
							<Icon name="back" size={22} />
							<span class="text-[15px]">Back</span>
						</button>
					{:else}
						<button
							class="flex items-center gap-2 min-w-0 max-w-[46vw] -ml-1 px-1 py-1"
							onclick={() => (switcherOpen = true)}
							aria-label="Switch profile"
						>
							{#if appState.activeProfile}
								<span
									class="w-6 h-6 rounded-full shrink-0 ring-1 ring-black/10 dark:ring-white/20"
									style="background-color: {appState.activeProfile.colour}"
								></span>
							{/if}
							<span class="text-[14px] font-medium text-black dark:text-white truncate">
								{appState.activeProfile?.name ?? 'Profile'}
							</span>
							<span class="text-black/35 dark:text-white/45 shrink-0">
								<Icon name="chevron-down" size={14} />
							</span>
						</button>
					{/if}
				{/snippet}

				{#snippet right()}
					{#if nav?.actionLabel}
						<button
							class="px-1 py-1 text-[15px] font-semibold text-[#2f7d75] dark:text-[#7fbdb4] disabled:opacity-40"
							onclick={() => nav?.action?.()}
							disabled={nav.actionBusy}
						>
							{nav.actionBusy ? 'Saving…' : nav.actionLabel}
						</button>
					{:else if appState.activeProfile && path !== '/profile'}
						<button
							class="px-1 py-1 text-black/55 dark:text-white/65"
							onclick={() => goto('/profile')}
							aria-label="Profile settings"
						>
							<Icon name="settings" size={21} />
						</button>
					{/if}
				{/snippet}
			</Navbar>

			{#if appState.showProfileBar && appState.activeProfile}
				<div
					class="h-[22px] flex items-center justify-center px-4"
					style="background-color: {appState.activeProfile.colour}"
					role="status"
				>
					<span
						class="text-[10px] font-semibold uppercase tracking-[0.14em] truncate"
						style="color: {barTextColour}"
					>
						{appState.activeProfile.name} · not your chart
					</span>
				</div>
			{/if}
		</div>

		<div class="pb-[calc(var(--k-safe-area-bottom)+96px)]">
			<div class="mx-auto w-full max-w-2xl">
				<SessionSync />
				{@render children()}
			</div>
		</div>
	</Page>

	{#if !nav?.hideTabs}
		<Tabbar icons labels class="fixed bottom-0 left-0 z-30">
			{#each tabs as tab (tab.href)}
				<TabbarLink href={tab.href} label={tab.label} active={isActive(tab.href)}>
					{#snippet icon()}
						<Icon name={tab.icon} size={22} />
					{/snippet}
				</TabbarLink>
			{/each}
		</Tabbar>
	{/if}

	<ProfileSwitcher bind:open={switcherOpen} />
</App>
