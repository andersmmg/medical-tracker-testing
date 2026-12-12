<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import Icon from './Icon.svelte';
	import MedLook from './MedLook.svelte';
	import Skeleton from './Skeleton.svelte';
	import { sheetDrag } from '$lib/sheet-drag.ts';
	import { sheetStack } from '$lib/sheets.ts';
	import AppSheet from './AppSheet.svelte';
	import { hasLook } from '$lib/med-look.ts';
	import { strings } from '$lib/strings.ts';

	let {
		open = $bindable(false),
		onNewProfile
	}: { open?: boolean; onNewProfile?: () => void } = $props();

	type Mode = 'main' | 'meds' | 'concerns';
	let mode = $state<Mode>('main');
	let sheetNode = $state<HTMLElement>();

	const medications = $derived(profileData.medications);
	const concerns = $derived(profileData.concerns);

	const profileName = $derived(appState.activeProfile?.name ?? '');
	const medList = $derived(medications.slice().sort((a, b) => a.name.localeCompare(b.name)));
	const concernList = $derived(
		concerns.slice().sort((a, b) => a.title.localeCompare(b.title))
	);

	/** The heart keeps the concern's own category colour, as its rows do elsewhere. */
	function concernColour(concern: (typeof concerns)[number]): string | null {
		return profileData.concernCategories.find((row) => row.id === concern.category_id)?.colour ?? null;
	}

	type Action = {
		icon: string;
		label: string;
		hint?: string;
		href?: string;
		mode?: Mode;
		profile?: boolean;
	};

	const groups: { label: string; items: Action[] }[] = [
		{
			label: strings.app.sheetCommon,
			items: [
				{
					icon: 'note',
					label: strings.app.logEntry,
					hint: strings.app.logEntryHint,
					mode: 'concerns'
				},
				{
					icon: 'visits',
					label: strings.app.newVisit,
					hint: strings.app.newVisitHint,
					href: '/visits/new'
				},
				{
					icon: 'meds',
					label: strings.app.newMedication,
					hint: strings.app.newMedicationHint,
					href: '/meds/new'
				},
				{
					icon: 'doctors',
					label: strings.app.newDoctor,
					hint: strings.app.newDoctorHint,
					href: '/doctors/new'
				},
				{
					icon: 'concerns',
					label: strings.app.newConcern,
					hint: strings.app.newConcernHint,
					href: '/concerns/new'
				}
			]
		},
		{
			label: strings.app.sheetRare,
			items: [
				{
					icon: 'refresh',
					label: strings.app.addChange,
					hint: strings.app.addChangeHint,
					mode: 'meds'
				},
				{
					icon: 'tag',
					label: strings.app.newCategory,
					hint: strings.app.newCategoryHint,
					href: '/concerns/categories/new'
				},
				{ icon: 'users', label: strings.app.newProfile, profile: true }
			]
		}
	];

	function close() {
		open = false;
	}

	/** The action lands once the panel is down, so the page never moves with it. */
	async function leave(href: string) {
		sheetStack.giveWay();
		close();
		await sheetStack.idle();
		goto(href);
	}

	function startNewProfile() {
		sheetStack.giveWay();
		close();
		onNewProfile?.();
	}

	async function pick(item: Action) {
		if (item.profile) {
			startNewProfile();
			return;
		}
		if (item.mode) {
			mode = item.mode;
			return;
		}
		if (!item.href) return;
		await leave(item.href);
	}
</script>

<AppSheet
	opened={open}
	onBackdropClick={close}
	onClosed={() => (mode = 'main')}
	class="pb-safe"
