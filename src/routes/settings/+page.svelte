<script lang="ts">
	import Card from '$lib/components/Card.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import AppButton from '$lib/components/AppButton.svelte';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { ACCENTS, HOME_TAB, settings, TABS, type TabHref } from '$lib/stores/settings.svelte.ts';
	import { update } from '$lib/stores/update.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { APP_VERSION, BUILD_COMMIT, BUILD_TIME, formatBuildTime } from '$lib/version.ts';
	import { Segmented, SegmentedButton } from 'konsta/svelte';
	import { onMount } from 'svelte';

	onMount(() => ui.set({ title: 'Settings', back: '/' }));

	const themes = [
		{ value: 'light', label: 'Light' },
		{ value: 'dark', label: 'Dark' },
		{ value: 'system', label: 'System' }
	] as const;

	const styles = [
		{ value: 'auto', label: 'Match device' },
		{ value: 'ios', label: 'iOS' },
		{ value: 'material', label: 'Material' }
	] as const;

	const chosen = $derived(
		settings.tabs.map((href) => TABS.find((tab) => tab.href === href) ?? TABS[0])
	);
	const slots = $derived([
		{ key: 'left', label: 'Next to Home', href: chosen[0].href },
		{ key: 'right-1', label: 'Right of Add', href: chosen[1].href },
		{ key: 'right-2', label: 'Far right', href: chosen[2].href }
	]);

	function pick(slot: number, event: Event) {
		const href = (event.currentTarget as HTMLSelectElement).value as TabHref;
		settings.setTab(slot, href);
	}
</script>

<div class="px-4 pb-8 space-y-6">
	<section>
		<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">Theme</p>
		<Card class="p-4">
			<Segmented strong class="mt-seg">
				{#each themes as option (option.value)}
					<SegmentedButton
						class="mt-seg-btn"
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
					? 'Follows your phone.'
					: `Always ${settings.theme === 'dark' ? 'dark' : 'light'}.`}
			</p>
		</Card>
	</section>

	<section>
		<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">Accent</p>
		<Card class="p-4">
			<div class="flex flex-wrap gap-3">
				{#each ACCENTS as accent (accent.key)}
					<button
						type="button"
						class="flex h-12 w-12 items-center justify-center rounded-full ring-2 ring-offset-2 ring-offset-white transition-shadow dark:ring-offset-[#1c1f1e] {settings.accent ===
						accent.key
							? 'ring-black/50 dark:ring-white/60'
							: 'ring-transparent'}"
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
			<p class="mt-3 text-[12px] mt-muted">
				Colours buttons, the active tab, links and highlights.
			</p>
		</Card>
	</section>

	<section>
		<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
			Component style
		</p>
		<Card class="p-4">
			<Segmented strong class="mt-seg">
				{#each styles as option (option.value)}
					<SegmentedButton
						class="mt-seg-btn"
						active={settings.style === option.value}
						aria-pressed={settings.style === option.value}
						onclick={() => settings.setStyle(option.value)}
					>
						{option.label}
					</SegmentedButton>
				{/each}
			</Segmented>
			<p class="mt-3 text-[12px] mt-muted">
				The app reloads once when this changes. Your choice stays.
			</p>
		</Card>
	</section>

	<section>
		<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
			Tab bar
		</p>
		<Card class="p-4">
			<div
				class="grid grid-cols-5 rounded-xl bg-black/[0.035] py-2 dark:bg-white/[0.05]"
				aria-hidden="true"
			>
				<div class="flex flex-col items-center justify-center gap-0.5 text-[10px] text-accent">
					<Icon name={HOME_TAB.icon} size={20} />
					<span>Home</span>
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
				Home stays on the left. Add stays in the middle. Home and Add still reach every tab.
			</p>
			{#if !appState.canEdit}
				<p class="mt-2 text-[12px] mt-muted">Viewers have no Add button.</p>
			{/if}
		</Card>
	</section>

	<section>
		<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">Updates</p>
		<Card class="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<div class="px-4 py-3.5">
				<div class="flex items-center justify-between gap-3">
					<p class="text-[14px] font-medium text-black dark:text-white">Check for updates</p>
					<AppButton
						variant="plain"
						class="h-9! px-3.5! text-[13px]!"
						onclick={() => void update.check()}
						disabled={update.result === 'checking'}
					>
						{update.result === 'checking' ? 'Checking…' : 'Check'}
					</AppButton>
				</div>
				<p class="mt-1 text-[12px] mt-muted">
					This device: {APP_VERSION} · {BUILD_COMMIT}
				</p>
				<p class="text-[12px] mt-muted">Newest build: {update.latestLabel}</p>
				<p class="text-[12px] mt-muted">{update.resultLabel}</p>
			</div>
			<button
				class="flex w-full items-center justify-between px-4 py-3.5 text-left"
				onclick={() => location.reload()}
			>
				<span>
					<span class="block text-[14px] font-medium text-black dark:text-white">Reload app</span>
					<span class="block text-[12px] mt-muted">Starts the app again.</span>
				</span>
				<span class="text-black/25 dark:text-white/30"><Icon name="refresh" size={17} /></span>
			</button>
		</Card>
	</section>

	<section>
		<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">About</p>
		<Card class="px-4 py-3.5">
			<div class="flex items-center justify-between gap-3">
				<p class="text-[14px] font-medium text-black dark:text-white">Medical Tracker</p>
				<p class="text-[13px] mt-code mt-muted">{APP_VERSION}</p>
			</div>
			<p class="mt-1 text-[12px] mt-muted">
				Version {APP_VERSION} · build {BUILD_COMMIT} · {formatBuildTime(BUILD_TIME)}
			</p>
		</Card>
	</section>
</div>
