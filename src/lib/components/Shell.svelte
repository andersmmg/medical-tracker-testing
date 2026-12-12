<script lang="ts">
	import { afterNavigate, beforeNavigate } from '$app/navigation';
	import { page } from '$app/stores';
	import { App, Tabbar } from 'konsta/svelte';
	import { onMount, type Snippet } from 'svelte';
	import AddSheet from './AddSheet.svelte';
	import AppHeader from './AppHeader.svelte';
	import Icon from './Icon.svelte';
	import JoinSheet from './JoinSheet.svelte';
	import ProfileEditSheet from './ProfileEditSheet.svelte';
	import ProfileSwitcher from './ProfileSwitcher.svelte';
	import SearchResults from './SearchResults.svelte';
	import SessionSync from './SessionSync.svelte';
	import Toast from './Toast.svelte';
	import UpdateBanner from './UpdateBanner.svelte';
	import UnsavedSheet from './UnsavedSheet.svelte';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { toast } from '$lib/stores/toast.svelte.ts';
	import { update } from '$lib/stores/update.svelte.ts';
	import { HOME_TAB, settings, TABS } from '$lib/stores/settings.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { unsaved } from '$lib/stores/unsaved.svelte.ts';
	import { backLog } from '$lib/stores/back-log.svelte.ts';
	import {
		armGuard,
		armHome,
		armOnTouch,
		browserBack,
		goto as open,
		isQuietPop,
		ownPush,
		popHistory,
		previous,
		seed,
		setRoots,
		watchHistory
	} from '$lib/nav.ts';

	let { children }: { children: Snippet } = $props();

	// Screens outside the bar still need a title; doctors keep their own pages.
	const screenTitles: Record<string, string> = {
		'/doctors': strings.nav.doctors,
		'/profile': strings.nav.profile
	};

	let switcherOpen = $state(false);
	let switcherView = $state<'list' | 'new'>('list');
	let addOpen = $state(false);
	let searchOpen = $state(false);
	let searchQuery = $state('');
	/** A pushed screen slides in one way, our back button and the system back the
	 *  other. Only the browser's own left-edge swipe skips the slide. */
	let direction = $state<'fwd' | 'back' | 'none'>('fwd');
	let forcedBack = false;
	/** When a touch began at the left edge, where the browser starts its swipe. */
	let edgeTouchAt = 0;
	/** The only element that scrolls. */
	let scroller = $state<HTMLElement | null>(null);

	const path = $derived($page.url.pathname);
	const nav = $derived(ui.nav);
	const chosen = $derived(
		settings.tabs.map((href) => TABS.find((tab) => tab.href === href) ?? TABS[0])
	);
	const barTabs = $derived([HOME_TAB, chosen[0], chosen[1], chosen[2]]);
	const title = $derived(
		nav?.title ??
			screenTitles[path] ??
			barTabs.find((tab) => tab.href === path)?.label ??
			strings.app.name
	);
	const barTextColour = $derived(contrastText(appState.activeProfile?.colour ?? '#4b5a66'));
	const searchable = $derived(!nav?.hideTabs && !nav?.back);
	const panelOpen = $derived(addOpen || switcherOpen || ui.joinOpen || ui.editProfileId !== null);
	/** A sheet holds one history entry, so back closes it instead of leaving the screen. */
	let heldBySheet = $state(false);
	let heldHref = '';

	onMount(() => {
		// The shell owns the viewport; the document itself never scrolls.
		document.documentElement.classList.add('mt-app');
		// The lines of the last run come back, then this run starts its own.
		backLog.load();
		watchHistory(() => handleBack('nav'));
		seed(path);
		armGuard();

		// The back gesture closes search, so the page stays where it is.
		const onPop = () => {
			backLog.add(`pop ${location.pathname} ${history.state?.mtHold ? 'held' : 'plain'}`, 'pop');
			// A pop this code caused itself moves nothing on the screen.
			if (isQuietPop()) {
				backLog.add('pop: own, ignored', 'pop');
				return;
			}
			// The screen changes with the one write it needs; nothing else is written
			// until the person touches the screen again.
			browserBack(() => handleBack('pop'));
		};

		// No "Copy link address", no long-press lookup. Fields keep their own menu.
		const onMenu = (event: MouseEvent) => {
			const target = event.target as HTMLElement | null;
			if (target?.closest('input, textarea, .mt-select, [contenteditable="true"]')) return;
			event.preventDefault();
		};

		// A swipe from the left edge is the browser's own back, which already slid
		// the page. A tap clears the mark, so the in-app back button still slides.
		let lastMoveX = -999;
		const onTouchStart = (event: TouchEvent) => {
			const x = event.touches[0]?.clientX;
			backLog.add(`touch start x=${Math.round(x ?? -1)}`, 'touch');
			backLog.add('gesture: start', 'gesture');
			armOnTouch();
			if (x !== undefined && x <= 16) edgeTouchAt = performance.now();
		};
		const onTouchMove = (event: TouchEvent) => {
			const x = event.touches[0]?.clientX;
			if (x === undefined) return;
			const rounded = Math.round(x);
			if (Math.abs(rounded - lastMoveX) < 24) return;
			lastMoveX = rounded;
			backLog.add(`touch move x=${rounded}`, 'touch');
		};
		const onTouchEnd = () => {
			lastMoveX = -999;
			backLog.add('touch end', 'touch');
			backLog.add('gesture: end', 'gesture');
		};
		const onTouchCancel = () => {
			lastMoveX = -999;
			backLog.add('touch cancel', 'touch');
			backLog.add('gesture: end', 'gesture');
		};
		// A finger or a pen, not a mouse: a desktop click would only fill the log.
		const onPointerDown = (event: PointerEvent) => {
			armOnTouch();
			if (event.pointerType === 'mouse') return;
			backLog.add(`pointer down ${event.pointerType} x=${Math.round(event.clientX)}`, 'touch');
		};
		// A mouse or a keyboard arms it too, so a desktop tab is never left open.
		const onKeyDown = () => armOnTouch();
		const onTap = () => {
			edgeTouchAt = 0;
		};

		window.addEventListener('popstate', onPop);
		document.addEventListener('contextmenu', onMenu);
		window.addEventListener('touchstart', onTouchStart, { passive: true });
		window.addEventListener('touchmove', onTouchMove, { passive: true });
		window.addEventListener('touchend', onTouchEnd, { passive: true });
		window.addEventListener('touchcancel', onTouchCancel, { passive: true });
		window.addEventListener('pointerdown', onPointerDown, { passive: true });
		window.addEventListener('click', onTap, true);
		window.addEventListener('keydown', onKeyDown, { passive: true });
		return () => {
			window.removeEventListener('popstate', onPop);
			document.removeEventListener('contextmenu', onMenu);
			window.removeEventListener('touchstart', onTouchStart);
			window.removeEventListener('touchmove', onTouchMove);
			window.removeEventListener('touchend', onTouchEnd);
			window.removeEventListener('touchcancel', onTouchCancel);
			window.removeEventListener('pointerdown', onPointerDown);
			window.removeEventListener('click', onTap, true);
			window.removeEventListener('keydown', onKeyDown);
			document.documentElement.classList.remove('mt-app');
		};
	});

	// Each screen starts at its top. This runs as the arriving page mounts, after
	// its layout and before its first paint, so the page that leaves keeps the
	// scroll it had for its whole exit instead of jumping to its top first.
	function startAtTop(_node: HTMLElement) {
		if (scroller) scroller.scrollTop = 0;
	}

	// The bar tabs are the screens a back goes Home from.
	$effect(() => {
		setRoots([HOME_TAB.href, ...settings.tabs]);
	});

	// One held entry sits on every screen, so the system back always stops here.
	afterNavigate(() => {
		backLog.add(`shown ${path}`, 'slide');
		armGuard();
	});

	// A sheet pushes one history entry, so a back gesture pops that entry and the
	// sheet closes on the same screen.
	$effect(() => {
		if (panelOpen && !heldBySheet) {
			heldBySheet = true;
			heldHref = location.href;
			ownPush({ ...history.state, mtSheet: true });
			backLog.add(`sheet open: ${sheetName()}`, 'sheet');
		}
	});

	// A button that closes the sheet gives the entry back, so one back press is
	// never swallowed. A navigation out of the sheet keeps its own entry. The
	// check waits for that navigation to land, or it would cancel it.
	$effect(() => {
		if (panelOpen || !heldBySheet) return;
		heldBySheet = false;
		backLog.add('sheet closed', 'sheet');
		const href = heldHref;
		setTimeout(() => {
			if (history.state?.mtSheet && location.href === href) popHistory();
		}, 250);
	});

	// Home holds an entry, so a press there pops it and the shell puts it back:
	// nothing moves and the app never closes. The watcher takes a press with no
	// entry left to stop it. Every other screen leaves the press to history, so
	// the edge swipe still slides the page; the shell follows the pop.
	type Guard = {
		destroy: () => void;
		addEventListener: (type: string, run: (event: Event) => void) => void;
	};
	let guardGen = $state(0);

	$effect(() => {
		guardGen;
		if (path !== HOME_TAB.href) return;
		if (panelOpen || searchOpen || unsaved.ask || ui.sheets > 0) return;
		const Ctor = (globalThis as unknown as { CloseWatcher?: new () => Guard }).CloseWatcher;
		if (typeof Ctor !== 'function') return;
		let watcher: Guard;
		try {
			watcher = new Ctor();
		} catch {
			return;
		}
		watcher.addEventListener('cancel', (event) => {
			event.preventDefault();
			backLog.add('back request: cancel', 'home');
			backOne();
		});
		// A request with no tap behind it goes through; stay ready for the next.
		watcher.addEventListener('close', () => {
			backLog.add('back request: close', 'home');
			guardGen += 1;
		});
		return () => watcher.destroy();
	});

	function openSearch() {
		if (searchOpen) return;
		backLog.add('search open', 'search');
		searchOpen = true;
		ownPush({ ...history.state, mtSearch: true });
	}

	function endSearch() {
		searchOpen = false;
		searchQuery = '';
	}

	function closeSearch(fromBack = false) {
		if (!searchOpen) return;
		backLog.add(`search closed${fromBack ? ' by back' : ''}`, 'search');
		endSearch();
		if (!fromBack && history.state?.mtSearch) popHistory();
	}

	// A move to another screen, by a result or by a tab, ends search.
	$effect(() => {
		path;
		if (searchOpen && !searchable) {
			searchOpen = false;
			searchQuery = '';
		}
	});

	beforeNavigate(({ type, to }) => {
		backLog.add(`navigate ${type} to ${to?.url.pathname ?? '?'}`, 'slide');
		// Only a left-edge swipe, just finished, brings its own browser slide.
		const edgeSwipe = edgeTouchAt > 0 && performance.now() - edgeTouchAt < 800;
		direction = forcedBack ? (edgeSwipe ? 'none' : 'back') : type === 'popstate' ? 'back' : 'fwd';
		edgeTouchAt = 0;
		forcedBack = false;
	});

	function isActive(href: string) {
		return href === '/' ? path === '/' : path.startsWith(href);
	}

	function go(where: string) {
		void open(where);
	}

	function goBack() {
		if (!nav?.back) return;
		backLog.add('header back', 'button');
		// A form with changes asks first; the sheet sends the person on.
		if (unsaved.dirty) {
			backLog.add('header back: asks about changes', 'button');
			unsaved.askToLeave(nav.back);
			return;
		}
		forcedBack = true;
		go(nav.back);
	}

	/**
	 * One back the system sent. A pop reaches here from `popstate`; a traversal
	 * the browser cannot finish reaches here from the navigate watch.
	 */
	function handleBack(source: 'pop' | 'nav') {
		if (searchOpen) {
			backLog.add('back: closes search', source);
			closeSearch(true);
			return;
		}
		if (panelOpen) {
			backLog.add('back: closes a sheet', source);
			heldBySheet = false;
			addOpen = false;
			switcherOpen = false;
			ui.closeJoin();
			ui.closeEdit();
			return;
		}
		// A swipe lands on the screen's own held entry, with its URL unchanged.
		// That is the person's back too, so it goes where the screen's back goes.
		backOne();
	}

	/** The system back, on the screen the person is looking at now. */
	function backOne() {
		// Home keeps the app open, and says nothing about it. The press popped the
		// held entry, so put it back and the next press stops here too.
		if (path === HOME_TAB.href) {
			backLog.add('back: home stays', 'button');
			armHome();
			return;
		}

		// Another bar tab goes Home. A trail that runs out goes Home too: the app,
		// not the browser, always opens the next screen.
		const target = previous(path) ?? nav?.back ?? HOME_TAB.href;
		if (unsaved.dirty) {
			backLog.add('back: asks about changes', 'button');
			unsaved.askToLeave(target);
			return;
		}
		backLog.add(`back: to ${target}`, 'button');
		forcedBack = true;
		go(target);
	}

	/**
	 * A form, a sheet, search or a field in use holds the update reload until it
	 * closes. A press during one waits; it never reloads under the person.
	 */
	function reloadBlocked() {
		if (addOpen || switcherOpen || ui.joinOpen || ui.editProfileId || ui.nav?.hideTabs || searchOpen)
			return true;
		if (document.querySelector('[role="dialog"][aria-modal="true"]')) return true;
		const active = document.activeElement as HTMLElement | null;
		const tag = active?.tagName;
		return !!active && (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active.isContentEditable);
	}

	// The update store reloads the screen shown, not the last URL it heard of.
	$effect(() => {
		update.screenHref = $page.url.href;
	});

	async function applyUpdate() {
		await update.apply(reloadBlocked);
	}

	// A held update runs as soon as the screen that blocked it is gone.
	$effect(() => {
		if (!update.pending) return;
		const timer = setInterval(() => {
			if (!reloadBlocked()) void update.flush(reloadBlocked);
		}, 700);
		return () => clearInterval(timer);
	});

	/**
	 * Slide the arriving page in. The from-state is painted straight away, so the
	 * page is laid out and on its own layer before the tween starts; the tween
	 * then only moves and fades that layer. Starting both in one frame is what
	 * made Android drop frames.
	 */
	function slide(node: HTMLElement, dir: 'fwd' | 'back' | 'none') {
		if (dir === 'none' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		node.style.opacity = '0.35';
		node.style.transform = `translate3d(${dir === 'back' ? -12 : 12}px, 0, 0)`;
		const frame = requestAnimationFrame(() => {
			node.style.opacity = '';
			node.style.transform = '';
			node.classList.add(dir === 'back' ? 'mt-page-back' : 'mt-page-fwd');
		});
		return {
			destroy() {
				cancelAnimationFrame(frame);
			}
		};
	}

	function openSwitcher() {
		switcherView = 'list';
		switcherOpen = true;
	}

	function openNewProfile() {
		switcherView = 'new';
		switcherOpen = true;
	}

	/** The sheets that together make the panel open now, for the log. */
	function sheetName() {
		const open: string[] = [];
		if (addOpen) open.push('add');
		if (switcherOpen) open.push('switcher');
		if (ui.joinOpen) open.push('join');
		if (ui.editProfileId) open.push('edit');
		return open.join('+') || 'none';
	}

	function contrastText(hex: string) {
		const value = hex.replace('#', '');
		const r = parseInt(value.slice(0, 2), 16);
		const g = parseInt(value.slice(2, 4), 16);
		const b = parseInt(value.slice(4, 6), 16);
		return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#1a1d1c' : '#ffffff';
	}
</script>

<App theme={settings.theme_style} materialTouchRipple={false} class="bg-[#f7f7f5] dark:bg-[#121413]">
	<div class="mt-shell flex flex-col overflow-hidden">
		<AppHeader
			{title}
			{nav}
			profile={appState.activeProfile}
			showSettings={!!appState.activeProfile && path !== '/settings'}
			{searchable}
			searching={searchOpen}
			bind:query={searchQuery}
			onBack={goBack}
			onSwitchProfile={openSwitcher}
			onSettings={() => go('/settings')}
			onOpenSearch={openSearch}
			onCloseSearch={() => closeSearch()}
			onEscape={() => closeSearch()}
		/>

		{#if appState.showProfileBar && appState.activeProfile}
			<div
				class="flex h-[22px] shrink-0 items-center justify-center px-4"
				style="background-color: {appState.activeProfile.colour}"
				role="status"
			>
				<span
					class="truncate text-[10px] font-semibold uppercase tracking-[0.14em]"
					style="color: {barTextColour}"
				>
					{strings.app.profileStrip(appState.activeProfile.name)}
				</span>
			</div>
		{/if}

		<main
			bind:this={scroller}
			class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain {nav?.hideTabs
				? ''
				: 'pb-[calc(var(--tabbar-h)+var(--safe-b)+var(--page-bottom))]'}"
			id="mt-content"
		>
			<div class="mx-auto w-full max-w-2xl pt-[var(--page-top)] lg:max-w-3xl">
				<SessionSync />
				{#key path}
					<div use:slide={direction} use:startAtTop>
						{@render children()}
					</div>
				{/key}
			</div>
		</main>
		<!-- Inside the shell, so an installed iOS app can anchor the bar to the
		     full screen height instead of the short viewport. -->
		{#if !nav?.hideTabs}
			<Tabbar class="mt-tabbar" innerClass="mt-tabbar-inner" aria-label={strings.a11y.mainNav}>
				<div class="mx-auto grid h-[var(--tabbar-h)] w-full max-w-2xl grid-cols-5 lg:max-w-3xl">
					{#each [barTabs[0], barTabs[1]] as tab (tab.href)}
						<button
							type="button"
							onclick={() => go(tab.href)}
							class="mx-1.5 my-1.5 flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-medium active:bg-black/[0.06] dark:active:bg-white/[0.1] {isActive(
								tab.href
							)
								? 'mt-tab-active bg-accent/10 text-accent dark:bg-accent/[0.14]'
								: 'text-[#7c8488] dark:text-[#8f989c]'}"
							aria-current={isActive(tab.href) ? 'page' : undefined}
						>
							<Icon name={tab.icon} size={22} />
							<span>{tab.label}</span>
						</button>
					{/each}

					<div class="relative flex justify-center">
						{#if appState.canEdit}
							<button
								class="absolute -top-4 flex h-14 w-14 items-center justify-center rounded-full bg-accent-fill text-white shadow-[0_6px_16px_rgba(24,40,38,0.28)] transition-transform active:scale-95 active:brightness-95"
								onclick={() => (addOpen = true)}
								aria-label={strings.a11y.add}
								aria-haspopup="dialog"
							>
								<Icon name="plus" size={26} />
							</button>
						{:else}
							<!-- View-only: same spot and tap size, but no fill and no shadow. -->
							<button
								type="button"
								class="absolute -top-2.5 flex h-11 w-11 items-center justify-center rounded-full bg-[#e5e7e5] text-[#9aa1a0] transition-transform active:scale-95 active:brightness-95 dark:bg-[#222725] dark:text-[#69726f]"
								onclick={() => toast.show(strings.errors.viewerAdd)}
								aria-label={strings.a11y.addUnavailable}
								aria-disabled="true"
							>
								<Icon name="plus" size={22} />
							</button>
						{/if}
					</div>

					{#each [barTabs[2], barTabs[3]] as tab (tab.href)}
						<button
							type="button"
							onclick={() => go(tab.href)}
							class="mx-1.5 my-1.5 flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-medium active:bg-black/[0.06] dark:active:bg-white/[0.1] {isActive(
								tab.href
							)
								? 'mt-tab-active bg-accent/10 text-accent dark:bg-accent/[0.14]'
								: 'text-[#7c8488] dark:text-[#8f989c]'}"
							aria-current={isActive(tab.href) ? 'page' : undefined}
						>
							<Icon name={tab.icon} size={22} />
							<span>{tab.label}</span>
						</button>
					{/each}
				</div>
			</Tabbar>
		{/if}
	</div>

	{#if searchOpen}
		<SearchResults query={searchQuery} onPick={endSearch} />
	{/if}

	{#if appState.canEdit}
		<AddSheet bind:open={addOpen} onNewProfile={openNewProfile} />
	{/if}
	<ProfileSwitcher bind:open={switcherOpen} bind:view={switcherView} />
	<JoinSheet open={ui.joinOpen} onClose={() => ui.closeJoin()} />
	<ProfileEditSheet />
	<div class="mt-edge" aria-hidden="true"></div>
	<UnsavedSheet />
	<Toast compact={!!nav?.hideTabs} />
	<UpdateBanner compact={!!nav?.hideTabs} onUpdate={applyUpdate} />
</App>
