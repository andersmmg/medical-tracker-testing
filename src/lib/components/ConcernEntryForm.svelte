<script lang="ts">
	import { goto } from '$app/navigation';
	import Field from '$lib/components/Field.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import SeverityPicker from '$lib/components/SeverityPicker.svelte';
	import { clampSeverity, currentSeverity } from '$lib/concerns.ts';
	import { addConcernEntry } from '$lib/data/concerns.ts';
	import { dateInputValue, dateOnly } from '$lib/dates.ts';
	import { app } from '$lib/jazz.generated.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { showFailure } from '$lib/stores/toast.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { getDb, QuerySubscription } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	/** One quick screen: severity, a line, the date. Save sits in the top bar. */
	let { concernId }: { concernId: string } = $props();

	const db = getDb();
	const backPath = $derived(`/concerns/${concernId}`);

	const concerns = new QuerySubscription(() =>
		appState.activeProfileId
			? app.concerns.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const entries = new QuerySubscription(() =>
		appState.activeProfileId
			? app.concernEntries.where({ profile_id: appState.activeProfileId })
			: undefined
	);

	const concern = $derived(concerns.current?.find((row) => row.id === concernId) ?? null);
	const story = $derived((entries.current ?? []).filter((row) => row.concern_id === concernId));

	let severity = $state(3);
	let note = $state('');
	let date = $state(dateInputValue(new Date()));
	let ready = $state(false);
	let error = $state<string | null>(null);
	let saving = $state(false);
	let profileIdAtStart: string | null = appState.activeProfileId;

	onMount(() =>
		ui.set({
			title: 'Add entry',
			back: backPath,
			actionLabel: 'Save',
			action: save,
			hideTabs: true
		})
	);

	// Start on the severity shown today.
	$effect(() => {
		if (ready || !concern || entries.current === undefined) return;
		severity = clampSeverity(currentSeverity(concern, story));
		ready = true;
	});

	$effect(() => {
		if (ui.nav) ui.nav.actionBusy = saving;
	});

	$effect(() => {
		if (!appState.loading && appState.role && !appState.canEdit) void goto(backPath);
	});

	$effect(() => {
		const current = appState.activeProfileId;
		if (!profileIdAtStart) {
			profileIdAtStart = current;
			return;
		}
		if (current && current !== profileIdAtStart) void goto(backPath);
	});

	function save() {
		if (saving || !profileIdAtStart) return;
		const day = dateOnly(date);
		error = null;
		saving = true;
		try {
			addConcernEntry(db, profileIdAtStart, {
				concern_id: concernId,
				occurred_on: day,
				severity: clampSeverity(severity),
				note
			});
			void goto(backPath);
		} catch (cause) {
			console.error('Could not save the entry', cause);
			error = 'Could not save. Try again.';
			showFailure('Could not save. Try again.');
			saving = false;
		}
	}

	function onSubmit(event: SubmitEvent) {
		event.preventDefault();
		save();
	}
</script>

{#if !concern}
	<div class="space-y-2 px-4" role="status" aria-label="Loading">
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else}
	<form class="px-4 pb-6 space-y-3" onsubmit={onSubmit}>
		<div class="px-1">
			<p class="text-[13px] mt-muted">{concern.title}</p>
		</div>

		<section class="rounded-2xl bg-white dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.07] px-4 py-3">
			<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
				Severity now
			</span>
			<div class="mt-2">
				<SeverityPicker bind:value={severity} />
			</div>
		</section>

		<section class="rounded-2xl bg-white dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.07] divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<Field label="A line" bind:value={note} placeholder="Worse after walking." />
			<Field label="Date" type="date" bind:value={date} hint="Optional." />
		</section>

		{#if error}
			<p class="px-1 text-[13px] text-[#c2564b]" role="alert">{error}</p>
		{/if}

		<p class="px-1 text-[12px] mt-muted flex items-center gap-1.5">
			<Icon name="note" size={13} /> Entries are kept. You cannot edit or delete one.
		</p>
	</form>
{/if}
