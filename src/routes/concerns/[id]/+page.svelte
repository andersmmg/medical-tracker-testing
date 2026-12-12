<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import { page } from '$app/stores';
	import ActionRow from '$lib/components/ActionRow.svelte';
	import DeleteSheet from '$lib/components/DeleteSheet.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Saved from '$lib/components/Saved.svelte';
	import ShowMore, { STEP } from '$lib/components/ShowMore.svelte';
	import { CARD_CLASS, ROW_CLASS } from '$lib/components/ui.ts';
	import {
		CONCERN_STATUSES,
		currentSeverity,
		entryDate,
		entryMinutes,
		isQuiet,
		latestEntry,
		severityWord
	} from '$lib/concerns.ts';
	import {
		deleteConcern,
		deleteConcernEntry,
		ensureDefaultCategories,
		setConcernStatus
	} from '$lib/data/concerns.ts';
	import { restoreConcern, restoreConcernEntry } from '$lib/data/restore.ts';
	import { offerUndo } from '$lib/deletes.ts';
	import { formatDate, formatDateMaybe, formatMinutes } from '$lib/dates.ts';
	import { newestFirst } from '$lib/history.ts';
	import type { ConcernEntry, ConcernStatus } from '$lib/jazz.generated.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { toast } from '$lib/stores/toast.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { getDb } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	const db = getDb();
	const id = $derived($page.params.id);
	let profileIdAtStart: string | null = appState.activeProfileId;

	const concerns = $derived(profileData.concerns);
	const categories = $derived(profileData.concernCategories);
	const entries = $derived(profileData.concernEntries);
	const doctors = $derived(profileData.doctors);
	const concernDoctors = $derived(profileData.concernDoctors);
	const appointments = $derived(profileData.appointments);
	const discussedRows = $derived(profileData.visitConcerns);

	const concern = $derived(concerns.find((row) => row.id === id) ?? null);
	const category = $derived(categories.find((row) => row.id === concern?.category_id) ?? null);
	const story = $derived(
		entries
			.filter((row) => row.concern_id === id)
			.slice()
			.sort(newestFirst<ConcernEntry>((row) => row.occurred_on, entryMinutes))
	);
	const severity = $derived(concern ? currentSeverity(concern, story) : 0);
	// Worked out from the rows every time, so a new entry or a new status ends it.
	const quiet = $derived(concern ? isQuiet(concern, story) : false);
	const taggedDoctors = $derived(
		concernDoctors
			.filter((tag) => tag.concern_id === id)
			.map((tag) => doctors.find((doctor) => doctor.id === tag.doctor_id))
			.filter((doctor) => doctor !== undefined)
	);
	const firstEntry = $derived(story.length > 0 ? story[story.length - 1] : null);
	// Five rows at a time, newest first. The rest stay one tap away.
	let shownEntries = $state(STEP);
	const visibleStory = $derived(story.slice(0, shownEntries));
	const hiddenEntries = $derived(story.length - visibleStory.length);
	/** Visits where this concern came up, newest first. */
	const discussedVisits = $derived.by(() => {
		const ids = new Set(
			discussedRows
				.filter((row) => row.concern_id === id)
				.map((row) => row.appointment_id)
		);
		return appointments
			.filter((visit) => ids.has(visit.id))
			.slice()
			.sort((a, b) => b.starts_at.getTime() - a.starts_at.getTime());
	});

	function visitDoctor(doctorId: string): string {
		return doctors.find((doctor) => doctor.id === doctorId)?.name ?? strings.concerns.doctorFallback;
	}

	let saved = $state<'idle' | 'saving' | 'saved' | 'error'>('idle');
	let confirming = $state(false);
	let removingEntry = $state<ConcernEntry | null>(null);
	let entryOpen = $state(false);

	$effect(() => {
		if (!appState.canEdit || !appState.activeProfileId) return;
		if (!profileData.loaded) return;
		if (categories.length === 0) ensureDefaultCategories(db, appState.activeProfileId);
	});

	function openEdit() {
		void goto(`/concerns/${id}/edit`, { replaceState: true });
	}

	onMount(() => ui.set({ title: strings.concerns.concernTitle, back: '/concerns' }));

	$effect(() => {
		if (!ui.nav) return;
		ui.nav.title = concern?.title ?? strings.concerns.concernTitle;
		const canEdit = appState.canEdit;
		ui.nav.actionLabel = canEdit ? strings.concerns.edit : undefined;
		ui.nav.action = canEdit ? openEdit : undefined;
	});

	$effect(() => {
		const current = appState.activeProfileId;
		if (!profileIdAtStart) {
			profileIdAtStart = current;
			return;
		}
		if (current && current !== profileIdAtStart) void goto('/concerns');
	});

	function changeStatus(status: ConcernStatus) {
		if (!concern || concern.status === status) return;
		try {
			setConcernStatus(db, concern.id, status);
			saved = 'saved';
		} catch (cause) {
			console.error('Could not change the concern status', cause);
			saved = 'error';
			toast.show(strings.concerns.errorStatus);
		}
	}

	function severityText(value: number): string {
		return strings.concerns.severityText(value, severityWord(value));
	}

	/** The day, with the time of day next to it when there is one. */
	function entryWhen(entry: ConcernEntry): string {
		const minutes = entryMinutes(entry);
		return strings.concerns.dayAndTime(
			formatDateMaybe(entryDate(entry)),
			minutes === null ? '' : formatMinutes(minutes)
		);
	}

	function removeConcern() {
		if (!concern) return;
		const row = { ...concern };
		try {
			deleteConcern(db, concern.id);
			confirming = false;
			offerUndo(strings.concerns.deleted, () => restoreConcern(db, row), 'concern');
			void goto('/concerns');
		} catch (cause) {
			console.error('Could not delete the concern', cause);
			confirming = false;
			toast.show(strings.concerns.errorSave);
		}
	}

	function requestRemoveEntry(entry: ConcernEntry) {
		if (!appState.canEdit) return;
		removingEntry = entry;
		entryOpen = true;
	}

	function confirmRemoveEntry() {
		const entry = removingEntry;
		if (!entry) return;
		const row = { ...entry };
		try {
			deleteConcernEntry(db, row.id);
			removingEntry = null;
			entryOpen = false;
			offerUndo(strings.concerns.entryDeleted, () => restoreConcernEntry(db, row), 'concernEntry');
		} catch (cause) {
			console.error('Could not delete the entry', cause);
			toast.show(strings.concerns.errorSave);
		}
	}
