<script lang="ts">
	import Card from '$lib/components/Card.svelte';
	import DeleteSheet from '$lib/components/DeleteSheet.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import AppButton from '$lib/components/AppButton.svelte';
	import { strings } from '$lib/strings.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { sessionMark } from '$lib/stores/session-mark.svelte.ts';
	import { toast } from '$lib/stores/toast.svelte.ts';
	import { authClient } from '$lib/auth-client.ts';
	import {
		buildAccountFile,
		downloadAccountFile,
		importAccountFile,
		readAccountFile,
		type AccountFile,
		type AccountFileInfo
	} from '$lib/account-file.ts';
	import { importedName } from '$lib/profile-file.ts';
	import type { Profile } from '$lib/jazz.generated.ts';
	import { ownedCharts } from '$lib/profiles.ts';
	import { sheetDrag } from '$lib/sheet-drag.ts';
	import { sharedVisits } from '$lib/stores/shared-visits.svelte.ts';
	import { ACCENTS, HOME_TAB, settings, TABS, type TabHref } from '$lib/stores/settings.svelte.ts';
	import { update } from '$lib/stores/update.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { APP_VERSION, BUILD_COMMIT, BUILD_TIME, formatBuildTime } from '$lib/version.ts';
	import {
	heal as healPush,
	localTimezone,
	pushSupport,
	subscribe as subscribePush,
	unsubscribe as unsubscribePush
} from '$lib/reminders.ts';
	import { readArrival } from '$lib/push-arrival.ts';
