<script lang="ts">
	import { authClient } from '$lib/auth-client.ts';
	import Icon from '$lib/components/Icon.svelte';
	import { initial } from '$lib/components/ui.ts';
	import Saved from '$lib/components/Saved.svelte';
	import { app } from '$lib/jazz.generated.ts';
	import {
		buildProfileFile,
		downloadProfileFile,
		importedColour,
		importedName,
		importProfileFile,
		readProfileFile,
		type ProfileFile,
		type ProfileFileInfo
	} from '$lib/profile-file.ts';
	import { deleteProfileRecords, formatShareCode, newShareCode, ownedCharts } from '$lib/profiles.ts';
	import { strings } from '$lib/strings.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { sharedVisits } from '$lib/stores/shared-visits.svelte.ts';
	import { toast } from '$lib/stores/toast.svelte.ts';
	import { readIdentity, saveIdentity } from '$lib/stores/identity.ts';
	import { getDb, getJazzSession } from 'jazz-tools/svelte';
	import { Sheet } from 'konsta/svelte';
	import { sheetDrag } from '$lib/sheet-drag.ts';
	import { onDestroy, onMount } from 'svelte';
	import { goto } from '$app/navigation';

	const db = getDb();
	const session = getJazzSession();

	const members = $derived(profileData.profileMembers);

	const active = $derived(appState.activeProfile);
	const isOwner = $derived(appState.isOwner);
	const isPrimary = $derived(!!active && active.id === appState.selfProfile?.id);
	const picked = $derived(!!active && sharedVisits.ids.includes(active.id));
	const accountId = $derived($session.user?.accountId ?? null);

	// The last chart an account owns always stays, so it always has one.
	const mine = $derived(ownedCharts(appState.profiles, accountId ?? ''));
	const canDelete = $derived(
		isOwner && !!active && active.owner_account_id === accountId && mine.length > 1
	);

	// The device's copy shows at once; the session call below only refreshes it.
	const saved = readIdentity();
	let me = $state<{ name: string; email: string }>({
		name: saved?.name ?? '',
		email: saved?.email ?? ''
	});
	let codeState = $state<'idle' | 'saving' | 'saved' | 'error'>('idle');
	let copied = $state(false);
	let roleBusy = $state<string | null>(null);
	let removing = $state<{ id: string; name: string } | null>(null);
	let removeBusy = $state(false);
	let actionError = $state('');
	let deleteOpen = $state(false);
	let countdown = $state(5);
	let deleting = $state(false);
	let countdownTimer: ReturnType<typeof setInterval> | undefined;
	let deleteHeld = $state(false);
	let deleteHref = '';
	/** The profile the open dialog belongs to, so it never acts on another. */
	let deleteFor: string | null = null;
	// The remove sheet holds one history entry, so back closes it.
	let heldBySheet = $state(false);
	let heldHref = '';
	let exporting = $state(false);
	let importFile = $state<ProfileFile | null>(null);
	let importInfo = $state<ProfileFileInfo | null>(null);
	let importError = $state('');
	let importing = $state(false);
	let importHeld = $state(false);
	let importHref = '';
	let fileInput: HTMLInputElement | undefined = $state();

	$effect(() => {
		if (removing && !heldBySheet) {
			heldBySheet = true;
			heldHref = location.href;
			history.pushState({ ...history.state, mtSheet: true }, '');
		}
	});

	$effect(() => {
		if (removing || !heldBySheet) return;
		heldBySheet = false;
		if (history.state?.mtSheet && location.href === heldHref) history.back();
	});

	onMount(() => {
		const onPop = () => {
			if (removing) {
				heldBySheet = false;
				removing = null;
			}
			if (deleteOpen) {
				deleteHeld = false;
				closeDelete();
			}
			if (importInfo) {
				importHeld = false;
				closeImport();
			}
		};
		window.addEventListener('popstate', onPop);
		return () => window.removeEventListener('popstate', onPop);
	});

	// The import sheet holds one history entry too, so back closes it.
	$effect(() => {
		if (importInfo && !importHeld) {
			importHeld = true;
			importHref = location.href;
			history.pushState({ ...history.state, mtSheet: true }, '');
		}
	});

	$effect(() => {
		if (importInfo || !importHeld) return;
		importHeld = false;
		if (history.state?.mtSheet && location.href === importHref) history.back();
	});

	// The delete sheet holds one history entry too, so back closes it.
	$effect(() => {
		if (deleteOpen && !deleteHeld) {
			deleteHeld = true;
			deleteHref = location.href;
			history.pushState({ ...history.state, mtSheet: true }, '');
		}
	});

	$effect(() => {
		if (deleteOpen || !deleteHeld) return;
		deleteHeld = false;
		if (history.state?.mtSheet && location.href === deleteHref) history.back();
	});

	onDestroy(() => {
		if (countdownTimer) clearInterval(countdownTimer);
	});

	function openDelete() {
		deleteFor = active?.id ?? null;
		deleteOpen = true;
		countdown = 5;
		if (countdownTimer) clearInterval(countdownTimer);
		countdownTimer = setInterval(() => {
			countdown -= 1;
			if (countdown <= 0 && countdownTimer) {
				clearInterval(countdownTimer);
				countdownTimer = undefined;
			}
		}, 1000);
	}

	function closeDelete() {
		if (countdownTimer) clearInterval(countdownTimer);
		countdownTimer = undefined;
		deleteOpen = false;
		deleteFor = null;
		countdown = 5;
	}

	// The profile can vanish under the open dialog; it must never delete another.
	$effect(() => {
		if (!deleteOpen || !deleteFor) return;
		const stillThere = appState.profiles.some((profile) => profile.id === deleteFor);
		if (!stillThere || appState.activeProfileId !== deleteFor) closeDelete();
	});

	function closeImport() {
		if (importing) return;
		importInfo = null;
		importFile = null;
		importError = '';
	}

	async function exportProfile() {
		if (!active || exporting) return;
		exporting = true;
		try {
			downloadProfileFile(await buildProfileFile(db, active));
		} catch {
			toast.show(strings.profile.exportFailed);
		} finally {
			exporting = false;
		}
	}

	async function pickFile(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		// Clearing the value lets the same file be picked again after a fix.
		input.value = '';
		if (!file) return;
		importError = '';
		try {
			const result = readProfileFile(await file.text());
			if (!result.ok) {
				importError =
					result.reason === 'newer' ? strings.profile.importNewer : strings.profile.importBadFile;
				return;
			}
			importFile = result.file;
			importInfo = result.info;
		} catch {
			importError = strings.profile.importBadFile;
		}
	}

	async function confirmImport() {
		if (!importFile || !accountId || importing) return;
		importing = true;
		importError = '';
		try {
			const name = importedName(
				importFile.profile.name,
				appState.profiles.map((profile) => profile.name)
			);
			const created = await importProfileFile(db, importFile, {
				name,
				colour: importedColour(importFile.profile.colour),
				accountId
			});
			importFile = null;
			importInfo = null;
			// This screen is going away, so leave its history entry alone.
			importHeld = false;
			toast.show(strings.profile.importDone(name));
			// The profile query adds the new row a moment after the write.
			for (let attempt = 0; attempt < 20; attempt += 1) {
				if (appState.profiles.some((profile) => profile.id === created.id)) break;
				await new Promise((resolve) => setTimeout(resolve, 100));
			}
			if (appState.profiles.some((profile) => profile.id === created.id)) {
				appState.setActive(created.id);
			}
			await goto('/');
		} catch {
			importError = strings.profile.importFailed;
		} finally {
			importing = false;
		}
	}

	async function confirmDelete() {
		const doomed = deleteFor;
		if (!doomed || countdown > 0 || deleting) return;
		deleting = true;
		try {
			await deleteProfileRecords(db, doomed);
			// The oldest chart left takes over as this account's primary chart.
			const rest = mine.filter((row) => row.id !== doomed);
			const next = rest[0];
			if (next) {
				if (!next.is_self) {
					await db
						.update(app.profiles, next.id, { is_self: true })
						.wait({ tier: 'global' });
				}
				for (const row of rest.slice(1)) {
					if (!row.is_self) continue;
					await db
						.update(app.profiles, row.id, { is_self: false })
						.wait({ tier: 'global' });
				}
				appState.setActive(next.id);
			}
			// Leave the sheet's history entry alone: this screen is going away.
			deleteHeld = false;
			closeDelete();
			await goto('/');
		} catch {
			toast.show(strings.errors.save);
		} finally {
			deleting = false;
		}
	}

	onMount(async () => {
		try {
			const { data } = await authClient.getSession();
			if (!data?.user) return;
			me = { name: data.user.name ?? '', email: data.user.email ?? '' };
			if (accountId) {
				saveIdentity({ accountId, name: me.name, email: me.email });
			}
		} catch {
			// Offline: the saved name and email above are enough.
		}
	});

	// The owner's row first, then everyone else by the name they joined with.
	const rows = $derived(
		[...members].sort((a, b) => {
			if (a.role !== b.role) return a.role === 'owner' ? -1 : b.role === 'owner' ? 1 : 0;
			return (a.member_name ?? '').localeCompare(b.member_name ?? '');
		})
	);

	function displayName(member: { member_account_id: string; member_name?: string | null }): string {
		if (member.member_account_id === accountId) return me.name || strings.profile.you;
		return member.member_name?.trim() || strings.profile.memberFallback;
	}

	function displayEmail(member: {
		member_account_id: string;
		member_email?: string | null;
	}): string {
		if (member.member_account_id === accountId) return me.email;
		return member.member_email?.trim() || '';
	}

	async function regenerate() {
		if (!active || !isOwner || codeState === 'saving') return;
		codeState = 'saving';
		actionError = '';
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

	async function setRole(memberId: string, role: 'editor' | 'viewer') {
		if (!isOwner || roleBusy) return;
		roleBusy = memberId;
		actionError = '';
		try {
			await db.update(app.profileMembers, memberId, { role }).wait({ tier: 'global' });
		} catch {
			actionError = strings.errors.roleChange;
		} finally {
			roleBusy = null;
		}
	}

	async function confirmRemove() {
		if (!removing || removeBusy) return;
		removeBusy = true;
		actionError = '';
		try {
			await db.delete(app.profileMembers, removing.id).wait({ tier: 'global' });
			removing = null;
		} catch {
			actionError = strings.errors.removeMember;
		} finally {
			removeBusy = false;
		}
	}
</script>

<div class="px-4 space-y-3">
	{#if active}
		<section
			class="rounded-2xl bg-white dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.07] p-5"
		>
							<div class="flex items-center gap-3">
				<span
					class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[16px] font-semibold text-white"
					style="background-color: {active.colour}"
				>
					{initial(active.name)}
				</span>
				<div class="min-w-0 flex-1">
					<h1 class="text-[19px] font-semibold tracking-tight text-black dark:text-white truncate">
						{active.name}
					</h1>
					<p class="text-[12px] mt-muted">
						{active.is_self ? strings.profile.yourProfile : strings.profile.trackedProfile}
					</p>
				</div>
				{#if isOwner}
					<button
						type="button"
						class="-mr-2 flex h-11 shrink-0 items-center gap-1 rounded-full px-2 text-[14px] font-medium text-accent"
						onclick={() => ui.editProfile(active.id)}
					>
						<Icon name="edit" size={16} /> {strings.profile.edit}
					</button>
				{/if}
			</div>
		</section>

		{#if !isPrimary}
			<section
				class="rounded-2xl bg-white dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.07] p-5"
			>
				<div class="flex items-start justify-between gap-3">
					<div class="min-w-0">
						<h2 class="text-[13px] font-medium text-black/50 dark:text-white/60">{strings.profile.visitsSection}</h2>
						<p class="mt-2 text-[14px] text-black dark:text-white">{strings.profile.shareVisits}</p>
						<p class="mt-1 text-[12px] mt-muted">{strings.profile.shareVisitsHint}</p>
					</div>
					<button
						type="button"
						role="switch"
						aria-checked={picked}
						aria-label={strings.profile.shareVisits}
						class="relative mt-1 h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200 motion-reduce:transition-none {picked
							? 'bg-accent-fill'
							: 'bg-black/15 dark:bg-white/20'}"
						onclick={() => active && void sharedVisits.setPicked(active.id, !picked)}
					>
						<span
							class="absolute top-[2px] left-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.25)] transition-transform duration-200 motion-reduce:transition-none {picked
								? 'translate-x-[20px]'
								: 'translate-x-0'}"
						></span>
					</button>
				</div>
			</section>
		{/if}

		{#if isOwner}
			<section
				class="rounded-2xl bg-white dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.07] p-5"
			>
				<div class="flex items-center justify-between">
					<div class="flex items-center gap-2 text-black/50 dark:text-white/60">
						<Icon name="key" size={18} class="text-icon-muted" />
						<h2 class="text-[13px] font-medium">{strings.profile.shareCode}</h2>
					</div>
					<Saved state={codeState} />
				</div>

				<p class="mt-4 text-[24px] font-semibold mt-code text-black dark:text-white select-all mt-select">
					{formatShareCode(active.share_code)}
				</p>
				<p class="mt-1 text-[12px] mt-muted">
					{strings.profile.shareCodeHint}
				</p>

				<div class="mt-4 flex gap-2">
					<button
						class="flex-1 h-10 rounded-xl bg-black/[0.04] dark:bg-white/[0.08] text-[14px] font-medium text-black dark:text-white flex items-center justify-center gap-1.5"
						onclick={copyCode}
					>
						<Icon name="copy" size={16} />
						{copied ? strings.profile.copied : strings.profile.copy}
					</button>
					<button
						class="flex-1 h-10 rounded-xl bg-accent-fill text-white text-[14px] font-medium flex items-center justify-center gap-1.5 disabled:opacity-60"
						onclick={regenerate}
						disabled={codeState === 'saving'}
					>
						<Icon name="refresh" size={16} />
						{strings.profile.newCode}
					</button>
				</div>

				<p class="mt-3 text-[11px] mt-muted">
					{strings.profile.newCodeHint}
				</p>
			</section>

			<section
				class="rounded-2xl bg-white dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.07] overflow-hidden"
			>
				<div class="flex items-center gap-2 px-5 pt-4 pb-2 text-black/50 dark:text-white/60">
					<Icon name="users" size={18} class="text-icon-muted" />
					<h2 class="text-[13px] font-medium">{strings.profile.members}</h2>
					<span class="ml-auto text-[12px] mt-muted">{rows.length}</span>
				</div>

				{#each rows as member (member.id)}
					{@const name = displayName(member)}
					{@const email = displayEmail(member)}
					<div class="border-t border-black/[0.05] dark:border-white/[0.07] px-5 py-3">
						<div class="flex items-center gap-3">
							<span
								class="w-8 h-8 rounded-full bg-black/[0.05] dark:bg-white/[0.09] flex items-center justify-center text-[12px] font-semibold text-black/50 dark:text-white/70 uppercase shrink-0"
							>
								{name.slice(0, 1)}
							</span>
							<div class="min-w-0 flex-1">
								<p class="text-[14px] font-medium text-black dark:text-white truncate">{name}</p>
								{#if email}
									<p class="text-[12px] mt-muted truncate">{email}</p>
								{/if}
							</div>
							{#if member.role === 'owner'}
								<span class="text-[12px] font-medium text-black/50 dark:text-white/55">{strings.profile.owner}</span>
							{/if}
						</div>

						{#if member.role !== 'owner'}
							<div class="mt-3 flex items-center gap-2">
								<div
									class="flex flex-1 overflow-hidden rounded-full bg-black/[0.04] dark:bg-white/[0.08] p-0.5"
								>
									{#each ['editor', 'viewer'] as const as role (role)}
										<button
											class="flex-1 h-8 rounded-full text-[13px] font-medium capitalize transition-colors {member.role ===
											role
												? 'bg-white text-black shadow-sm dark:bg-white/[0.16] dark:text-white'
												: 'text-black/55 dark:text-white/60'} disabled:opacity-50"
											onclick={() => setRole(member.id, role as 'editor' | 'viewer')}
											disabled={roleBusy === member.id}
											aria-pressed={member.role === role}
										>
											{role === 'editor' ? strings.profile.roleEditor : strings.profile.roleViewer}
										</button>
									{/each}
								</div>
								<button
									class="h-8 px-2 text-[13px] font-medium text-[#c2564b] disabled:opacity-50"
									onclick={() => (removing = { id: member.id, name })}
								>
									{strings.profile.memberRemove}
								</button>
							</div>
						{/if}
					</div>
				{:else}
					<p class="px-5 pb-4 text-[13px] mt-muted">{strings.profile.membersEmpty}</p>
				{/each}

				{#if actionError}
					<p class="px-5 pb-3 text-[12px] text-[#c2564b]" role="alert">{actionError}</p>
				{/if}
			</section>
		{:else}
			<section
				class="rounded-2xl bg-white dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.07] p-5"
			>
				<div class="flex items-center gap-2 text-black/50 dark:text-white/60">
					<Icon name="users" size={18} class="text-icon-muted" />
					<h2 class="text-[13px] font-medium">{strings.profile.sharing}</h2>
				</div>
				<p class="mt-2 text-[13px] mt-muted">{strings.profile.sharingHint}</p>
			</section>
		{/if}
		<section
			class="rounded-2xl bg-white dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.07] overflow-hidden"
		>
			<button
				type="button"
				class="flex w-full items-center justify-between px-5 py-3.5 text-left active:bg-black/[0.03] disabled:opacity-60 dark:active:bg-white/[0.05]"
				onclick={() => void exportProfile()}
				disabled={exporting}
			>
				<span>
					<span class="block text-[14px] font-medium text-black dark:text-white">{strings.profile.exportProfile}</span>
					<span class="block text-[12px] mt-muted">{strings.profile.exportHint}</span>
				</span>
				<span class="text-icon-disabled"><Icon name="chevron-right" size={17} /></span>
			</button>
			<button
				type="button"
				class="flex w-full items-center justify-between border-t border-black/[0.05] px-5 py-3.5 text-left active:bg-black/[0.03] disabled:opacity-60 dark:border-white/[0.07] dark:active:bg-white/[0.05]"
				onclick={() => fileInput?.click()}
				disabled={importing}
			>
				<span>
					<span class="block text-[14px] font-medium text-black dark:text-white">{strings.profile.importProfile}</span>
					<span class="block text-[12px] mt-muted">{strings.profile.importHint}</span>
				</span>
				<span class="text-icon-disabled"><Icon name="chevron-right" size={17} /></span>
			</button>
			<input
				bind:this={fileInput}
				type="file"
				accept="application/json,.json"
				class="hidden"
				onchange={pickFile}
			/>
			{#if importError}
				<p class="border-t border-black/[0.05] px-5 py-3 text-[12px] text-[#c2564b] dark:border-white/[0.07]" role="alert">
					{importError}
				</p>
			{/if}
		</section>

		{#if canDelete}
			<section
				class="rounded-2xl bg-white dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.07] overflow-hidden"
			>
				<button
					type="button"
					class="flex w-full items-center justify-between px-5 py-3.5 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
					onclick={openDelete}
				>
					<span class="text-[14px] font-medium text-[#c2564b]">{strings.profile.deleteProfile}</span>
					<span class="text-[#c2564b]/70"><Icon name="chevron-right" size={17} /></span>
				</button>
			</section>
		{/if}
	{:else}
		<div class="px-2 py-10 text-center">
			<p class="text-[15px] font-medium text-black dark:text-white">{strings.profile.noProfile}</p>
			<p class="mt-1 text-[13px] mt-muted">{strings.profile.noProfileHint}</p>
		</div>
	{/if}
</div>

<Sheet
	opened={deleteOpen}
	onBackdropClick={() => {
		if (!deleting) closeDelete();
	}}
	class="pb-safe"
>
	{#if active}
		<div
			class="contents"
			use:sheetDrag={{ onClose: () => {
				if (!deleting) closeDelete();
			} }}
		>
			<div class="pt-2.5 pb-1 flex justify-center">
				<div class="h-1 w-9 rounded-full bg-black/15 dark:bg-white/20"></div>
			</div>

			<div class="px-5 pt-2 pb-1">
				<h2 class="text-[17px] font-semibold text-black dark:text-white">
					{strings.profile.deleteTitle(active.name)}
				</h2>
				<p class="mt-2 text-[13px] mt-muted">{strings.profile.deleteBody}</p>
			</div>

			<div class="px-4 pb-6 pt-4">
				<button
					class="w-full h-12 rounded-xl bg-[#c2564b] text-white text-[15px] font-semibold disabled:opacity-60"
					onclick={confirmDelete}
					disabled={countdown > 0 || deleting}
				>
					{deleting
						? strings.profile.deleting
						: countdown > 0
							? strings.profile.deleteWaiting(countdown)
							: strings.profile.deleteConfirm}
				</button>
				<button
					class="mt-2 w-full h-12 rounded-xl text-[15px] font-medium text-black dark:text-white"
					onclick={closeDelete}
					disabled={deleting}
				>
					{strings.profile.keepProfile}
				</button>
			</div>
		</div>
	{/if}
</Sheet>

<Sheet opened={importInfo !== null} onBackdropClick={closeImport} class="pb-safe">
		{#if importInfo}
			<div
				class="contents"
				use:sheetDrag={{ onClose: closeImport }}
			>
				<div class="pt-2.5 pb-1 flex justify-center">
					<div class="h-1 w-9 rounded-full bg-black/15 dark:bg-white/20"></div>
				</div>

				<div class="px-5 pt-2 pb-1">
					<h2 class="text-[17px] font-semibold text-black dark:text-white">
						{strings.profile.importSummaryTitle}
					</h2>
					<p class="mt-2 text-[15px] font-medium text-black dark:text-white truncate">
						{importInfo.name}
					</p>
					<p class="mt-1 text-[13px] mt-muted">
						{strings.profile.importCounts(
							importInfo.doctors,
							importInfo.visits,
							importInfo.medications,
							importInfo.concerns
						)}
					</p>
					<p class="mt-3 text-[13px] mt-muted">{strings.profile.importSummaryBody}</p>
					{#if importError}
						<p class="mt-2 text-[12px] text-[#c2564b]" role="alert">{importError}</p>
					{/if}
				</div>

				<div class="px-4 pb-6 pt-4">
					<button
						class="w-full h-12 rounded-xl bg-accent-fill text-white text-[15px] font-semibold disabled:opacity-60"
						onclick={() => void confirmImport()}
						disabled={importing}
					>
						{importing ? strings.profile.importing : strings.profile.importConfirm}
					</button>
					<button
						class="mt-2 w-full h-12 rounded-xl text-[15px] font-medium text-black dark:text-white disabled:opacity-60"
						onclick={closeImport}
						disabled={importing}
					>
						{strings.nav.cancel}
					</button>
				</div>
			</div>
		{/if}
	</Sheet>

{#if isOwner}
	<Sheet
		opened={removing !== null}
		onBackdropClick={() => {
			if (!removeBusy) removing = null;
		}}
		class="pb-safe"
	>
		{#if removing}
			<div
				class="contents"
				use:sheetDrag={{ onClose: () => {
					if (!removeBusy) removing = null;
				} }}
			>
			<div class="pt-2.5 pb-1 flex justify-center">
				<div class="h-1 w-9 rounded-full bg-black/15 dark:bg-white/20"></div>
			</div>

			<div class="px-5 pt-2 pb-1">
				<h2 class="text-[17px] font-semibold text-black dark:text-white">
					{strings.profile.memberRemoveTitle(removing.name)}
				</h2>
				<p class="mt-2 text-[13px] mt-muted">
					{strings.profile.memberRemoveBody(removing.name)}
				</p>
			</div>

			<div class="px-4 pb-6 pt-4">
				<button
					class="w-full h-12 rounded-xl bg-[#c2564b] text-white text-[15px] font-semibold disabled:opacity-60"
					onclick={confirmRemove}
					disabled={removeBusy}
				>
					{removeBusy ? strings.profile.memberRemoveBusy : strings.profile.memberRemoveConfirm}
				</button>
				<button
					class="mt-2 w-full h-12 rounded-xl text-[15px] font-medium text-black dark:text-white"
					onclick={() => (removing = null)}
					disabled={removeBusy}
				>
					{strings.profile.keepMember(removing.name)}
				</button>
			</div>
			</div>
		{/if}
	</Sheet>
{/if}
