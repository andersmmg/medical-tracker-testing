<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import { page } from '$app/stores';
	import ActionRow from '$lib/components/ActionRow.svelte';
	import DeleteSheet from '$lib/components/DeleteSheet.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import MedLook from '$lib/components/MedLook.svelte';
	import Saved from '$lib/components/Saved.svelte';
	import ShowMore, { STEP } from '$lib/components/ShowMore.svelte';
	import { CARD_CLASS, ROW_CLASS, SEGMENT_GROUP_CLASS, segmentClass } from '$lib/components/ui.ts';
	import { isOpen } from '$lib/concerns.ts';
	import { hasLook } from '$lib/med-look.ts';
	import { deleteAppointment, setAppointmentStatus } from '$lib/data/appointments.ts';
	import { restoreAppointment, restoreVisitItem } from '$lib/data/restore.ts';
	import { offerUndo } from '$lib/deletes.ts';
	import {
		addVisitConcern,
		addVisitItem,
		removeVisitConcern,
		removeVisitItem
	} from '$lib/data/visits.ts';
	import {
		formatDate,
		formatDateLong,
		formatTime,
		isVisitPassed,
		VISIT_KIND_LABELS,
		VISIT_STATUS_LABELS
	} from '$lib/dates.ts';
	import { newestFirst } from '$lib/history.ts';
	import type { AppointmentStatus, VisitItem } from '$lib/jazz.generated.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { toast } from '$lib/stores/toast.svelte.ts';
	import { clock } from '$lib/stores/clock.svelte.ts';
	import { CHANGE_KIND_LABELS, isCurrent } from '$lib/medications.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { getDb } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	const db = getDb();
	const id = $derived($page.params.id);
	let profileIdAtStart: string | null = appState.activeProfileId;

	const appointments = $derived(profileData.appointments);
	const doctors = $derived(profileData.doctors);
	const medChanges = $derived(profileData.medicationChanges);
	const medications = $derived(profileData.medications);
	const concerns = $derived(profileData.concerns);
	const concernTags = $derived(profileData.concernDoctors);
	const items = $derived(profileData.visitItems);
	const discussed = $derived(profileData.visitConcerns);

	const visit = $derived(appointments.find((row) => row.id === id) ?? null);
	// Started, but still marked upcoming: the status is now a job for the person.
	const awaitingUpdate = $derived(
		!!visit && visit.status === 'upcoming' && isVisitPassed(visit.starts_at, clock.now)
	);
	const doctor = $derived(doctors.find((row) => row.id === visit?.doctor_id) ?? null);
	const visitChanges = $derived(
		medChanges
			.filter((row) => row.appointment_id === id)
			.slice()
			.sort(newestFirst((row) => row.occurred_on))
	);

	// Five changes at a time, newest first. The rest stay one tap away.
	let shownChanges = $state(STEP);
	const visibleChanges = $derived(visitChanges.slice(0, shownChanges));
	const hiddenChanges = $derived(visitChanges.length - visibleChanges.length);

	/** What this visit has marked to raise. */
	const bringUps = $derived.by(() => {
		const rows = items.filter((item) => item.appointment_id === id);
		const concernsHere = rows.filter((item) => item.kind === 'concern');
		const medsHere = rows.filter((item) => item.kind === 'medication');
		return [...concernsHere, ...medsHere];
	});
	const concernIds = $derived(
		new Set(bringUps.map((item) => item.concern_id).filter((value) => !!value))
	);
	const medicationIds = $derived(
		new Set(bringUps.map((item) => item.medication_id).filter((value) => !!value))
	);

	/** Open concerns tagged to this visit's doctor. */
	const doctorConcerns = $derived.by(() => {
		if (!doctor) return [];
		const tagged = new Set(
			concernTags
				.filter((tag) => tag.doctor_id === doctor.id)
				.map((tag) => tag.concern_id)
		);
		return concerns
			.filter((concern) => tagged.has(concern.id) && isOpen(concern))
			.slice()
			.sort((a, b) => a.title.localeCompare(b.title));
	});

	const currentMedications = $derived(
		medications
			.filter((med) => isCurrent(med))
			.slice()
			.sort((a, b) => a.name.localeCompare(b.name))
	);

	const discussedHere = $derived(
		discussed.filter((row) => row.appointment_id === id)
	);
	const discussedIds = $derived(new Set(discussedHere.map((row) => row.concern_id)));
	const allConcerns = $derived(
		concerns
			.slice()
			.sort((a, b) => {
				if (isOpen(a) !== isOpen(b)) return isOpen(a) ? -1 : 1;
				return a.title.localeCompare(b.title);
			})
	);

	function medName(medId: string): string {
		return medications.find((med) => med.id === medId)?.name ?? strings.visits.medicationFallback;
	}

	function itemLabel(item: (typeof bringUps)[number]): string {
		if (item.kind === 'concern') {
			return (
				concerns.find((concern) => concern.id === item.concern_id)?.title ??
				strings.visits.concernFallback
			);
		}
		const med = medications.find((row) => row.id === item.medication_id);
		return med
			? `${med.name}${med.strength ? ` ${med.strength}` : ''}`
			: strings.visits.medicationFallback;
	}

	let saved = $state<'idle' | 'saving' | 'saved' | 'error'>('idle');
	let confirming = $state(false);
	let removingItem = $state<VisitItem | null>(null);
	let itemOpen = $state(false);

	const statuses = [
		{ value: 'upcoming', label: VISIT_STATUS_LABELS.upcoming },
		{ value: 'done', label: VISIT_STATUS_LABELS.done },
		{ value: 'cancelled', label: VISIT_STATUS_LABELS.cancelled },
		{ value: 'no_show', label: VISIT_STATUS_LABELS.no_show }
	] as const;

	function openEdit() {
		void goto(`/visits/${id}/edit`, { replaceState: true });
	}

	onMount(() => ui.set({ title: strings.visits.title, back: '/visits' }));

	$effect(() => {
		if (!ui.nav) return;
		ui.nav.title = visit ? formatDate(visit.starts_at) : strings.visits.title;
		const canEdit = appState.canEdit;
		ui.nav.actionLabel = canEdit ? strings.visits.edit : undefined;
		ui.nav.action = canEdit ? openEdit : undefined;
	});

	// A profile switch leaves this record behind.
	$effect(() => {
		const current = appState.activeProfileId;
		if (!profileIdAtStart) {
			profileIdAtStart = current;
			return;
		}
		if (current && current !== profileIdAtStart) void goto('/visits');
	});

	function changeStatus(status: AppointmentStatus) {
		if (!visit || visit.status === status) return;
		try {
			setAppointmentStatus(db, visit.id, status);
			saved = 'saved';
		} catch (cause) {
			console.error('Could not change the visit status', cause);
			saved = 'error';
			toast.show(strings.visits.couldNotChangeStatus);
		}
	}

	function remove() {
		if (!visit) return;
		const row = { ...visit };
		try {
			deleteAppointment(db, visit.id);
			confirming = false;
			offerUndo(strings.visits.deleted, () => restoreAppointment(db, row), 'visit');
			void goto('/visits');
		} catch (cause) {
			console.error('Could not delete the visit', cause);
			confirming = false;
			toast.show(strings.visits.couldNotDelete);
		}
	}

	function requestRemoveItem(item: VisitItem) {
		if (!appState.canEdit) return;
		removingItem = item;
		itemOpen = true;
	}

	function confirmRemoveItem() {
		const item = removingItem;
		if (!item) return;
		const row = { ...item };
		try {
			removeVisitItem(db, row.id);
			removingItem = null;
			itemOpen = false;
			saved = 'saved';
			offerUndo(strings.visits.itemRemoved, () => restoreVisitItem(db, row), 'visitItem');
		} catch (cause) {
			console.error('Could not remove the item', cause);
			toast.show(strings.errors.save);
		}
	}

	function toggleConcernItem(concernId: string) {
		if (!visit) return;
		const existing = bringUps.find(
			(item) => item.kind === 'concern' && item.concern_id === concernId
		);
		if (existing) {
			requestRemoveItem(existing);
			return;
		}
		addVisitItem(db, visit.profile_id, {
			appointment_id: visit.id,
			kind: 'concern',
			concern_id: concernId
		});
		saved = 'saved';
	}

	function toggleMedicationItem(medicationId: string) {
		if (!visit) return;
		const existing = bringUps.find(
			(item) => item.kind === 'medication' && item.medication_id === medicationId
		);
		if (existing) {
			requestRemoveItem(existing);
			return;
		}
		addVisitItem(db, visit.profile_id, {
			appointment_id: visit.id,
			kind: 'medication',
			medication_id: medicationId
		});
		saved = 'saved';
	}

	function toggleDiscussed(concernId: string) {
		if (!visit) return;
		const existing = discussedHere.find((row) => row.concern_id === concernId);
		if (existing) {
			removeVisitConcern(db, existing.id);
		} else {
			addVisitConcern(db, visit.profile_id, concernId, visit.id);
		}
		saved = 'saved';
	}
