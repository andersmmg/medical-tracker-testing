<script lang="ts">
	import AppSheet from './AppSheet.svelte';
	import Icon from './Icon.svelte';
	import PharmacyForm from './PharmacyForm.svelte';
	import type { Pharmacy } from '$lib/jazz.generated.ts';
	import { popHistory } from '$lib/nav.ts';
	import { sheetDrag } from '$lib/sheet-drag.ts';
	import { strings } from '$lib/strings.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { onMount } from 'svelte';

	/** One pharmacy picker. A pick closes it; the footer adds a new one. */
	let {
		open = $bindable(false),
		selected = [],
		onPick
	}: {
		open?: boolean;
		selected?: string[];
		onPick?: (pharmacy: Pharmacy) => void;
	} = $props();

	let view = $state<'list' | 'new'>('list');
	let query = $state('');
	/** One held history entry, so a system back closes the sheet, not the screen. */
	let held = false;
	let heldHref = '';
	/** The visible viewport above the keyboard, and where it starts. */
	let viewportHeight = $state(0);
	let viewportTop = $state(0);
	/** The viewport as the sheet opened: the keyboard is measured from here. */
	let openHeight = $state(0);

	const local = $derived(
		profileData.pharmacies
			.slice()
			.sort((a, b) => a.name.localeCompare(b.name))
	);
	const empty = $derived(local.length === 0);
	const term = $derived(query.trim().toLowerCase());

	function matches(pharmacy: Pharmacy): boolean {
		if (!term) return true;
		return [pharmacy.name, pharmacy.address ?? '']
			.join(' ')
			.toLowerCase()
			.includes(term);
	}

	const rows = $derived(local.filter(matches));
	const nothingMatches = $derived(!empty && term.length > 0 && rows.length === 0);

	// The search field waits for a tap, so the sheet opens with the keyboard
	// down. When the keyboard comes up the sheet takes the view above it, and
	// when it goes the sheet returns to its partial height.
	const keyboard = $derived(openHeight > 0 && openHeight - viewportHeight > 120);
	const panelStyle = $derived(
		keyboard
			? `padding-bottom: ${Math.max(0, window.innerHeight - viewportTop - viewportHeight)}px`
			: ''
	);
	const panelHeight = $derived(
		keyboard ? `${Math.max(240, viewportHeight - 8)}px` : '76vh'
	);

	onMount(() => {
		const onPop = () => {
			// The back press already spent the held entry: close, do not step back again.
			held = false;
			open = false;
		};
		window.addEventListener('popstate', onPop);
		return () => window.removeEventListener('popstate', onPop);
	});

	onMount(() => {
		const vv = window.visualViewport;
		const sync = () => {
			viewportHeight = vv?.height ?? window.innerHeight;
			viewportTop = vv?.offsetTop ?? 0;
		};
		sync();
		vv?.addEventListener('resize', sync);
		vv?.addEventListener('scroll', sync);
		window.addEventListener('resize', sync);
		return () => {
			vv?.removeEventListener('resize', sync);
			vv?.removeEventListener('scroll', sync);
			window.removeEventListener('resize', sync);
		};
	});

	$effect(() => {
		if (!open) return;
		const height = window.visualViewport?.height ?? window.innerHeight;
		const top = window.visualViewport?.offsetTop ?? 0;
		viewportHeight = height;
		viewportTop = top;
		openHeight = height;
	});

	// The sheet holds one entry while it is up, and gives it back on a close by
	// button, so one back press is never swallowed.
	$effect(() => {
		if (open && !held) {
			held = true;
			heldHref = location.href;
			if (!history.state?.mtSheet) history.pushState({ ...history.state, mtSheet: true }, '');
		}
	});

	$effect(() => {
		if (open || !held) return;
		held = false;
		if (history.state?.mtSheet && location.href === heldHref) popHistory();
	});

	$effect(() => {
		if (!open) {
			view = 'list';
			query = '';
		}
	});

	function close() {
		open = false;
	}

	function choose(pharmacy: Pharmacy) {
		onPick?.(pharmacy);
		close();
	}

	function startNew() {
		view = 'new';
	}

	function saved(pharmacy: Pharmacy) {
		view = 'list';
		onPick?.(pharmacy);
		close();
	}
</script>