>
	<div
		class="mx-auto flex max-h-[76vh] w-full max-w-2xl flex-col"
		bind:this={sheetNode}
		use:sheetDrag={{ onClose: close }}
	>
		<div class="mx-auto h-1 w-9 rounded-full bg-black/15 dark:bg-white/20"></div>

		<div class="flex items-center justify-between px-5 pt-3 pb-1">
			{#if mode === 'main'}
				<p class="text-[13px] mt-muted">{strings.app.addToProfile(profileName)}</p>
				<button class="-mr-1 h-11 px-2 text-[15px] font-medium text-accent active:bg-black/[0.03] dark:active:bg-white/[0.05]" onclick={close}>
					{strings.nav.close}
				</button>
			{:else}
				<button
					class="-ml-2 flex h-11 items-center gap-1 pl-2 pr-1 text-[15px] font-medium text-accent active:bg-black/[0.03] dark:active:bg-white/[0.05]"
					onclick={() => (mode = 'main')}
				>
					<Icon name="back" size={17} /> {strings.nav.add}
				</button>
				<button class="-mr-1 h-11 px-2 text-[15px] font-medium text-accent active:bg-black/[0.03] dark:active:bg-white/[0.05]" onclick={close}>
					{strings.nav.close}
				</button>
			{/if}
		</div>

		<div class="mt-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-2">
			{#if mode === 'main'}
				{#each groups as group, index (group.label)}
					<p
						class="px-1 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted {index === 0
							? 'pb-2'
							: 'pt-4 pb-2'}"
					>
						{group.label}
					</p>
					<div
						class="divide-y divide-black/[0.05] overflow-hidden rounded-2xl bg-black/[0.035] dark:divide-white/[0.07] dark:bg-white/[0.06]"
					>
						{#each group.items as item (item.label)}
							<button
								type="button"
								onclick={() => pick(item)}
								class="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
							>
								<span
									class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent dark:bg-accent/[0.14]"
								>
									<Icon name={item.icon} size={20} />
								</span>
								<span class="min-w-0 flex-1">
									<span class="block text-[16px] font-medium text-black dark:text-white">
										{item.label}
									</span>
									{#if item.hint}
										<span class="block text-[12px] mt-muted">{item.hint}</span>
									{/if}
								</span>
								<span class="text-icon-disabled"><Icon name="chevron-right" size={18} /></span>
							</button>
						{/each}
					</div>
				{/each}
			{:else if mode === 'meds'}
				<p class="px-1 pb-2 text-[13px] mt-muted">{strings.app.whichMedicine}</p>
				{#if !profileData.loaded}
					<div class="space-y-2">
						{#each [0, 1] as row (row)}
							<Skeleton height={56} class="rounded-2xl" />
						{/each}
					</div>
				{:else if medList.length === 0}
					<div class="rounded-2xl bg-black/[0.035] px-4 py-4 dark:bg-white/[0.06]">
						<p class="text-[14px] font-medium text-black dark:text-white">
							{strings.app.noMedicationsYet}
						</p>
						<button
							type="button"
							onclick={() => {
								void leave('/meds/new');
							}}
							class="mt-2 inline-flex h-11 items-center gap-1.5 text-[14px] font-medium text-accent active:bg-black/[0.03] dark:active:bg-white/[0.05]"
						>
							<Icon name="plus" size={16} /> {strings.app.addFirstOne}
						</button>
					</div>
				{:else}
					<div
						class="divide-y divide-black/[0.05] overflow-hidden rounded-2xl bg-black/[0.035] dark:divide-white/[0.07] dark:bg-white/[0.06]"
					>
						{#each medList as med (med.id)}
							<button type="button"
								onclick={() => {
									void leave(`/meds/${med.id}/changes/new`);
								}}
								class="flex w-full min-h-14 items-center gap-2 px-4 py-3 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
							>
								<span class="flex min-w-0 flex-1 items-center gap-1.5 text-[15px] text-black dark:text-white">
									{#if hasLook(med)}<MedLook shape={med.look_shape} colour={med.look_color} size={14} />{/if}
									<span class="truncate">{med.name}{med.strength ? ` ${med.strength}` : ''}</span>
								</span>
								<span class="text-icon-disabled"><Icon name="chevron-right" size={17} /></span>
							</button>
						{/each}
					</div>
				{/if}
			{:else}
				<p class="px-1 pb-2 text-[13px] mt-muted">{strings.app.whichConcern}</p>
				{#if !profileData.loaded}
					<div class="space-y-2">
						{#each [0, 1] as row (row)}
							<Skeleton height={56} class="rounded-2xl" />
						{/each}
					</div>
				{:else if concernList.length === 0}
					<div class="rounded-2xl bg-black/[0.035] px-4 py-4 dark:bg-white/[0.06]">
						<p class="text-[14px] font-medium text-black dark:text-white">
							{strings.app.noConcernsYet}
						</p>
						<button type="button"
							onclick={() => {
								void leave('/concerns/new');
							}}
							class="mt-2 inline-flex h-11 items-center gap-1.5 text-[14px] font-medium text-accent active:bg-black/[0.03] dark:active:bg-white/[0.05]"
						>
							<Icon name="plus" size={16} /> {strings.app.addFirstOne}
						</button>
					</div>
				{:else}
					<div
						class="divide-y divide-black/[0.05] overflow-hidden rounded-2xl bg-black/[0.035] dark:divide-white/[0.07] dark:bg-white/[0.06]"
					>
						{#each concernList as concern (concern.id)}
							<button type="button"
								onclick={() => {
									void leave(`/concerns/${concern.id}/entries/new`);
								}}
								class="flex w-full min-h-14 items-center gap-2 px-4 py-3 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
							>
								<span
									class="flex min-w-0 flex-1 items-center gap-1.5 text-[15px] text-black dark:text-white"
								>
									<span
										class="shrink-0 {concernColour(concern) ? '' : 'text-icon-muted'}"
										style={concernColour(concern) ? `color: ${concernColour(concern)}` : undefined}
									>
										<Icon name="concerns" filled size={16} />
									</span>
									<span class="truncate">{concern.title}</span>
								</span>
								<span class="text-icon-disabled"><Icon name="chevron-right" size={17} /></span>
							</button>
						{/each}
					</div>
				{/if}
			{/if}
		</div>
	</div>
</AppSheet>
