<script lang="ts">
	import { authClient } from '$lib/auth-client.ts';
	import { strings } from '$lib/strings.ts';
	import { saveIdentity } from '$lib/stores/identity.ts';
	import { sessionMark } from '$lib/stores/session-mark.svelte.ts';
	import { getJazzSession } from 'jazz-tools/svelte';
	import { Button } from 'konsta/svelte';

	const session = getJazzSession();

	let mode = $state<'signin' | 'signup'>('signin');
	let name = $state('');
	let email = $state('');
	let password = $state('');
	let busy = $state(false);
	let error = $state<string | null>(null);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		busy = true;
		error = null;

		const cleanEmail = email.trim();
		try {
			if (!cleanEmail || !password) throw new Error(strings.auth.errorEmailPassword);
			if (mode === 'signup' && password.length < 8) {
				throw new Error(strings.auth.errorPasswordShort);
			}

			const result =
				mode === 'signin'
					? await authClient.signIn.email({ email: cleanEmail, password })
					: await authClient.signUp.email({
							email: cleanEmail,
							password,
							name: name.trim() || cleanEmail.split('@')[0]
						});

			if (result.error) throw new Error(result.error.message ?? strings.auth.errorUnknown);

			// The backend now knows this user. Ask Jazz to follow the new session.
			await session.refresh();
			const accountId = $session.user?.accountId;
			if (accountId) {
				// The mark lets the next cold open start offline without a password.
				saveIdentity({ accountId, name: name.trim(), email: cleanEmail });
				sessionMark.markIn();
			}
		} catch (cause) {
			error = cause instanceof Error ? cause.message : strings.auth.errorGeneric;
		} finally {
			busy = false;
		}
	}

	function switchMode(next: 'signin' | 'signup') {
		mode = next;
		error = null;
	}
</script>

<div class="min-h-dvh w-full flex flex-col justify-center px-6 pb-16 pt-safe">
	<div class="mx-auto w-full max-w-sm">
		<div class="flex items-center gap-3">
			<div
				class="w-12 h-12 rounded-2xl bg-accent-fill text-white flex items-center justify-center shadow-sm"
			>
				<svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
					<path
						d="M12 4v16M4 12h16"
						stroke="currentColor"
						stroke-width="2.4"
						stroke-linecap="round"
					/>
				</svg>
			</div>
			<div>
				<h1 class="text-[22px] font-semibold tracking-tight text-black dark:text-white">
					{strings.app.name}
				</h1>
				<p class="text-[13px] mt-muted">{strings.auth.tagline}</p>
			</div>
		</div>

		<div class="mt-9">
			<h2 class="text-[17px] font-semibold text-black dark:text-white">
				{mode === 'signin' ? strings.auth.welcomeBack : strings.auth.createHeading}
			</h2>
			<p class="text-[13px] mt-muted mt-1">
				{mode === 'signin' ? strings.auth.signInHint : strings.auth.signUpHint}
			</p>
		</div>

		<form class="mt-6 space-y-3" onsubmit={submit}>
			{#if mode === 'signup'}
				<label class="block">
					<span class="block text-[12px] font-medium mt-muted mb-1.5 px-1">{strings.auth.name}</span>
					<input
						class="w-full rounded-xl bg-white dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/10 px-4 py-3 text-[15px] text-black dark:text-white outline-none focus:border-accent dark:focus:border-accent"
						type="text"
						bind:value={name}
						autocomplete="name"
						placeholder={strings.auth.namePlaceholder}
					/>
				</label>
			{/if}

			<label class="block">
				<span class="block text-[12px] font-medium mt-muted mb-1.5 px-1">{strings.auth.email}</span>
				<input
					class="w-full rounded-xl bg-white dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/10 px-4 py-3 text-[15px] text-black dark:text-white outline-none focus:border-accent dark:focus:border-accent"
					type="email"
					bind:value={email}
					autocomplete="email"
					inputmode="email"
					placeholder={strings.auth.emailPlaceholder}
					required
				/>
			</label>

			<label class="block">
				<span class="block text-[12px] font-medium mt-muted mb-1.5 px-1">{strings.auth.password}</span>
				<input
					class="w-full rounded-xl bg-white dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/10 px-4 py-3 text-[15px] text-black dark:text-white outline-none focus:border-accent dark:focus:border-accent"
					type="password"
					bind:value={password}
					autocomplete={mode === 'signin' ? 'current-password' : 'new-password'}
					placeholder={mode === 'signup'
						? strings.auth.passwordPlaceholderNew
						: strings.auth.passwordPlaceholder}
					required
				/>
			</label>

			{#if error}
				<p class="text-[13px] text-[#c2564b] px-1" role="alert">{error}</p>
			{/if}

			<Button
				large
				rounded
				type="submit"
				class="w-full mt-2 active:brightness-95"
				disabled={busy}
				onClick={() => {}}
			>
				{busy
					? strings.auth.submitting
					: mode === 'signin'
						? strings.auth.signIn
						: strings.auth.createAccount}
			</Button>
		</form>

		<p class="mt-6 text-center text-[13px] mt-muted">
			{#if mode === 'signin'}
				{strings.auth.newHere}
				<button class="text-accent font-medium active:bg-black/[0.03] dark:active:bg-white/[0.05]" onclick={() => switchMode('signup')}>
					{strings.auth.createAccountLink}
				</button>
			{:else}
				{strings.auth.alreadyHave}
				<button class="text-accent font-medium active:bg-black/[0.03] dark:active:bg-white/[0.05]" onclick={() => switchMode('signin')}>
					{strings.auth.signIn}
				</button>
			{/if}
		</p>

		<p class="mt-10 text-center text-[11px] mt-muted leading-relaxed">
			{strings.auth.privacy}
		</p>
	</div>
</div>