import { Segmented, SegmentedButton } from 'konsta/svelte';
import AppSheet from '$lib/components/AppSheet.svelte';
import { getDb, getJazzSession } from 'jazz-tools/svelte';
import { onMount } from 'svelte';
import { goto } from '$lib/nav.ts';

	/** Seven taps on the version open the back gesture log. Not linked anywhere. */
	let versionTaps = 0;
	let lastVersionTap = 0;

	function tapVersion() {
		const now = performance.now();
		versionTaps = now - lastVersionTap < 1200 ? versionTaps + 1 : 1;
		lastVersionTap = now;
		if (versionTaps < 7) return;
		versionTaps = 0;
		void goto('/settings/back-log');
	}

	const session = getJazzSession();
	const db = getDb();
	let signOutAllOpen = $state(false);
	let signingOutAll = $state(false);

	let backupBusy = $state(false);
	let backupError = $state('');
	let backupInput = $state<HTMLInputElement>();
	/** The file waiting for its confirm step, and what it holds. */
	let backupFile = $state<AccountFile | null>(null);
	let backupInfo = $state<AccountFileInfo | null>(null);
	/** The names the new profiles will get, planned the same way the import does. */
	let backupNames = $state<string[]>([]);
	/** The profiles added by the last import, for the card that opens them. */
	let imported = $state<Profile[]>([]);
	let importedSkipped = $state(0);
	let importedFailed = $state(0);

	async function downloadBackup() {
		const accountId = appState.accountId;
		if (backupBusy || !accountId) return;
		backupBusy = true;
		backupError = '';
		try {
			downloadAccountFile(await buildAccountFile(db, ownedCharts(appState.profiles, accountId)));
		} catch {
			backupError = strings.profile.exportFailed;
		} finally {
			backupBusy = false;
		}
	}

	async function pickBackup(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		// Clearing the value lets the same file be picked again after a fix.
		input.value = '';
		if (!file) return;
		backupError = '';
		imported = [];
		importedSkipped = 0;
		importedFailed = 0;
		try {
			const result = readAccountFile(await file.text());
			if (!result.ok) {
				backupError =
					result.reason === 'newer' ? strings.settings.backupNewer : strings.settings.backupBadFile;
				return;
			}
			backupFile = result.file;
			backupInfo = result.info;
			backupNames = plannedNames(result.info.names);
		} catch {
			backupError = strings.settings.backupBadFile;
		}
	}

	function plannedNames(names: string[]): string[] {
		const taken = appState.profiles.map((row) => row.name);
		return names.map((name) => {
			const next = importedName(name, taken);
			taken.push(next);
			return next;
		});
	}

	function closeBackup() {
		if (backupBusy) return;
		backupFile = null;
		backupInfo = null;
		backupNames = [];
	}

	async function confirmBackup() {
		const file = backupFile;
		const accountId = appState.accountId;
		if (!file || !accountId || backupBusy) return;
		backupBusy = true;
		try {
			const result = await importAccountFile(db, file, {
				accountId,
				taken: appState.profiles.map((row) => row.name)
			});
			importedSkipped = backupInfo?.skipped ?? 0;
			importedFailed = result.failed;
			imported = result.created;
			if (result.created.length === 0) backupError = strings.settings.backupFailed;
			else toast.show(strings.settings.backupAdded(result.created.length));
		} catch {
			backupError = strings.settings.backupFailed;
		} finally {
			backupBusy = false;
			backupFile = null;
			backupInfo = null;
			backupNames = [];
		}
	}

	async function openImported(id: string) {
		// The profile query adds the new row a moment after the write.
		for (let attempt = 0; attempt < 20; attempt += 1) {
			if (appState.profiles.some((row) => row.id === id)) break;
			await new Promise((resolve) => setTimeout(resolve, 100));
		}
		appState.setActive(id);
		imported = [];
		void goto('/');
	}

	onMount(() => ui.set({ title: strings.settings.title, back: '/' }));

	/**
	 * Every session ends on the server first, so no device keeps access. Only then
	 * does this one sign out. A failed call changes nothing and says so.
	 */
	async function signOutEverywhere() {
		if (signingOutAll) return;
		// Every session ends on the server, so this one needs a connection.
		if (!navigator.onLine) {
			toast.show(strings.offline.needConnection);
			return;
		}
		signingOutAll = true;
		try {
			const { data, error } = await authClient.revokeSessions();
			if (error || !data?.status) throw new Error('revoke');
		} catch {
			signingOutAll = false;
			toast.show(strings.settings.signOutAllFailed);
			return;
		}
		try {
			await session.signOut();
		} catch {
			// Unsynced writes: the server session is already gone either way.
		}
		appState.reset();
		sessionMark.leave();
		await session.refresh().catch(() => {});
		signingOutAll = false;
		await goto('/');
	}

	/** The check is quiet in the card; its answer goes to the toast. */
	async function checkUpdates() {
		const result = await update.check();
		toast.show(
			result === 'found'
				? strings.settings.newVersionFound
				: result === 'offline'
					? strings.settings.checkOffline
					: result === 'error'
						? strings.settings.checkFailed
						: strings.settings.upToDate
		);
	}

	type ReminderReason = '' | 'install' | 'denied' | 'noSupport' | 'saveFailed' | 'offline';

	let reminderOn = $state(false);
	let reminderTime = $state('20:00');
	let reminderKey = $state('');
	let reminderReason = $state<ReminderReason>('');
	let reminderBusy = $state(false);
	let reminderTest = $state<'idle' | 'sending' | 'sent' | 'failed'>('idle');
	let push: PushSubscription | null = null;
	/** When a push last reached this phone, from the worker's record. */
	let arrival = $state<{ at: number; ok: boolean } | null>(null);

	const reasonText = $derived(
		reminderReason === 'install'
			? strings.reminders.install
			: reminderReason === 'denied'
				? strings.reminders.denied
				: reminderReason === 'noSupport'
					? strings.reminders.noSupport
					: reminderReason === 'saveFailed'
						? strings.reminders.saveFailed
						: reminderReason === 'offline'
							? strings.reminders.offline
							: ''
	);
	const arrivalText = $derived(
		!arrival
			? strings.reminders.noArrival
			: arrival.ok
				? strings.reminders.lastReceived(arrivalLabel(arrival.at))
				: strings.reminders.lastFailed(arrivalLabel(arrival.at))
	);

	function arrivalLabel(at: number): string {
		return new Intl.DateTimeFormat(undefined, {
			day: 'numeric',
			month: 'short',
			hour: '2-digit',
			minute: '2-digit'
		}).format(new Date(at));
	}

	async function refreshArrival() {
		const record = await readArrival();
		// A record with no time is not a record.
		arrival = record ? { at: record.at, ok: record.ok } : null;
	}

	/** Watch for a push that the worker may show a few seconds from now. */
	async function watchArrival() {
		for (let i = 0; i < 8; i += 1) {
			await new Promise((resolve) => setTimeout(resolve, 1500));
			await refreshArrival();
		}
	}

	const testText = $derived(
		reminderTest === 'sent'
			? strings.reminders.testSent
			: reminderTest === 'failed'
				? strings.reminders.testFailed
				: ''
	);

	async function loadReminder() {
		try {
			const response = await fetch('/api/reminders');
			if (!response.ok) return;
			const data = (await response.json()) as {
				publicKey: string | null;
				reminder: { time: string } | null;
			};
			reminderKey = data.publicKey ?? '';
			if (!data.reminder) return;
			reminderTime = data.reminder.time;
			if (!('Notification' in window)) return;
			if (Notification.permission !== 'granted') {
				if (Notification.permission === 'denied') reminderReason = 'denied';
				return;
			}
			// No subscription, or a stale one, is replaced here and saved.
			push = await healPush();
			reminderOn = !!push;
		} catch {
			// The card stays off; the switch explains nothing until it is used.
		}
	}

	onMount(() => {
		void loadReminder();
		void refreshArrival();
	});

	onMount(() => {
		const onVisible = () => {
			if (document.visibilityState === 'visible') void refreshArrival();
		};
		document.addEventListener('visibilitychange', onVisible);
		return () => document.removeEventListener('visibilitychange', onVisible);
	});

	// The primary profile is never in the list: it shows the others.
	const others = $derived(
		appState.profiles.filter((profile) => profile.id !== appState.selfProfile?.id)
	);
	const picking = $derived(sharedVisits.enabled);

	async function saveReminder(subscription: PushSubscription, time: string) {
		const response = await fetch('/api/reminders', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ subscription: subscription.toJSON(), time, timezone: localTimezone() })
		});
		return response.ok;
	}

	async function turnOn() {
		reminderReason = '';
		reminderTest = 'idle';
		const support = pushSupport();
		if (support !== 'ok') {
			reminderOn = false;
			reminderReason = support === 'install' ? 'install' : 'noSupport';
			return;
		}
		// The push service has to accept the subscription, so this needs a connection.
		if (!navigator.onLine) {
			reminderOn = false;
			reminderReason = 'offline';
			return;
		}
		reminderBusy = true;
		try {
			// iOS asks only from the tap, so this call comes before any other wait.
			const permission = await Notification.requestPermission();
			if (permission !== 'granted') {
				reminderOn = false;
				reminderReason = 'denied';
				return;
			}
			const subscription = await subscribePush(reminderKey);
			if (!(await saveReminder(subscription, reminderTime))) throw new Error('save');
			push = subscription;
			reminderOn = true;
		} catch {
			reminderOn = false;
			reminderReason = 'saveFailed';
		} finally {
			reminderBusy = false;
		}
	}

	async function turnOff() {
		// The server has to stop sending it, so this needs a connection too.
		if (!navigator.onLine) {
			toast.show(strings.offline.needConnection);
			return;
		}
		reminderBusy = true;
		reminderOn = false;
		reminderReason = '';
		reminderTest = 'idle';
		try {
			await fetch('/api/reminders', { method: 'DELETE' });
			await unsubscribePush(push);
		} catch {
			// The switch is off here either way.
		}
		push = null;
		reminderBusy = false;
	}

	async function changeTime(value: string) {
		reminderTime = value;
		reminderTest = 'idle';
		if (!reminderOn || !push) return;
		if (!navigator.onLine) {
			toast.show(strings.offline.needConnection);
			return;
		}
		reminderReason = (await saveReminder(push, value).catch(() => false)) ? '' : 'saveFailed';
	}

	async function testPush() {
		if (!navigator.onLine) {
			toast.show(strings.offline.needConnection);
			return;
		}
		reminderTest = 'sending';
		try {
			const response = await fetch('/api/reminders?test=1', { method: 'POST' });
			reminderTest = response.ok ? 'sent' : 'failed';
		} catch {
			reminderTest = 'failed';
		}
		// The arrival line tells whether the notification really reached the phone.
		void watchArrival();
	}

	const themes = [
		{ value: 'light', label: strings.settings.themeLight },
		{ value: 'dark', label: strings.settings.themeDark },
		{ value: 'system', label: strings.settings.themeSystem }
	] as const;

	const styles = [
		{ value: 'auto', label: strings.settings.styleAuto },
		{ value: 'ios', label: strings.settings.styleIos },
		{ value: 'material', label: strings.settings.styleMaterial }
	] as const;

	const chosen = $derived(
		settings.tabs.map((href) => TABS.find((tab) => tab.href === href) ?? TABS[0])
	);
	const slots = $derived([
		{ key: 'left', label: strings.settings.tabSlotLeft, href: chosen[0].href },
		{ key: 'right-1', label: strings.settings.tabSlotRight, href: chosen[1].href },
		{ key: 'right-2', label: strings.settings.tabSlotFarRight, href: chosen[2].href }
	]);

	function pick(slot: number, event: Event) {
		const href = (event.currentTarget as HTMLSelectElement).value as TabHref;
		settings.setTab(slot, href);
	}
