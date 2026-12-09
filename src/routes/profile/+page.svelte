<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import Saved from '$lib/components/Saved.svelte';
	import { app } from '$lib/jazz.generated.ts';
	import { formatShareCode, newShareCode } from '$lib/profiles.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { getDb, getJazzSession, QuerySubscription } from 'jazz-tools/svelte';

	const db = getDb();
	const session = getJazzSession();

	const members = new QuerySubscription(() =>
		appState.activeProfileId
			? app.profileMembers.where({ profile_id: appState.activeProfileId })
			: undefined
	);

	const active = $derived(appState.activeProfile);
	const isOwner = $derived(
		!!active && active.owner_account_id === $session.user?.accountId
	);

	let codeState = $state<'idle' | 'saving' | 'saved' | 'error'>('idle');
	let copied = $state(false);

	async function regenerate() {
		if (!active || !isOwner || codeState === 'saving') return;
		codeState = 'saving';
		try {
			await db
				.update(app.profiles, active.id, { share_code: newShareCode() })
				.wait({ tier: 'global' });
			codeState = 'saved';
			setTimeout(() => (codeState = 'idle'), 2500);
		} catch {
			codeState = 'error';
		}
	}

	async function copyCode() {
		if (!active) return;
		try {
			await navigator.clipboard.writeText(active.share_code);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			copied = false;
		}
	}

	function memberName(accountId: string) {
		if (accountId === $session.user?.accountId) return 'You';
		return `Member ${accountId.slice(-4)}`;
	}
</script>

<div class="px-4 pt-4 space-y-3">
	{#if active}
		<section
			class="rounded-2xl bg-white dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.07] p-5"
		>
			<div class="flex items-center gap-3">
				<span class="w-10 h-10 rounded-full shrink-0" style="background-color: {active.colour}"></span>
				<div class="min-w-0">
					<h1 class="text-[19px] font-semibold tracking-tight text-black dark:text-white truncate">
						{active.name}
					</h1>
					<p class="text-[12px] mt-muted">
						{active.is_self ? 'Your own chart' : 'A profile you track'}
					</p>
				</div>
			</div>
		</section>

		<section
			class="rounded-2xl bg-white dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.07] p-5"
		>
			<div class="flex items-center justify-between">
				<div class="flex items-center gap-2 text-black/50 dark:text-white/60">
					<Icon name="key" size={18} />
					<h2 class="text-[13px] font-medium">Share code</h2>
				</div>
				<Saved state={codeState} />
			</div>

			<p class="mt-4 text-[24px] font-semibold mt-code text-black dark:text-white select-all">
				{formatShareCode(active.share_code)}
			</p>
			<p class="mt-1 text-[12px] mt-muted">
				Someone you trust can use this code to join the profile.
			</p>

			<div class="mt-4 flex gap-2">
				<button
					class="flex-1 h-10 rounded-xl bg-black/[0.04] dark:bg-white/[0.08] text-[14px] font-medium text-black dark:text-white flex items-center justify-center gap-1.5"
					onclick={copyCode}
				>
					<Icon name="copy" size={16} />
					{copied ? 'Copied' : 'Copy'}
				</button>
				{#if isOwner}
					<button
						class="flex-1 h-10 rounded-xl bg-[#2f7d75] text-white text-[14px] font-medium flex items-center justify-center gap-1.5 disabled:opacity-60"
						onclick={regenerate}
						disabled={codeState === 'saving'}
					>
						<Icon name="refresh" size={16} />
						New code
					</button>
				{/if}
			</div>

			{#if isOwner}
				<p class="mt-3 text-[11px] mt-muted">
					A new code replaces the old one at once. The old code stops working.
				</p>
			{:else}
				<p class="mt-3 text-[11px] mt-muted">Only the owner can make a new code.</p>
			{/if}
		</section>

		<section
			class="rounded-2xl bg-white dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.07] overflow-hidden"
		>
			<div class="flex items-center gap-2 px-5 pt-4 pb-2 text-black/50 dark:text-white/60">
				<Icon name="users" size={18} />
				<h2 class="text-[13px] font-medium">Members</h2>
				<span class="ml-auto text-[12px] mt-muted">
					{members.current?.length ?? 0}
				</span>
			</div>

			{#each members.current ?? [] as member (member.id)}
				<div class="flex items-center gap-3 px-5 py-3 border-t border-black/[0.05] dark:border-white/[0.07]">
					<span
						class="w-8 h-8 rounded-full bg-black/[0.05] dark:bg-white/[0.09] flex items-center justify-center text-[11px] font-semibold text-black/50 dark:text-white/70 uppercase"
					>
						{member.role.slice(0, 1)}
					</span>
					<div class="min-w-0 flex-1">
						<p class="text-[14px] font-medium text-black dark:text-white truncate">
							{memberName(member.member_account_id)}
						</p>
						<p class="text-[11px] mt-muted capitalize">{member.role}</p>
					</div>
					{#if member.role === 'owner'}
						<span class="text-[#2f7d75] dark:text-[#7fbdb4]"><Icon name="shield" size={17} /></span>
					{/if}
				</div>
			{:else}
				<p class="px-5 pb-4 text-[13px] mt-muted">No members yet.</p>
			{/each}
		</section>

		<p class="px-2 text-[11px] mt-muted leading-relaxed">
			Joining a profile with a code comes in a later version. For now a new profile starts with
			you as its owner.
		</p>
	{:else}
		<div class="px-2 py-10 text-center">
			<p class="text-[15px] font-medium text-black dark:text-white">No profile selected</p>
			<p class="mt-1 text-[13px] mt-muted">Pick or make a profile from the top bar.</p>
		</div>
	{/if}
</div>