</script>

{#if !profileData.loaded}
	<div class="space-y-2 px-3" role="status" aria-label={strings.visits.loadingLabel}>
		<div class="mt-skel h-16 rounded-2xl"></div>
		<div class="mt-skel h-16 rounded-2xl"></div>
		<div class="mt-skel h-16 rounded-2xl"></div>
	</div>
{:else if !visit}
	<EmptyState
		icon="visits"
		title={strings.visits.emptyVisitMissingTitle}
		text={strings.visits.emptyVisitMissing}
	/>
{:else}
	<div class="px-3 space-y-3">
		<section class="{CARD_CLASS} p-4">
			<div class="flex items-start justify-between gap-3">
				<div class="min-w-0">
					<span
						class="inline-flex items-center rounded-lg px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.09em] {awaitingUpdate
							? 'bg-accent/10 text-accent dark:bg-accent/[0.14]'
							: 'bg-black/[0.045] mt-muted dark:bg-white/[0.07]'}"
					>
						{awaitingUpdate ? strings.visits.statusWaiting : VISIT_STATUS_LABELS[visit.status]}
					</span>
					<h1
						class="mt-1 text-[22px] leading-tight font-semibold tracking-tight text-black dark:text-white"
					>
						{formatDateLong(visit.starts_at)}
					</h1>
					<p class="mt-0.5 text-[15px] text-black/70 dark:text-white/75">
						{formatTime(visit.starts_at)}
						{#if visit.duration_minutes}
							· {strings.visits.minutes(visit.duration_minutes)}
						{/if}
						· {VISIT_KIND_LABELS[visit.kind]}
					</p>
				</div>
				<Saved state={saved} />
			</div>

			{#if doctor}
				<button type="button"
					onclick={() => goto(`/doctors/${doctor.id}`)}
					class="mt-4 flex max-w-full items-center gap-2.5 rounded-xl bg-black/[0.035] px-3 py-2.5 dark:bg-white/[0.06]"
				>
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
			{/if}
			{#if visit.reason}
				<div
					class="mt-3 flex items-start gap-2.5 rounded-xl bg-black/[0.035] px-3 py-2.5 dark:bg-white/[0.06]"
				>
					<span class="mt-px shrink-0 text-icon-muted"><Icon name="note" size={16} /></span>
					<span class="min-w-0 flex-1 text-[14px] leading-snug text-black dark:text-white"
						>{visit.reason}</span
					>
				</div>
			{/if}
				</section>

		{#if visit.status === 'upcoming' || bringUps.length > 0}
			<section>
				<div class="flex items-center justify-between px-1 pb-2">
					<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						{strings.visits.bringThisUp}
					</p>
					{#if bringUps.length > 0}
						<p class="text-[12px] mt-muted">
							{strings.visits.itemCount(bringUps.length)}
						</p>
					{/if}
				</div>

				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#if bringUps.length === 0}
						<p class="px-3.5 py-2.5 text-[13px] mt-muted">
							{strings.visits.emptyNotMarked}
						</p>
					{:else}
						{#each bringUps as item (item.id)}
							<div class="flex min-h-11 items-center gap-2.5 px-3.5 py-1">
								<span class="shrink-0 text-icon-muted">
									<Icon name={item.kind === 'concern' ? 'concerns' : 'meds'} size={16} />
								</span>
								<span class="min-w-0 flex-1 truncate text-[14px] text-black dark:text-white">
									{itemLabel(item)}
								</span>
								{#if appState.canEdit}
									<button
										class="-mr-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-icon-muted active:bg-black/[0.05] dark:active:bg-white/[0.08]"
										aria-label={strings.visits.removeFromList(itemLabel(item))}
										onclick={() => requestRemoveItem(item)}
									>
										<Icon name="close" size={15} />
									</button>
								{/if}
							</div>
						{/each}
					{/if}
				</div>

				{#if appState.canEdit && visit.status === 'upcoming'}
					<div class="mt-3 space-y-3">
						<div>
							<p class="px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
								{doctor
									? strings.visits.openConcernsWith(doctor.name)
									: strings.visits.openConcerns}
							</p>
							{#if doctorConcerns.length === 0}
								<p class="px-1 text-[13px] mt-muted">
									{doctor
										? strings.visits.emptyNoDoctorConcerns
										: strings.visits.noDoctorOnVisit}
								</p>
							{:else}
								<div class="flex flex-wrap gap-2">
									{#each doctorConcerns as concern (concern.id)}
										<button
											class="inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors {concernIds.has(
												concern.id
											)
												? 'border-accent bg-accent/10 text-accent dark:border-accent/40'
												: 'border-black/[0.1] text-black/70 dark:border-white/[0.14] dark:text-white/75'}"
											aria-pressed={concernIds.has(concern.id)}
											onclick={() => toggleConcernItem(concern.id)}
										>
											{#if concernIds.has(concern.id)}<Icon name="check" size={14} />{/if}
											{concern.title}
										</button>
									{/each}
								</div>
							{/if}
						</div>

						<div>
							<p class="px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
								{strings.visits.currentMedications}
							</p>
							{#if currentMedications.length === 0}
								<p class="px-1 text-[13px] mt-muted">{strings.visits.emptyNoCurrentMeds}</p>
							{:else}
								<div class="flex flex-wrap gap-2">
									{#each currentMedications as med (med.id)}
										<button
											class="inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors {medicationIds.has(
												med.id
											)
												? 'border-accent bg-accent/10 text-accent dark:border-accent/40'
												: 'border-black/[0.1] text-black/70 dark:border-white/[0.14] dark:text-white/75'}"
											aria-pressed={medicationIds.has(med.id)}
											onclick={() => toggleMedicationItem(med.id)}
										>
											{#if medicationIds.has(med.id)}<Icon name="check" size={14} />{/if}
											{#if hasLook(med)}<MedLook shape={med.look_shape} colour={med.look_color} size={13} />{/if}
											{med.name}{med.strength ? ` ${med.strength}` : ''}
										</button>
									{/each}
								</div>
							{/if}
						</div>
					</div>
				{/if}
			</section>
		{/if}

		<div>
			<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
				{strings.visits.status}
			</p>
			<div class="grid grid-cols-2 {SEGMENT_GROUP_CLASS}">
				{#if appState.canEdit}
					{#each statuses as option (option.value)}
						<button
							type="button"
							class={segmentClass(visit.status === option.value, 'h-11')}
							aria-pressed={visit.status === option.value}
							onclick={() => changeStatus(option.value)}
						>
							{option.label}
						</button>
					{/each}
				{:else}
					{#each statuses as option (option.value)}
						<span
							class={segmentClass(
								visit.status === option.value,
								'flex h-11 items-center justify-center'
							)}
							aria-current={visit.status === option.value ? 'true' : undefined}
						>
							{option.label}
						</span>
					{/each}
				{/if}
			</div>
		</div>

		<div>
			<div class="flex items-center justify-between px-1 pb-2">
				<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.visits.concernsDiscussed}
				</p>
				{#if discussedHere.length > 0}
					<p class="text-[12px] mt-muted">{discussedHere.length}</p>
				{/if}
			</div>

			{#if appState.canEdit}
				{#if allConcerns.length === 0}
					<p class="px-1 text-[13px] mt-muted">{strings.visits.emptyNoConcerns}</p>
				{:else}
					<div class="flex flex-wrap gap-2">
						{#each allConcerns as concern (concern.id)}
							<button
								class="inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors {discussedIds.has(
									concern.id
								)
									? 'border-accent bg-accent/10 text-accent dark:border-accent/40'
									: 'border-black/[0.1] text-black/70 dark:border-white/[0.14] dark:text-white/75'}"
								aria-pressed={discussedIds.has(concern.id)}
								onclick={() => toggleDiscussed(concern.id)}
							>
								{#if discussedIds.has(concern.id)}<Icon name="check" size={14} />{/if}
								{concern.title}
							</button>
						{/each}
					</div>
					<p class="mt-2 px-1 text-[11px] mt-muted">
						{strings.visits.tapToMark}
					</p>
				{/if}
			{:else if discussedHere.length === 0}
				<p class="px-1 text-[13px] mt-muted">{strings.visits.emptyNoConcernsMarked}</p>
			{:else}
				<div class="flex flex-wrap gap-2">
					{#each discussedHere as row (row.id)}
						{#if concerns.find((concern) => concern.id === row.concern_id)}
							<span
								class="inline-flex min-h-11 items-center rounded-full border border-black/[0.1] px-3.5 text-[13px] text-black/70 dark:border-white/[0.14] dark:text-white/75"
							>
								{concerns.find((concern) => concern.id === row.concern_id)?.title}
							</span>
						{/if}
					{/each}
				</div>
			{/if}
		</div>

		<div>
			<div class="flex items-center justify-between px-1 pb-2">
				<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.visits.medicationChanges}
				</p>
				{#if appState.canEdit}
					<button type="button"
						onclick={() => goto(`/visits/${visit.id}/changes/new`)}
						class="text-[13px] text-accent"
					>
						{strings.visits.addChange}
					</button>
				{/if}
			</div>
			{#if visitChanges.length === 0}
				<p class="px-1 text-[13px] mt-muted">{strings.visits.emptyNoChanges}</p>
			{:else}
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#each visibleChanges as change (change.id)}
						<button type="button" onclick={() => goto(`/meds/${change.medication_id}`)} class={ROW_CLASS}>
							<span class="min-w-0 flex-1">
								<span class="block text-[14px] font-medium text-black dark:text-white truncate">
									{medName(change.medication_id)}
								</span>
								<span class="block text-[12px] mt-muted truncate">
									{CHANGE_KIND_LABELS[change.kind]}{change.change_text
										? ` · ${change.change_text}`
										: ''}
								</span>
							</span>
							<span class="shrink-0 text-icon-disabled">
								<Icon name="chevron-right" size={17} />
							</span>
						</button>
					{/each}
				</div>
				{#if hiddenChanges > 0}
					<ShowMore hidden={hiddenChanges} onclick={() => (shownChanges += STEP)} />
				{/if}
			{/if}
		</div>

		{#if visit.notes}
			<div>
				<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.visits.notes}
				</p>
				<div class="{CARD_CLASS} p-3.5">
					<p class="text-[14px] leading-relaxed text-black dark:text-white whitespace-pre-line">
						{visit.notes}
					</p>
				</div>
			</div>
		{/if}

		{#if visit.follow_up_on}
			<div class="{CARD_CLASS} flex items-center justify-between px-3.5 py-3">
				<span class="flex items-center gap-2 text-[14px] text-black dark:text-white">
					<span class="text-icon-muted"><Icon name="calendar" size={17} /></span>
					{strings.visits.followUp}
				</span>
				<span class="text-[14px] mt-muted">{formatDate(visit.follow_up_on)}</span>
			</div>
		{/if}

		{#if appState.canEdit}
			<div class="pt-1">
				<div class={CARD_CLASS}>
					<ActionRow
						icon="trash"
						tone="danger"
						label={strings.visits.deleteVisit}
						onclick={() => (confirming = true)}
					/>
				</div>
			</div>
		{/if}
	</div>

	<DeleteSheet
		bind:open={confirming}
		title={strings.visits.deleteConfirmTitle}
		name={visit.reason}
		body={strings.visits.deleteConfirmBody}
		confirmLabel={strings.nav.delete}
		tier="visit"
		onConfirm={remove}
	/>

	<DeleteSheet
		bind:open={itemOpen}
		title={strings.visits.removeItemTitle}
		name={removingItem ? itemLabel(removingItem) : ''}
		body={strings.visits.removeItemBody}
		confirmLabel={strings.visits.removeItem}
		tier="visitItem"
		onConfirm={confirmRemoveItem}
	/>
{/if}