</script>

<div class="px-4 pb-8 space-y-6">
	<section>
		<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">{strings.settings.display}</p>
		<Card class="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<div class="px-4 py-3.5">
				<p class="pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">{strings.settings.theme}</p>
				<Segmented strong class="mt-seg">
					{#each themes as option (option.value)}
						<SegmentedButton
							class="mt-seg-btn active:brightness-95"
							active={settings.theme === option.value}
							aria-pressed={settings.theme === option.value}
							onclick={() => settings.setTheme(option.value)}
						>
							{option.label}
						</SegmentedButton>
					{/each}
				</Segmented>
				<p class="mt-3 text-[12px] mt-muted">
					{settings.theme === 'system'
						? strings.settings.themeFollows
						: strings.settings.themeAlways(settings.theme === 'dark')}
				</p>
			</div>

			<div class="px-4 py-3.5">
				<p class="pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">{strings.settings.accent}</p>
				<div class="flex flex-wrap gap-3">
					{#each ACCENTS as accent (accent.key)}
						<button
							type="button"
							class="flex h-12 w-12 items-center justify-center rounded-full ring-2 ring-offset-2 ring-offset-white transition-shadow dark:ring-offset-[#1c1f1e] {settings.accent ===
							accent.key
								? 'ring-black/50 dark:ring-white/60'
								: 'ring-transparent'} active:brightness-95"
							style="background-color: {accent.hex}"
							aria-label={accent.label}
							aria-pressed={settings.accent === accent.key}
							onclick={() => settings.setAccent(accent.key)}
						>
							{#if settings.accent === accent.key}
								<span class="text-white"><Icon name="check" size={18} /></span>
							{/if}
						</button>
					{/each}
				</div>
			</div>

			<div class="px-4 py-3.5">
				<p class="pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">{strings.settings.componentStyle}</p>
				<Segmented strong class="mt-seg">
					{#each styles as option (option.value)}
						<SegmentedButton
							class="mt-seg-btn active:brightness-95"
							active={settings.style === option.value}
							aria-pressed={settings.style === option.value}
							onclick={() => settings.setStyle(option.value)}
						>
							{option.label}
						</SegmentedButton>
					{/each}
				</Segmented>
				<p class="mt-3 text-[12px] mt-muted">
					{strings.settings.componentStyleHint}
				</p>
			</div>
		</Card>
	</section>

	<section>
		<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
			{strings.settings.tabBar}
		</p>
		<Card class="p-4">
			<div
				class="grid grid-cols-5 rounded-xl bg-black/[0.035] py-2 dark:bg-white/[0.05]"
				aria-hidden="true"
			>
				<div class="flex flex-col items-center justify-center gap-0.5 text-[10px] text-accent">
					<Icon name={HOME_TAB.icon} size={20} />
					<span>{strings.settings.tabHome}</span>
				</div>
				<div class="flex flex-col items-center justify-center gap-0.5 text-[10px] text-[#7c8488] dark:text-[#8f989c]">
					<Icon name={chosen[0].icon} size={20} />
					<span class="truncate px-1">{chosen[0].label}</span>
				</div>
				<div class="flex items-start justify-center">
					<span class="flex h-8 w-8 items-center justify-center rounded-full bg-accent-fill text-white">
						<Icon name="plus" size={17} />
					</span>
				</div>
				<div class="flex flex-col items-center justify-center gap-0.5 text-[10px] text-[#7c8488] dark:text-[#8f989c]">
					<Icon name={chosen[1].icon} size={20} />
					<span class="truncate px-1">{chosen[1].label}</span>
				</div>
				<div class="flex flex-col items-center justify-center gap-0.5 text-[10px] text-[#7c8488] dark:text-[#8f989c]">
					<Icon name={chosen[2].icon} size={20} />
					<span class="truncate px-1">{chosen[2].label}</span>
				</div>
			</div>

			<div class="mt-4 space-y-3">
				{#each slots as slot, index (slot.key)}
					<label class="block">
						<span class="block pb-1 text-[12px] mt-muted">{slot.label}</span>
						<select
							class="w-full rounded-xl border border-black/[0.08] bg-white px-3 py-2.5 text-[15px] text-black dark:border-white/[0.12] dark:bg-[#1c1f1e] dark:text-white"
							value={slot.href}
							onchange={(event) => pick(index, event)}
						>
							{#each TABS as tab (tab.href)}
								<option
									value={tab.href}
									disabled={settings.tabs.includes(tab.href) && settings.tabs[index] !== tab.href}
								>
									{tab.label}
								</option>
							{/each}
						</select>
					</label>
				{/each}
			</div>
			<p class="mt-3 text-[12px] mt-muted">
				{strings.settings.tabBarHint}
			</p>
		</Card>
	</section>

	<section>
		<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">{strings.settings.otherProfiles}</p>
		<Card class="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<div class="flex items-center justify-between gap-3 px-4 py-3.5">
				<div class="min-w-0">
					<p class="text-[14px] font-medium text-black dark:text-white">{strings.settings.otherProfilesSwitch}</p>
					<p class="mt-1 text-[12px] mt-muted">{strings.settings.otherProfilesHint}</p>
				</div>
				<button
					type="button"
					role="switch"
					aria-checked={sharedVisits.enabled}
					aria-label={strings.settings.otherProfilesSwitch}
					class="relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200 motion-reduce:transition-none active:brightness-95 {sharedVisits.enabled
						? 'bg-accent-fill'
						: 'bg-black/15 dark:bg-white/20'}"
					onclick={() => void sharedVisits.setEnabled(!sharedVisits.enabled)}
				>
					<span
						class="absolute top-[2px] left-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.25)] transition-transform duration-200 motion-reduce:transition-none {sharedVisits.enabled
							? 'translate-x-[20px]'
							: 'translate-x-0'}"
					></span>
				</button>
			</div>

			{#if picking}
				{#each others as profile (profile.id)}
					<button
						type="button"
						role="checkbox"
						aria-checked={sharedVisits.ids.includes(profile.id)}
						class="flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
						onclick={() =>
							void sharedVisits.setPicked(profile.id, !sharedVisits.ids.includes(profile.id))}
					>
						<span class="h-2.5 w-2.5 shrink-0 rounded-full" style="background-color: {profile.colour}"></span>
						<span class="min-w-0 flex-1 truncate text-[14px] text-black dark:text-white">{profile.name}</span>
						<span
							class="flex h-5 w-5 shrink-0 items-center justify-center rounded-md {sharedVisits.ids.includes(
								profile.id
							)
								? 'bg-accent-fill text-white'
								: 'border border-black/20 dark:border-white/25'}"
						>
							{#if sharedVisits.ids.includes(profile.id)}<Icon name="check" size={13} />{/if}
						</span>
					</button>
				{:else}
					<p class="px-4 py-3 text-[12px] mt-muted">{strings.settings.otherProfilesEmpty}</p>
				{/each}
			{/if}
		</Card>
	</section>

	<section>
		<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">{strings.reminders.title}</p>
		<Card class="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<div class="flex items-center justify-between gap-3 px-4 py-3.5">
				<div class="min-w-0">
					<p class="text-[14px] font-medium text-black dark:text-white">{strings.reminders.daily}</p>
					<p class="mt-1 text-[12px] mt-muted">{strings.reminders.hint}</p>
				</div>
				<button
					type="button"
					role="switch"
					aria-checked={reminderOn}
					aria-label={strings.reminders.daily}
					aria-disabled={reminderBusy || undefined}
					class="relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200 motion-reduce:transition-none active:brightness-95 {reminderOn
						? 'bg-accent-fill'
						: 'bg-black/15 dark:bg-white/20'} {reminderBusy ? 'opacity-60' : ''}"
					onclick={() => (reminderOn ? void turnOff() : void turnOn())}
				>
					<span
						class="absolute top-[2px] left-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.25)] transition-transform duration-200 motion-reduce:transition-none {reminderOn
							? 'translate-x-[20px]'
							: 'translate-x-0'}"
					></span>
				</button>
			</div>

			{#if reminderOn}
				<div class="px-4 py-3.5">
					<label class="flex items-center justify-between gap-3">
						<span class="text-[14px] text-black dark:text-white">{strings.reminders.time}</span>
						<input
							type="time"
							class="rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-[15px] text-black dark:border-white/[0.12] dark:bg-[#1c1f1e] dark:text-white"
							value={reminderTime}
							onchange={(event) => void changeTime(event.currentTarget.value)}
						/>
					</label>
					<div class="mt-3 flex items-center justify-between gap-3">
						<p class="text-[12px] mt-muted">{testText}</p>
						<AppButton
							variant="plain"
							class="h-8! w-auto! shrink-0 whitespace-nowrap px-2.5! text-[12px]!"
							disabled={reminderTest === 'sending'}
							onclick={() => void testPush()}
						>
							{reminderTest === 'sending' ? strings.reminders.sending : strings.reminders.test}
						</AppButton>
					</div>
					<p class="mt-2 text-[12px] mt-muted">{arrivalText}</p>
				</div>
			{/if}

			{#if reasonText}
				<p class="px-4 py-3 text-[12px] text-[#a4442f] dark:text-[#e2a08c]">{reasonText}</p>
			{/if}
		</Card>
	</section>

	<section>
		<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">{strings.settings.backup}</p>
		<Card class="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<button
				type="button"
				class="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3.5 text-left active:bg-black/[0.03] disabled:opacity-60 dark:active:bg-white/[0.05]"
				onclick={() => void downloadBackup()}
				disabled={backupBusy}
			>
				<span class="min-w-0">
					<span class="block text-[14px] font-medium text-black dark:text-white">{strings.settings.backupDownload}</span>
					<span class="block text-[12px] mt-muted">{strings.settings.backupDownloadHint}</span>
				</span>
				<span class="shrink-0 text-icon-disabled"><Icon name="chevron-right" size={17} /></span>
			</button>
			<button
				type="button"
				class="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3.5 text-left active:bg-black/[0.03] disabled:opacity-60 dark:active:bg-white/[0.05]"
				onclick={() => backupInput?.click()}
				disabled={backupBusy}
			>
				<span class="min-w-0">
					<span class="block text-[14px] font-medium text-black dark:text-white">{strings.settings.backupImport}</span>
					<span class="block text-[12px] mt-muted">{strings.settings.backupImportHint}</span>
				</span>
				<span class="shrink-0 text-icon-disabled"><Icon name="chevron-right" size={17} /></span>
			</button>
			<input
				bind:this={backupInput}
				type="file"
				accept="application/json,.json"
				class="hidden"
				onchange={pickBackup}
			/>
			{#if backupError}
				<p class="px-4 py-3 text-[12px] text-[#c2564b]" role="alert">{backupError}</p>
			{/if}
		</Card>

		{#if imported.length > 0}
			<Card class="mt-3 divide-y divide-black/[0.05] dark:divide-white/[0.07]">
				<div class="px-4 py-3">
					<p class="text-[13px] font-medium text-black dark:text-white">
						{strings.settings.backupAdded(imported.length)}
					</p>
					<p class="mt-0.5 text-[12px] mt-muted">{strings.settings.backupAddedHint}</p>
					{#if importedFailed > 0}
						<p class="mt-1 text-[12px] text-[#c2564b]">{strings.settings.backupFailedSome(importedFailed)}</p>
					{/if}
					{#if importedSkipped > 0}
						<p class="mt-1 text-[12px] text-[#a4442f] dark:text-[#e2a08c]">
							{strings.settings.backupSkippedAdded(importedSkipped)}
						</p>
					{/if}
				</div>
				{#each imported as row (row.id)}
					<button
						type="button"
						class="flex min-h-14 w-full items-center gap-3 px-4 py-3.5 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
						onclick={() => openImported(row.id)}
					>
						<span class="h-2.5 w-2.5 shrink-0 rounded-full" style="background-color: {row.colour}"></span>
						<span class="min-w-0 flex-1 truncate text-[14px] font-medium text-black dark:text-white">{row.name}</span>
						<span class="shrink-0 text-icon-disabled"><Icon name="chevron-right" size={17} /></span>
					</button>
				{/each}
			</Card>
		{/if}
	</section>

	<section>
		<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">{strings.settings.account}</p>
		<Card>
			<button
				type="button"
				class="flex min-h-14 w-full items-center gap-3 px-4 py-3.5 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
				onclick={() => (signOutAllOpen = true)}
			>
				<span class="shrink-0 text-[#c2564b]"><Icon name="logout" size={18} /></span>
				<span class="min-w-0 flex-1">
					<span class="block text-[14px] font-medium text-[#c2564b]">{strings.settings.signOutAll}</span>
					<span class="block text-[12px] mt-muted">{strings.settings.signOutAllHint}</span>
				</span>
				<span class="shrink-0 text-icon-disabled"><Icon name="chevron-right" size={17} /></span>
			</button>
		</Card>
	</section>

	<section>
		<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">{strings.settings.about}</p>
		<Card class="px-4 py-3.5">
			<div class="flex items-center justify-between gap-3">
				<p class="text-[14px] font-medium text-black dark:text-white">{strings.app.name}</p>
				<button
					type="button"
					class="text-[13px] mt-code mt-muted active:bg-black/[0.03] dark:active:bg-white/[0.05]"
					aria-label={strings.log.open}
					onclick={tapVersion}
				>
					{APP_VERSION}
				</button>
			</div>
			<p class="mt-1 text-[12px] mt-muted">
				{strings.settings.versionLine(APP_VERSION, BUILD_COMMIT, formatBuildTime(BUILD_TIME))}
			</p>
			<!-- One row holds both links, so a check or a new build never resizes it. -->
			<div class="flex min-h-11 items-center justify-between gap-3">
				<button
					type="button"
					class="flex min-h-11 items-center text-[12px] font-semibold text-accent active:bg-black/[0.03] disabled:opacity-50 dark:active:bg-white/[0.05]"
					onclick={() => void checkUpdates()}
					disabled={update.result === 'checking'}
					aria-busy={update.result === 'checking'}
				>
					{strings.settings.checkLink}
				</button>
				{#if update.available}
					<button
						type="button"
						class="flex min-h-11 items-center text-[12px] font-semibold text-accent active:bg-black/[0.03] disabled:opacity-50 dark:active:bg-white/[0.05]"
						onclick={() => void update.apply(() => backupInfo !== null || signOutAllOpen)}
						disabled={update.applying}
						aria-busy={update.applying}
					>
						{strings.app.update}
					</button>
				{/if}
			</div>
		</Card>
	</section>
</div>

<AppSheet opened={backupInfo !== null} onBackdropClick={closeBackup} class="pb-safe">
	{#if backupInfo}
		<div class="contents" use:sheetDrag={{ onClose: closeBackup }}>
			<div class="pt-2.5 pb-1 flex justify-center">
				<div class="h-1 w-9 rounded-full bg-black/15 dark:bg-white/20"></div>
			</div>

			<div class="px-5 pt-2 pb-1">
				<h2 class="text-[17px] font-semibold text-black dark:text-white">
					{strings.settings.backupSummary}
				</h2>
				<p class="mt-2 text-[15px] font-medium text-black dark:text-white">
					{strings.settings.backupCount(backupInfo.profiles, backupInfo.records)}
				</p>
				<p class="mt-1 truncate text-[13px] mt-muted">{backupNames.join(' · ')}</p>
				{#if backupInfo.skipped > 0}
					<p class="mt-2 text-[12px] text-[#a4442f] dark:text-[#e2a08c]" role="status">
						{strings.settings.backupSkipped(backupInfo.skipped)}
					</p>
				{/if}
				<p class="mt-3 text-[13px] mt-muted">{strings.settings.backupSummaryBody}</p>
			</div>

			<div class="px-4 pb-6 pt-4">
				<button
					class="w-full h-12 rounded-xl bg-accent-fill text-white text-[15px] font-semibold active:brightness-95 disabled:opacity-60"
					onclick={() => void confirmBackup()}
					disabled={backupBusy}
				>
					{backupBusy ? strings.settings.backupImporting : strings.settings.backupSummaryConfirm}
				</button>
				<button
					class="mt-2 w-full h-12 rounded-xl text-[15px] font-medium text-black active:bg-black/[0.03] dark:text-white dark:active:bg-white/[0.05]"
					onclick={closeBackup}
				>
					{strings.nav.cancel}
				</button>
			</div>
		</div>
	{/if}
</AppSheet>

<DeleteSheet
	bind:open={signOutAllOpen}
	title={strings.settings.signOutAllTitle}
	body={strings.settings.signOutAllBody}
	confirmLabel={strings.settings.signOutAllConfirm}
	tier="signOutAll"
	busy={signingOutAll}
	busyLabel={strings.settings.signOutAllBusy}
	onConfirm={() => void signOutEverywhere()}
/>
