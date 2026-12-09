<script lang="ts">
	import { authClient } from '$lib/auth-client.ts';
	import { createProfile } from '$lib/profiles.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { readIdentity, saveIdentity } from '$lib/stores/identity.ts';
	import { settings } from '$lib/stores/settings.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { app } from '$lib/jazz.generated.ts';
	import { getDb, getJazzSession, QuerySubscription } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	const db = getDb();
	const session = getJazzSession();
	const profiles = new QuerySubscription(app.profiles);
	const accountId = $derived($session.user?.accountId ?? null);
	const membership = new QuerySubscription(() =>
		appState.activeProfileId && accountId
			? app.profileMembers.where({
					profile_id: appState.activeProfileId,
					member_account_id: accountId
				})
			: undefined
	);

	let bootstrapped = false;

	// The auth session is a network call. Keep the name and email on the device
	// so the account id and the person's name survive an offline start.
	onMount(async () => {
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
			// Offline: the saved identity below is enough.
		}
	});

	// Keep the shell in step with the live profile query.
	$effect(() => {
		const rows = profiles.current;
		if (rows === undefined) return;
		appState.setProfiles(rows);
	});

	// The role on the active profile decides which controls the UI shows.
	$effect(() => {
		appState.accountId = accountId ?? readIdentity()?.accountId ?? null;
		const id = appState.activeProfileId;
		if (!id || !accountId) {
			appState.role = null;
			return;
		}
		const rows = membership.current;
		if (rows === undefined) {
			appState.role = null;
			return;
		}
		appState.role =
			rows[0]?.role ??
			(appState.activeProfile?.owner_account_id === accountId ? 'owner' : null);
	});

	// A new account has no profile yet: make its own chart once.
	$effect(() => {
		const rows = profiles.current;
		const user = $session.user;
		if (!user || rows === undefined || rows.length > 0 || bootstrapped) return;
		bootstrapped = true;
		void createSelfProfile(user.accountId);
	});

	async function createSelfProfile(accountId: string) {
		appState.bootstrapping = true;
		try {
			const { data } = await authClient.getSession();
			const name = data?.user?.name?.trim() || strings.common.myHealth;
			const profile = await createProfile(db, {
				name,
				colour: settings.accentHex,
				isSelf: true,
				accountId
			});
			appState.setActive(profile.id);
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
