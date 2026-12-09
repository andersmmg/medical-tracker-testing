<script lang="ts">
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { App } from 'konsta/svelte';
	import { onMount, type Snippet } from 'svelte';
	import AddSheet from './AddSheet.svelte';
	import AppHeader from './AppHeader.svelte';
	import Icon from './Icon.svelte';
	import JoinSheet from './JoinSheet.svelte';
	import ProfileSwitcher from './ProfileSwitcher.svelte';
	import SearchResults from './SearchResults.svelte';
	import SessionSync from './SessionSync.svelte';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';

	let { children }: { children: Snippet } = $props();

	const tabs = [
		{ href: '/', label: 'Home', icon: 'home' },
		{ href: '/visits', label: 'Visits', icon: 'visits' },
		{ href: '/meds', label: 'Meds', icon: 'meds' },
		{ href: '/concerns', label: 'Concerns', icon: 'concerns' }
	] as const;
	const leftTabs = tabs.slice(0, 2);
	const rightTabs = tabs.slice(2);
	// Screens outside the bar still need a title; doctors keep their own pages.
	const screenTitles: Record<string, string> = { '/doctors': 'Doctors', '/profile': 'Profile' };

	let theme = $state<'ios' | 'material'>('ios');
	let switcherOpen = $state(false);
	let switcherView = $state<'list' | 'new'>('list');
	let addOpen = $state(false);
	let searchOpen = $state(false);
	let searchQuery = $state('');

	const path = $derived($page.url.pathname);
	const nav = $derived(ui.nav);
	const title = $derived(
		nav?.title ??
			screenTitles[path] ??
			tabs.find((tab) => tab.href === path)?.label ??
			'Medical Tracker'
	);
	const barTextColour = $derived(contrastText(appState.activeProfile?.colour ?? '#2f7d75'));
	const searchable = $derived(!nav?.hideTabs && !nav?.back);

	onMount(() => {
		theme = /Android/i.test(navigator.userAgent) ? 'material' : 'ios';
		// The back gesture closes search, so the page stays where it is.
		const onPop = () => {
			if (searchOpen) closeSearch(true);
		};
		window.addEventListener('popstate', onPop);
		return () => window.removeEventListener('popstate', onPop);
	});

	function openSearch() {
		if (searchOpen) return;
		searchOpen = true;
		history.pushState({ ...history.state, mtSearch: true }, '');
	}

	function endSearch() {
		searchOpen = false;
		searchQuery = '';
	}

	function closeSearch(fromBack = false) {
		if (!searchOpen) return;
		endSearch();
		if (!fromBack && history.state?.mtSearch) history.back();
	}

	// A move to another screen, by a result or by a tab, ends search.
	$effect(() => {
		path;
		if (searchOpen && !searchable) {
			searchOpen = false;
			searchQuery = '';
		}
	});

	function isActive(href: string) {
		return href === '/' ? path === '/' : path.startsWith(href);
	}

	function goBack() {
		if (nav?.back) goto(nav.back);
	}

	function openSwitcher() {
		switcherView = 'list';
		switcherOpen = true;
	}

	function openNewProfile() {
		switcherView = 'new';
		switcherOpen = true;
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
	<div class="min-h-dvh">
		<AppHeader
			{title}
			{nav}
			profile={appState.activeProfile}
			showSettings={!!appState.activeProfile && path !== '/profile'}
			searchable={searchable}
			searching={searchOpen}
			bind:query={searchQuery}
			onBack={goBack}
			onSwitchProfile={openSwitcher}
			onSettings={() => goto('/profile')}
			onOpenSearch={openSearch}
			onCloseSearch={() => closeSearch()}
			onEscape={() => closeSearch()}
		/>

		{#if appState.showProfileBar && appState.activeProfile}
			<div
				class="flex h-[22px] items-center justify-center px-4"
				style="background-color: {appState.activeProfile.colour}"
				role="status"
			>
				<span
					class="truncate text-[10px] font-semibold uppercase tracking-[0.14em]"
					style="color: {barTextColour}"
				>
					{appState.activeProfile.name} · not your chart
				</span>
			</div>
		{/if}

		<main class={nav?.hideTabs ? '' : 'pb-[calc(var(--tabbar-h)+var(--safe-b)+var(--page-bottom))]'}>
			<div class="mx-auto w-full max-w-2xl pt-[var(--page-top)] lg:max-w-3xl">
				<SessionSync />
				{@render children()}
			</div>
		</main>
	</div>

	{#if !nav?.hideTabs}
		<nav
			class="fixed inset-x-0 bottom-0 z-30 border-t border-black/[0.07] bg-[#f7f7f5] pb-[var(--safe-b)] dark:border-white/[0.08] dark:bg-[#121413]"
			aria-label="Main"
		>
			<div class="mx-auto grid h-[var(--tabbar-h)] w-full max-w-2xl grid-cols-5 lg:max-w-3xl">
				{#each leftTabs as tab (tab.href)}
					<a
						href={tab.href}
						class="flex min-h-11 flex-col items-center justify-center gap-1 text-[10px] font-medium {isActive(
							tab.href
						)
							? 'text-[#2f7d75] dark:text-[#7fbdb4]'
							: 'text-black/45 dark:text-white/50'}"
						aria-current={isActive(tab.href) ? 'page' : undefined}
					>
						<Icon name={tab.icon} size={22} />
						<span>{tab.label}</span>
					</a>
				{/each}

				<div class="relative flex justify-center">
					{#if appState.canEdit}
						<button
							class="absolute -top-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#2f7d75] text-white shadow-[0_6px_16px_rgba(24,40,38,0.28)] transition-transform active:scale-95"
							onclick={() => (addOpen = true)}
							aria-label="Add"
							aria-haspopup="dialog"
						>
							<Icon name="plus" size={26} />
						</button>
					{/if}
				</div>

				{#each rightTabs as tab (tab.href)}
					<a
						href={tab.href}
						class="flex min-h-11 flex-col items-center justify-center gap-1 text-[10px] font-medium {isActive(
							tab.href
						)
							? 'text-[#2f7d75] dark:text-[#7fbdb4]'
							: 'text-black/45 dark:text-white/50'}"
						aria-current={isActive(tab.href) ? 'page' : undefined}
					>
						<Icon name={tab.icon} size={22} />
						<span>{tab.label}</span>
					</a>
				{/each}
			</div>
		</nav>
	{/if}

	{#if searchOpen}
		<SearchResults query={searchQuery} onPick={endSearch} />
	{/if}

	{#if appState.canEdit}
		<AddSheet bind:open={addOpen} onNewProfile={openNewProfile} />
	{/if}
	<ProfileSwitcher bind:open={switcherOpen} bind:view={switcherView} />
	<JoinSheet open={ui.joinOpen} onClose={() => ui.closeJoin()} />
</App>
