<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import { page } from '$app/stores';
	import Field from '$lib/components/Field.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import SeverityPicker from '$lib/components/SeverityPicker.svelte';
	import TagField from '$lib/components/TagField.svelte';
	import { clampSeverity, currentSeverity } from '$lib/concerns.ts';
	import { addConcernEntry } from '$lib/data/concerns.ts';
	import { dateInputValue, dateOnly, minutesOfInput, timeInputValue } from '$lib/dates.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { showFailure } from '$lib/stores/toast.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { startOnEdit, unsaved } from '$lib/stores/unsaved.svelte.ts';
	import { getDb } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	/** One quick screen: severity, a line, the date and the time. Save sits in the top bar. */
	let { concernId }: { concernId: string } = $props();

	const db = getDb();
	/** The Home row opens this form too, and back then means Home. */
	const backPath = $derived(
		$page.url.searchParams.get('from') === 'home' ? '/' : `/concerns/${concernId}`
	);

	const concerns = $derived(profileData.concerns);
	const entries = $derived(profileData.concernEntries);

	const concern = $derived(concerns.find((row) => row.id === concernId) ?? null);
	const story = $derived(entries.filter((row) => row.concern_id === concernId));
	// Every tag on an entry in this profile, for the suggestions under the field.
	const usedTags = $derived(entries.flatMap((row) => row.tags ?? []));

	let severity = $state(3);
	let note = $state('');
	let tags = $state<string[]>([]);
	let date = $state(dateInputValue(new Date()));
	let time = $state(timeInputValue(new Date()));
	let ready = $state(false);
	let error = $state<string | null>(null);
	let saving = $state(false);
	let profileIdAtStart: string | null = appState.activeProfileId;

	const snapshot = () => JSON.stringify([severity, note, date, time, tags]);
	let opening = $state<string | null>(null);
	const dirty = $derived(opening !== null && snapshot() !== opening);

	function startEditing() {
		if (opening === null) opening = snapshot();
	}

	onMount(() =>
		ui.set({
			title: strings.concerns.addEntry,
			back: backPath,
			actionLabel: strings.concerns.save,
			action: save,
			hideTabs: true
		})
	);

	// Start on the severity shown today.
	$effect(() => {
		if (ready || !concern || !profileData.loaded) return;
		severity = clampSeverity(currentSeverity(concern, story));
		ready = true;
	});

	onMount(() => () => unsaved.reset());

	$effect(() => unsaved.mark(dirty));

	// The sheet's Save runs this form's own save, and closes on a refused one.
	onMount(() =>
		unsaved.offerSave(async () => {
			await save();
			return !unsaved.dirty;
		})
	);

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

	async function save() {
		if (saving || !profileIdAtStart) return;
		const day = dateOnly(date);
		// The time belongs to a day: with the date cleared, it is left out.
		const at = day ? minutesOfInput(time) : null;
		error = null;
		saving = true;
		try {
			addConcernEntry(db, profileIdAtStart, {
				concern_id: concernId,
				occurred_on: day,
				occurred_time: at,
				severity: clampSeverity(severity),
				note,
				tags
			});
			await unsaved.saved();
			// The form leaves no step behind: one back leaves the whole flow.
			void goto(backPath, { replaceState: true });
		} catch (cause) {
			console.error('Could not save the entry', cause);
			error = strings.concerns.errorSave;
			showFailure(strings.concerns.errorSave);
			saving = false;
		}
	}

	function onSubmit(event: SubmitEvent) {
		event.preventDefault();
		save();
	}
</script>

{#if !concern}
	<div class="space-y-2 px-4" role="status" aria-label={strings.concerns.loading}>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else}
	<form class="px-4 pb-6 space-y-3" onsubmit={onSubmit} use:startOnEdit={startEditing}>
		<div class="px-1">
			<p class="text-[13px] mt-muted">{concern.title}</p>
		</div>

		<section class="rounded-2xl bg-white dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.07] px-4 py-3">
			<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
				{strings.concerns.severityNow}
			</span>
			<div class="mt-2">
				<SeverityPicker bind:value={severity} />
			</div>
		</section>

		<section class="rounded-2xl bg-white dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.07] divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<Field
				label={strings.concerns.entryNote}
				bind:value={note}
				placeholder={strings.concerns.entryNotePlaceholder}
			/>
			<Field
				label={strings.concerns.entryDate}
				type="date"
				bind:value={date}
				hint={strings.concerns.optional}
			/>
			<Field label={strings.concerns.entryTime} type="time" bind:value={time} />
		</section>

		<section class="rounded-2xl bg-white dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.07]">
			<TagField bind:tags used={usedTags} />
		</section>

		{#if error}
			<p class="px-1 text-[13px] text-[#c2564b]" role="alert">{error}</p>
		{/if}

		<p class="px-1 text-[12px] mt-muted flex items-center gap-1.5">
			<Icon name="note" size={13} /> {strings.concerns.entryHint}
		</p>
	</form>
{/if}
