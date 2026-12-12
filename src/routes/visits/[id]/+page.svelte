<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import { page } from '$app/stores';
	import ActionRow from '$lib/components/ActionRow.svelte';
	import BringUpSheet from '$lib/components/BringUpSheet.svelte';
	import DeleteSheet from '$lib/components/DeleteSheet.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Saved from '$lib/components/Saved.svelte';
	import ShowMore, { STEP } from '$lib/components/ShowMore.svelte';
	import { CARD_CLASS, ROW_CLASS, SEGMENT_GROUP_CLASS, segmentClass } from '$lib/components/ui.ts';
	import { deleteAppointment, setAppointmentStatus } from '$lib/data/appointments.ts';
	import { restoreAppointment, restoreVisitItem } from '$lib/data/restore.ts';
	import { offerUndo } from '$lib/deletes.ts';
	import { removeVisitItem } from '$lib/data/visits.ts';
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
	import { CHANGE_KIND_LABELS } from '$lib/medications.ts';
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
	const items = $derived(profileData.visitItems);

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
	let bringUpOpen = $state(false);

	const statuses = [
		{ value: 'upcoming', label: VISIT_STATUS_LABELS.upcoming },
		{ value: 'done', label: VISIT_STATUS_LABELS.done },
		{ value: 'cancelled', label: VISIT_STATUS_LABELS.cancelled },
		{ value: 'no_show', label: VISIT_STATUS_LABELS.no_show }
	] as const;

	function openEdit() {
		void goto(`/visits/${id}/edit`, { replaceState: true });
	}

	function createFollowUp() {
		if (!visit) return;
		void goto(doctor ? `/visits/new?doctor=${doctor.id}` : '/visits/new');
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
					class="mt-4 flex max-w-full items-center gap-2.5 rounded-xl bg-black/[0.035] px-3 py-2.5 active:brightness-95 dark:bg-white/[0.06]"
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

		{#if appState.canEdit || bringUps.length > 0}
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
				{#if appState.canEdit}
					<button
						type="button"
						class="flex min-h-11 w-full items-center gap-2.5 px-3.5 py-1 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
						onclick={() => (bringUpOpen = true)}
					>
						<span class="shrink-0 text-accent"><Icon name="plus" size={16} /></span>
						<span class="min-w-0 flex-1 truncate text-[14px] text-accent">
							{strings.visits.addConcernOrMedication}
						</span>
					</button>
				{/if}
			</div>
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
					{strings.visits.medicationChanges}
				</p>
				{#if appState.canEdit}
					<button type="button"
						onclick={() => goto(`/visits/${visit.id}/changes/new`)}
						class="text-[13px] text-accent active:bg-black/[0.03] dark:active:bg-white/[0.05]"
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

		{#if appState.canEdit}
			<div class="pt-1">
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					<ActionRow
						icon="calendar"
						tone="accent"
						label={strings.visits.createFollowUp}
						onclick={createFollowUp}
					/>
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

	<BringUpSheet
		bind:open={bringUpOpen}
		appointmentId={visit.id}
		profileId={visit.profile_id}
		doctorId={visit.doctor_id}
		onChanged={() => (saved = 'saved')}
	/>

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
