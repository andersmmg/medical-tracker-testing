<script lang="ts">
	import { authClient } from '$lib/auth-client.ts';
	import { ensureSelfProfile, ownedCharts } from '$lib/profiles.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
import { sharedVisits } from '$lib/stores/shared-visits.svelte.ts';
	import { heal as healPush } from '$lib/reminders.ts';
	import { readIdentity, saveIdentity } from '$lib/stores/identity.ts';
	import { sessionMark } from '$lib/stores/session-mark.svelte.ts';
	import { settings } from '$lib/stores/settings.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { app } from '$lib/jazz.generated.ts';
	import { getDb, getJazzSession, QuerySubscription } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	const db = getDb();
	const session = getJazzSession();
	const profiles = new QuerySubscription(app.profiles);
	const accountId = $derived($session.user?.accountId ?? null);

	// One live query set for the whole app, opened before any screen reads it.
	profileData.start();
	// The account's own list of other profiles, loaded with the rest.
	sharedVisits.start();

	let bootstrapped = false;

	// The name and email on screen come from the device, so an offline start
	// shows them at once. The session call below only refreshes them.
	onMount(() => {
		// A saved reminder must have a live subscription on this phone.
		void healPush().catch(() => undefined);
	});

	onMount(async () => {
		const saved = readIdentity();
		if (saved) appState.accountId = saved.accountId;
		try {
			const { data } = await authClient.getSession();
			const user = $session.user;
			if (data?.user && user?.accountId) {
				saveIdentity({
					accountId: user.accountId,
					name: data.user.name ?? '',
					email: data.user.email ?? ''
				});
			}
		} catch {
			// Offline: the saved identity above is enough.
		}
	});

	// A session that ends by itself (revoked, expired, another account) sends the
	// next open to the sign-in screen. The local data stays for that person.
	$effect(() => {
		if ($session.status === 'signed-out' && sessionMark.signedIn) sessionMark.markOut();
	});

	// A session that became ready without a saved identity stores one, so the
	// next cold open resumes it. A sign-out in progress never writes it back.
	$effect(() => {
		const user = $session.user;
		if (!user?.accountId || sessionMark.leaving) return;
		const saved = readIdentity();
		if (saved?.accountId === user.accountId) return;
		saveIdentity({ accountId: user.accountId, name: saved?.name ?? '', email: saved?.email ?? '' });
	});

	// Keep the shell in step with the live profile query.
	$effect(() => {
		const rows = profiles.current;
		if (rows === undefined) return;
		appState.setProfiles(rows);
	});

	// The role decides which controls the UI shows. It comes from the store's
	// member rows, so it is known before the screen draws and does not flash.
	// Until those rows arrive the profile stays read-only.
	$effect(() => {
		const account = accountId ?? readIdentity()?.accountId ?? null;
		appState.accountId = account;
		const profile = appState.activeProfile;
		const id = appState.activeProfileId;
		if (!id || !account || !profileData.loadedFor(id)) {
			appState.role = null;
			return;
		}
		const mine = profileData.membersFor(id).find((row) => row.member_account_id === account);
		appState.role = mine?.role ?? (profile?.owner_account_id === account ? 'owner' : null);
	});

	// A new account has no profile yet: make its one profile. A start on an account
	// that already owns a profile never creates another.
	$effect(() => {
		const rows = profiles.current;
		const account = accountId ?? readIdentity()?.accountId ?? null;
		if (!account || rows === undefined || bootstrapped) return;
		if (ownedCharts(rows, account).length > 0) return;
		bootstrapped = true;
		void createSelfProfile(account);
	});

	async function createSelfProfile(accountId: string) {
		appState.bootstrapping = true;
		try {
			const { data } = await authClient.getSession();
			const name = data?.user?.name?.trim() || strings.common.myHealth;
			const profile = await ensureSelfProfile(db, {
				name,
				colour: settings.accentHex,
				accountId
			});
			if (profile) appState.setActive(profile.id);
		} catch (error) {
			bootstrapped = false;
			console.error('Could not create the first profile', error);
		} finally {
			appState.bootstrapping = false;
		}
	}
</script>

<p class="sr-only" aria-live="polite">
	{#if profiles.isLoading}{strings.a11y.loadingProfiles}{:else}{strings.common.profileCount(
			appState.profiles.length
		)}{/if}
</p>
