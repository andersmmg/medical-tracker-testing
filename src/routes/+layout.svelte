<script lang="ts">
	import '../app.css';
	import Shell from '$lib/components/Shell.svelte';
	import SignIn from '$lib/components/SignIn.svelte';
	import { JazzProvider, type JazzClientConfig } from 'jazz-tools/svelte';
	import { preloadCode } from '$app/navigation';
	import { update } from '$lib/stores/update.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { onMount, type Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();

	// Local-first at boot: the saved store opens with no network, so a cold
	// offline start still has every record. Nothing here waits on the server.
	const config: JazzClientConfig = {
		serverUrl: '/jazz',
		client: () => import('jazz-tools/local-first'),
		localFirst: 'now',
		// A signed-out device keeps no copy of the account's data, so a phone
		// signed out of every device cannot read it again.
		clearOnSignOut: true
	};

	// The worker and the update check start after the first paint, so neither
	// holds up what the screen shows.
	onMount(() => update.start());

	// Load every screen's code once, so a later offline open can navigate to a
	// record that was never visited. The service worker caches the chunks.
	onMount(() => {
		const timer = setTimeout(() => {
			for (const path of [
				'/visits/1',
				'/visits/new',
				'/visits/1/edit',
				'/doctors/1',
				'/doctors/new',
				'/doctors/1/edit',
				'/meds/new',
				'/meds/1',
				'/meds/1/edit',
				'/meds/1/changes/new',
				'/visits/1/changes/new',
				'/concerns/new',
				'/concerns/1',
				'/concerns/1/edit',
				'/concerns/1/entries/new',
				'/concerns/categories',
				'/concerns/categories/new',
				'/concerns/categories/1',
				'/profile',
				'/settings'
			]) {
				void preloadCode(path).catch(() => undefined);
			}
		}, 1200);
		return () => clearTimeout(timer);
	});
</script>

<JazzProvider {config}>
	{#snippet children()}
		<Shell>{@render children()}</Shell>
	{/snippet}

	{#snippet signedOut()}
		<SignIn />
	{/snippet}

	{#snippet loading()}
		<div class="min-h-screen flex flex-col items-center justify-center gap-3">
			<div class="w-10 h-10 rounded-2xl bg-accent-fill flex items-center justify-center">
				<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
					<path
						d="M12 4v16M4 12h16"
						stroke="white"
						stroke-width="2.4"
						stroke-linecap="round"
					/>
				</svg>
			</div>
			<p class="text-[13px] mt-muted">{strings.app.opening}</p>
		</div>
	{/snippet}

	{#snippet error({ error, retry })}
		<div class="min-h-screen flex flex-col items-center justify-center gap-3 px-8 text-center">
			<p class="text-[15px] font-medium text-black dark:text-white">{strings.app.openFailed}</p>
			<p class="text-[13px] mt-muted max-w-xs">{error.message}</p>
			<button
				class="mt-2 rounded-full bg-accent-fill text-white text-[14px] font-medium px-5 py-2.5 active:brightness-95"
				onclick={retry}
			>
				{strings.app.tryAgain}
			</button>
		</div>
	{/snippet}
</JazzProvider>