</script>

{#if !profileData.loaded}
	<div class="space-y-2 px-3" role="status" aria-label={strings.concerns.loading}>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else if !concern}
	<EmptyState
		icon="concerns"
		title={strings.concerns.concernNotFound}
		text={strings.concerns.concernNotFoundText}
	/>
{:else}
	<div class="px-3 space-y-3">
		{#if quiet}
			<section
				class="rounded-2xl border border-[#b07d18]/25 bg-[#fdf6e7] p-4 dark:border-[#e0b25a]/25 dark:bg-[#e0b25a]/[0.08]"
			>
				<div class="flex items-start gap-2.5">
					<span class="mt-0.5 shrink-0 text-[#b07d18] dark:text-[#e0b25a]">
						<Icon name="alert" size={18} />
					</span>
					<div class="min-w-0 flex-1">
						<p class="text-[14px] font-medium text-black dark:text-white">
							{strings.concerns.quietTitle}
						</p>
						<p class="mt-1 text-[13px] leading-relaxed text-black/65 dark:text-white/70">
							{strings.concerns.quietBody}
						</p>
					</div>
				</div>
				{#if appState.canEdit}
					<div class="mt-3 flex flex-wrap gap-2">
						<button
							type="button"
							class="inline-flex min-h-11 items-center rounded-full border border-black/[0.1] bg-white px-3.5 text-[13px] font-medium text-black/75 active:bg-black/[0.03] dark:border-white/[0.14] dark:bg-white/[0.06] dark:text-white/80 dark:active:bg-white/[0.1]"
							onclick={() => changeStatus('watching')}
						>
							{strings.concerns.quietWatching}
						</button>
						<button
							type="button"
							class="inline-flex min-h-11 items-center rounded-full border border-black/[0.1] bg-white px-3.5 text-[13px] font-medium text-black/75 active:bg-black/[0.03] dark:border-white/[0.14] dark:bg-white/[0.06] dark:text-white/80 dark:active:bg-white/[0.1]"
							onclick={() => changeStatus('resolved')}
						>
							{strings.concerns.quietResolved}
						</button>
						<button
							type="button"
							class="inline-flex min-h-11 items-center rounded-full bg-accent-fill px-3.5 text-[13px] font-medium text-white active:brightness-95"
							onclick={() => goto(`/concerns/${id}/entries/new`)}
						>
							{strings.concerns.quietEntry}
						</button>
					</div>
				{/if}
			</section>
		{/if}

		<section class="{CARD_CLASS} p-4">
			<div class="flex items-start justify-between gap-3">
				<div class="min-w-0">
					<h1 class="text-[22px] leading-tight font-semibold tracking-tight text-black dark:text-white">
						{concern.title}
					</h1>
					{#if category}
						<p class="mt-1 inline-flex items-center gap-1.5 text-[13px] mt-muted">
							<span class="w-2 h-2 rounded-full" style="background-color: {category.colour}"></span>
							{category.name}
						</p>
					{/if}
				</div>
				<Saved state={saved} />
			</div>

			<div class="mt-4 flex items-end gap-2">
				<span class="text-[34px] leading-none font-semibold text-black dark:text-white">{severity}</span>
				<span class="pb-1 text-[14px] mt-muted">{severityWord(severity)}</span>
				<span class="pb-1 text-[12px] mt-muted">{strings.concerns.now}</span>
			</div>

			{#if concern.notes}
				<p class="mt-3 text-[14px] leading-relaxed text-black/75 dark:text-white/80 whitespace-pre-line">
					{concern.notes}
				</p>
			{/if}

			{#if concern.started_on}
				<p class="mt-3 text-[12px] mt-muted">
					{strings.concerns.startedLine(
						formatDate(concern.started_on),
						firstEntry ? formatDateMaybe(entryDate(firstEntry)) : undefined
					)}
				</p>
			{/if}

		</section>

		{#if appState.canEdit}
			<section class="{CARD_CLASS} px-3.5 py-3">
				<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.concerns.status}
				</span>
				<div class="mt-2 grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
					{#each CONCERN_STATUSES as option (option.value)}
						<button
							class="h-9 rounded-lg text-[13px] font-medium transition-colors {concern.status ===
							option.value
								? 'bg-white dark:bg-white/[0.16] text-black dark:text-white shadow-sm active:bg-black/[0.04] dark:active:bg-white/[0.22]'
								: 'text-black/55 dark:text-white/60 active:bg-black/[0.04] dark:active:bg-white/[0.08]'}"
							aria-pressed={concern.status === option.value}
							onclick={() => changeStatus(option.value)}
						>
							{option.label}
						</button>
					{/each}
				</div>
			</section>
		{:else}
			<p class="px-1 text-[13px] mt-muted">
				{strings.concerns.statusLabel(
					CONCERN_STATUSES.find((option) => option.value === concern.status)?.label ?? ''
				)}
			</p>
		{/if}

		{#if taggedDoctors.length > 0}
			<div>
				<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.concerns.doctors}
				</p>
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#each taggedDoctors as doctor (doctor.id)}
						<button type="button" onclick={() => goto(`/doctors/${doctor.id}`)} class={ROW_CLASS}>
							<span
								class="w-8 h-8 rounded-full shrink-0 bg-accent/10 dark:bg-accent/[0.14] text-accent flex items-center justify-center text-[13px] font-semibold"
							>
								{doctor.name.charAt(0).toUpperCase()}
							</span>
							<span class="min-w-0 flex-1">
								<span class="block text-[14px] font-medium text-black dark:text-white truncate">
									{doctor.name}
								</span>
								{#if doctor.specialty}
									<span class="block text-[12px] mt-muted truncate">{doctor.specialty}</span>
								{/if}
							</span>
							<span class="text-icon-disabled"><Icon name="chevron-right" size={17} /></span>
						</button>
					{/each}
				</div>
			</div>
		{/if}

		<div>
			<div class="flex items-center justify-between px-1 pb-2">
				<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.concerns.entries}
				</p>
				<p class="text-[12px] mt-muted">{strings.concerns.entryCount(story.length)}</p>
			</div>

			{#if story.length === 0}
				<p class="px-1 pb-2 text-[13px] mt-muted">{strings.concerns.noEntriesYetAdd}</p>
			{:else}
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#each visibleStory as entry (entry.id)}
						<div class="px-3.5 py-3 flex gap-3">
							<div class="shrink-0 w-9 h-9 rounded-full bg-black/[0.05] dark:bg-white/[0.08] flex items-center justify-center">
								<span class="text-[14px] font-semibold text-black dark:text-white">{entry.severity}</span>
							</div>
							<div class="min-w-0 flex-1">
								<div class="flex items-baseline justify-between gap-2">
									<p class="min-w-0 truncate text-[14px] font-medium text-black dark:text-white">
										{severityWord(entry.severity)}
									</p>
									<span class="flex shrink-0 items-center gap-1">
										<p class="text-[12px] mt-muted shrink-0 whitespace-nowrap">{entryWhen(entry)}</p>
										{#if appState.canEdit}
											<button
												type="button"
												class="-my-2.5 -mr-2 flex h-11 w-11 items-center justify-center rounded-full text-icon-muted active:bg-black/[0.05] dark:active:bg-white/[0.08]"
												aria-label={strings.concerns.deleteEntryAria(entryWhen(entry))}
												onclick={() => requestRemoveEntry(entry)}
											>
												<Icon name="trash" size={16} />
											</button>
										{/if}
									</span>
								</div>
								{#if entry.note}
									<p class="text-[13px] mt-muted whitespace-pre-line">{entry.note}</p>
								{/if}
								{#if entry.tags.length > 0}
									<div class="mt-1.5 flex flex-wrap gap-1">
										{#each entry.tags as tag (tag)}
											<span
												class="max-w-[9rem] truncate rounded-full bg-black/[0.05] px-2 py-0.5 text-[11px] font-medium text-black/60 dark:bg-white/[0.09] dark:text-white/65"
											>
												{tag}
											</span>
										{/each}
									</div>
								{/if}
								{#if latestEntry(story)?.id === entry.id}
									<p class="text-[11px] text-accent">{strings.concerns.latest}</p>
								{/if}
							</div>
						</div>
					{/each}
				</div>
				{#if hiddenEntries > 0}
					<ShowMore hidden={hiddenEntries} onclick={() => (shownEntries += STEP)} />
				{/if}
			{/if}
		</div>

		{#if discussedVisits.length > 0}
			<div>
				<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.concerns.discussedAt}
				</p>
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#each discussedVisits as visit (visit.id)}
						<button type="button" onclick={() => goto(`/visits/${visit.id}`)} class={ROW_CLASS}>
							<span class="min-w-0 flex-1">
								<span class="block text-[14px] font-medium text-black dark:text-white truncate">
									{strings.common.visitLine(formatDate(visit.starts_at), visit.reason)}
								</span>
								<span class="block text-[12px] mt-muted truncate">
									{visitDoctor(visit.doctor_id)}
								</span>
							</span>
							<span class="text-icon-disabled shrink-0">
								<Icon name="chevron-right" size={17} />
							</span>
						</button>
					{/each}
				</div>
			</div>
		{/if}

		{#if appState.canEdit}
			<div class="space-y-2">
				<button type="button"
					onclick={() => goto(`/concerns/${concern.id}/entries/new`)}
					class="flex items-center justify-center gap-2 w-full h-14 rounded-2xl bg-accent-fill text-white text-[16px] font-medium active:brightness-95"
				>
					<Icon name="plus" size={20} /> {strings.concerns.addEntry}
				</button>
				<div class={CARD_CLASS}>
					<ActionRow
						icon="trash"
						tone="danger"
						label={strings.concerns.deleteConcern}
						onclick={() => (confirming = true)}
					/>
				</div>
			</div>
		{/if}
	</div>

	<DeleteSheet
		bind:open={confirming}
		title={strings.concerns.deleteTitle}
		name={concern.title}
		body={strings.concerns.deleteBody}
		confirmLabel={strings.nav.delete}
		tier="concern"
		onConfirm={removeConcern}
	/>

	<DeleteSheet
		bind:open={entryOpen}
		title={strings.concerns.deleteEntryTitle}
		name={removingEntry ? entryWhen(removingEntry) : ''}
		confirmLabel={strings.nav.delete}
		tier="concernEntry"
		onConfirm={confirmRemoveEntry}
	/>
{/if}