<AppSheet opened={open} onBackdropClick={close} class="pb-safe" style={panelStyle}>
	<div
		class="mx-auto flex max-h-[76vh] w-full max-w-2xl flex-col"
		style="max-height: {panelHeight}"
		use:sheetDrag={{ onClose: close }}
	>
		<div class="pt-2.5 pb-1 flex justify-center">
			<div class="h-1 w-9 rounded-full bg-black/15 dark:bg-white/20"></div>
		</div>

		<div class="flex items-center justify-between px-5 pt-2 pb-1">
			{#if view === 'new'}
				<button
					class="-ml-2 flex h-11 items-center gap-1 pl-2 pr-1 text-[15px] font-medium text-accent active:bg-black/[0.03] dark:active:bg-white/[0.05]"
					onclick={() => (view = 'list')}
				>
					<Icon name="back" size={17} /> {strings.a11y.back}
				</button>
				<h2 class="text-[17px] font-semibold text-black dark:text-white">
					{strings.pharmacies.newPharmacy}
				</h2>
			{:else}
				<h2 class="text-[17px] font-semibold text-black dark:text-white">
					{strings.pharmacies.pick}
				</h2>
				<button class="h-11 px-1 text-[15px] font-medium text-accent active:bg-black/[0.03] dark:active:bg-white/[0.05]" onclick={close}>
					{strings.nav.close}
				</button>
			{/if}
		</div>

		{#if view === 'new'}
			<div class="min-h-0 flex-1 overflow-y-auto pb-4">
				<PharmacyForm embedded onSaved={saved} />
			</div>
		{:else}
			{#if !empty}
				<div class="px-4 pb-2 pt-1">
					<div
						class="flex items-center gap-2 rounded-xl bg-black/[0.04] px-3 dark:bg-white/[0.07]"
					>
						<Icon name="search" size={16} class="shrink-0 text-icon-muted" />
						<input
							bind:value={query}
							type="search"
							autocomplete="off"
							placeholder={strings.pharmacies.search}
							aria-label={strings.pharmacies.search}
							class="h-11 min-w-0 flex-1 bg-transparent text-[15px] text-black outline-none placeholder:text-black/30 dark:text-white dark:placeholder:text-white/30"
						/>
						{#if query}
							<button
								type="button"
								class="flex h-11 w-11 items-center justify-center text-icon-muted active:bg-black/[0.05] dark:active:bg-white/[0.08]"
								aria-label={strings.a11y.clearField(strings.pharmacies.search)}
								onclick={() => (query = '')}
							>
								<Icon name="close" size={15} />
							</button>
						{/if}
					</div>
				</div>
			{/if}

			<div class="min-h-0 flex-1 overflow-y-auto px-4">
				{#if empty}
					<p class="px-1 py-3 text-[13px] mt-muted">{strings.pharmacies.emptyNoPharmacies}</p>
				{:else if nothingMatches}
					<p class="px-1 py-3 text-[13px] mt-muted">
						{strings.app.searchNoMatch(query.trim())}
					</p>
				{:else}
					<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						{strings.doctors.thisProfile}
					</p>
					<div
						class="divide-y divide-black/[0.05] overflow-hidden rounded-2xl bg-black/[0.035] dark:divide-white/[0.07] dark:bg-white/[0.06]"
					>
						{#each rows as pharmacy (pharmacy.id)}
							<button
								type="button"
								onclick={() => choose(pharmacy)}
								aria-pressed={selected.includes(pharmacy.id)}
								class="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
							>
								<span class="min-w-0 flex-1">
									<span class="block truncate text-[15px] font-medium text-black dark:text-white">
										{pharmacy.name}
									</span>
									{#if pharmacy.phone || pharmacy.address}
										<span class="block truncate text-[12px] mt-muted">
											{[pharmacy.phone, pharmacy.address].filter(Boolean).join(' · ')}
										</span>
									{/if}
								</span>
								{#if selected.includes(pharmacy.id)}
									<span class="shrink-0 text-accent">
										<Icon name="check" size={18} />
									</span>
								{/if}
							</button>
						{/each}
					</div>
				{/if}
			</div>

			<div class="mt-2 border-t border-black/[0.06] px-4 py-2 dark:border-white/[0.08]">
				<button
					type="button"
					class="flex min-h-12 w-full items-center gap-3 px-1 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
					onclick={startNew}
				>
					<span
						class="flex h-8 w-8 items-center justify-center rounded-full bg-accent/10 text-accent dark:bg-accent/[0.14]"
					>
						<Icon name="plus" size={18} />
					</span>
					<span class="flex-1 text-[15px] font-medium text-black dark:text-white">
						{strings.pharmacies.addNew}
					</span>
				</button>
			</div>
		{/if}
	</div>
</AppSheet>
