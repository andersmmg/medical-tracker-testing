<script lang="ts">
	import { goto } from '$app/navigation';
	import { app } from '$lib/jazz.generated.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { QuerySubscription } from 'jazz-tools/svelte';
	import { Sheet } from 'konsta/svelte';
	import Icon from './Icon.svelte';
	import Skeleton from './Skeleton.svelte';

	let {
		open = $bindable(false),
		onNewProfile
	}: { open?: boolean; onNewProfile?: () => void } = $props();

	type Mode = 'main' | 'meds' | 'concerns';
	let mode = $state<Mode>('main');

	const medications = new QuerySubscription(() =>
		appState.activeProfileId
			? app.medications.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const concerns = new QuerySubscription(() =>
		appState.activeProfileId
			? app.concerns.where({ profile_id: appState.activeProfileId })
			: undefined
	);

	const profileName = $derived(appState.activeProfile?.name ?? '');
	const medList = $derived(
		(medications.current ?? []).slice().sort((a, b) => a.name.localeCompare(b.name))
	);
	const concernList = $derived(
		(concerns.current ?? [])
			.slice()
			.sort((a, b) => a.title.localeCompare(b.title))
	);

	const actions = [
		{ href: '/visits/new', icon: 'visits', label: 'New visit', hint: 'A date with a doctor.' },
		{ href: '/doctors/new', icon: 'doctors', label: 'New doctor', hint: 'A person or clinic.' },
		{ href: '/meds/new', icon: 'meds', label: 'New medication', hint: 'Write the label.' }
	] as const;

	const laterActions = [
		{ href: '/concerns/new', icon: 'concerns', label: 'New concern', hint: 'A symptom to follow.' },
		{ href: '/concerns/categories/new', icon: 'tag', label: 'New category', hint: 'A group for concerns.' }
	] as const;

	function close() {
		open = false;
		mode = 'main';
	}

	function startNewProfile() {
		close();
		onNewProfile?.();
	}
</script>

<Sheet opened={open} onBackdropClick={close} class="pb-safe">
	<div class="mx-auto flex max-h-[76vh] w-full max-w-2xl flex-col">
		<div class="mx-auto h-1 w-9 rounded-full bg-black/15 dark:bg-white/20"></div>

		<div class="flex items-center justify-between px-5 pt-3 pb-1">
			{#if mode === 'main'}
				<p class="text-[13px] mt-muted">Add to {profileName || 'this profile'}</p>
				<button class="-mr-1 h-11 px-2 text-[15px] font-medium text-accent" onclick={close}>
					Close
				</button>
			{:else}
				<button
					class="-ml-2 flex h-11 items-center gap-1 pl-2 pr-1 text-[15px] font-medium text-accent"
					onclick={() => (mode = 'main')}
				>
					<Icon name="back" size={17} /> Add
				</button>
				<button class="-mr-1 h-11 px-2 text-[15px] font-medium text-accent" onclick={close}>
					Close
				</button>
			{/if}
		</div>

		<div class="mt-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-2">
			{#if mode === 'main'}
				<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					Record
				</p>
				<div class="space-y-2">
					{#each actions as action (action.href)}
						<button
							type="button"
							onclick={() => {
								close();
								goto(action.href);
							}}
							class="flex w-full items-center gap-3 rounded-2xl bg-black/[0.035] px-4 py-3.5 text-left dark:bg-white/[0.06]"
						>
							<span
								class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent dark:bg-accent/[0.14]"
							>
								<Icon name={action.icon} size={20} />
							</span>
							<span class="flex-1">
								<span class="block text-[16px] font-medium text-black dark:text-white">
									{action.label}
								</span>
								<span class="block text-[12px] mt-muted">{action.hint}</span>
							</span>
							<span class="text-black/25 dark:text-white/30"><Icon name="chevron-right" size={18} /></span>
						</button>
					{/each}
				</div>

				<p class="px-1 pt-4 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					Follow a medicine
				</p>
				<button
					class="flex w-full items-center gap-3 rounded-2xl bg-black/[0.035] px-4 py-3.5 text-left dark:bg-white/[0.06]"
					onclick={() => (mode = 'meds')}
				>
					<span
						class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent dark:bg-accent/[0.14]"
					>
						<Icon name="refresh" size={20} />
					</span>
					<span class="flex-1">
						<span class="block text-[16px] font-medium text-black dark:text-white">Add change</span>
						<span class="block text-[12px] mt-muted">New dose, refill, side effect.</span>
					</span>
					<span class="text-black/25 dark:text-white/30"><Icon name="chevron-right" size={18} /></span>
				</button>

				<p class="px-1 pt-4 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					Concerns
				</p>
				<div class="space-y-2">
					{#each laterActions as action (action.href)}
						<button
							type="button"
							onclick={() => {
								close();
								goto(action.href);
							}}
							class="flex w-full items-center gap-3 rounded-2xl bg-black/[0.035] px-4 py-3.5 text-left dark:bg-white/[0.06]"
						>
							<span
								class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent dark:bg-accent/[0.14]"
							>
								<Icon name={action.icon} size={20} />
							</span>
							<span class="flex-1">
								<span class="block text-[16px] font-medium text-black dark:text-white">
									{action.label}
								</span>
								<span class="block text-[12px] mt-muted">{action.hint}</span>
							</span>
							<span class="text-black/25 dark:text-white/30"><Icon name="chevron-right" size={18} /></span>
						</button>
					{/each}
					<button
						class="flex w-full items-center gap-3 rounded-2xl bg-black/[0.035] px-4 py-3.5 text-left dark:bg-white/[0.06]"
						onclick={() => (mode = 'concerns')}
					>
						<span
							class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent dark:bg-accent/[0.14]"
						>
							<Icon name="note" size={20} />
						</span>
						<span class="flex-1">
							<span class="block text-[16px] font-medium text-black dark:text-white">Log entry</span>
							<span class="block text-[12px] mt-muted">A severity and a line, for today.</span>
						</span>
						<span class="text-black/25 dark:text-white/30"><Icon name="chevron-right" size={18} /></span>
					</button>
				</div>

				<p class="px-1 pt-4 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					Chart
				</p>
				<button
					class="flex w-full items-center gap-3 rounded-2xl bg-black/[0.035] px-4 py-3.5 text-left dark:bg-white/[0.06]"
					onclick={startNewProfile}
				>
					<span
						class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent dark:bg-accent/[0.14]"
					>
						<Icon name="users" size={20} />
					</span>
					<span class="flex-1">
						<span class="block text-[16px] font-medium text-black dark:text-white">New profile</span>
						<span class="block text-[12px] mt-muted">A chart for someone you care for.</span>
					</span>
					<span class="text-black/25 dark:text-white/30"><Icon name="chevron-right" size={18} /></span>
				</button>
			{:else if mode === 'meds'}
				<p class="px-1 pb-2 text-[13px] mt-muted">Which medicine?</p>
				{#if medications.current === undefined}
					<div class="space-y-2">
						{#each [0, 1] as row (row)}
							<Skeleton height={56} class="rounded-2xl" />
						{/each}
					</div>
				{:else if medList.length === 0}
					<div class="rounded-2xl bg-black/[0.035] px-4 py-4 dark:bg-white/[0.06]">
						<p class="text-[14px] font-medium text-black dark:text-white">No medications yet</p>
						<button
							type="button"
							onclick={() => {
								close();
								goto('/meds/new');
							}}
							class="mt-2 inline-flex h-11 items-center gap-1.5 text-[14px] font-medium text-accent"
						>
							<Icon name="plus" size={16} /> Add the first one
						</button>
					</div>
				{:else}
					<div
						class="divide-y divide-black/[0.05] overflow-hidden rounded-2xl bg-black/[0.035] dark:divide-white/[0.07] dark:bg-white/[0.06]"
					>
						{#each medList as med (med.id)}
							<button type="button"
								onclick={() => {
									close();
									goto(`/meds/${med.id}/changes/new`);
								}}
								class="flex min-h-14 items-center gap-2 px-4 py-3 active:bg-black/[0.03] dark:active:bg-white/[0.05]"
							>
								<span class="min-w-0 flex-1 truncate text-[15px] text-black dark:text-white">
									{med.name}{med.strength ? ` ${med.strength}` : ''}
								</span>
								<span class="text-black/25 dark:text-white/30"><Icon name="chevron-right" size={17} /></span>
							</button>
						{/each}
					</div>
				{/if}
			{:else}
				<p class="px-1 pb-2 text-[13px] mt-muted">Which concern?</p>
				{#if concerns.current === undefined}
					<div class="space-y-2">
						{#each [0, 1] as row (row)}
							<Skeleton height={56} class="rounded-2xl" />
						{/each}
					</div>
				{:else if concernList.length === 0}
					<div class="rounded-2xl bg-black/[0.035] px-4 py-4 dark:bg-white/[0.06]">
						<p class="text-[14px] font-medium text-black dark:text-white">No concerns yet</p>
						<button type="button"
							onclick={() => {
								close();
								goto('/concerns/new');
							}}
							class="mt-2 inline-flex h-11 items-center gap-1.5 text-[14px] font-medium text-accent"
						>
							<Icon name="plus" size={16} /> Add the first one
						</button>
					</div>
				{:else}
					<div
						class="divide-y divide-black/[0.05] overflow-hidden rounded-2xl bg-black/[0.035] dark:divide-white/[0.07] dark:bg-white/[0.06]"
					>
						{#each concernList as concern (concern.id)}
							<button type="button"
								onclick={() => {
									close();
									goto(`/concerns/${concern.id}/entries/new`);
								}}
								class="flex min-h-14 items-center gap-2 px-4 py-3 active:bg-black/[0.03] dark:active:bg-white/[0.05]"
							>
								<span class="min-w-0 flex-1 truncate text-[15px] text-black dark:text-white">
									{concern.title}
								</span>
								<span class="text-black/25 dark:text-white/30"><Icon name="chevron-right" size={17} /></span>
							</button>
						{/each}
					</div>
				{/if}
			{/if}
		</div>
	</div>
</Sheet>
