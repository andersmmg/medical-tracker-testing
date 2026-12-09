<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Saved from '$lib/components/Saved.svelte';
	import { CARD_CLASS, ROW_CLASS } from '$lib/components/ui.ts';
	import { isOpen } from '$lib/concerns.ts';
	import { deleteAppointment, setAppointmentStatus } from '$lib/data/appointments.ts';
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
		VISIT_KIND_LABELS,
		VISIT_STATUS_LABELS
	} from '$lib/dates.ts';
	import type { AppointmentStatus } from '$lib/jazz.generated.ts';
	import { app } from '$lib/jazz.generated.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { toast } from '$lib/stores/toast.svelte.ts';
	import { CHANGE_KIND_LABELS, isCurrent } from '$lib/medications.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { getDb, QuerySubscription } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	const db = getDb();
	const id = $derived($page.params.id);
	let profileIdAtStart: string | null = appState.activeProfileId;

	const appointments = new QuerySubscription(() =>
		appState.activeProfileId
			? app.appointments.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const doctors = new QuerySubscription(() =>
		appState.activeProfileId
			? app.doctors.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const medChanges = new QuerySubscription(() =>
		appState.activeProfileId
			? app.medicationChanges.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const medications = new QuerySubscription(() =>
		appState.activeProfileId
			? app.medications.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const concerns = new QuerySubscription(() =>
		appState.activeProfileId
			? app.concerns.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const concernTags = new QuerySubscription(() =>
		appState.activeProfileId
			? app.concernDoctors.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const items = new QuerySubscription(() =>
		appState.activeProfileId
			? app.visitItems.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const discussed = new QuerySubscription(() =>
		appState.activeProfileId
			? app.visitConcerns.where({ profile_id: appState.activeProfileId })
			: undefined
	);

	const visit = $derived(appointments.current?.find((row) => row.id === id) ?? null);
	const doctor = $derived(doctors.current?.find((row) => row.id === visit?.doctor_id) ?? null);
	const visitChanges = $derived(
		(medChanges.current ?? [])
			.filter((row) => row.appointment_id === id)
			.slice()
			.sort((a, b) => b.occurred_on.getTime() - a.occurred_on.getTime())
	);

	/** What this visit has marked to raise. */
	const bringUps = $derived.by(() => {
		const rows = (items.current ?? []).filter((item) => item.appointment_id === id);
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
			(concernTags.current ?? [])
				.filter((tag) => tag.doctor_id === doctor.id)
				.map((tag) => tag.concern_id)
		);
		return (concerns.current ?? [])
			.filter((concern) => tagged.has(concern.id) && isOpen(concern))
			.slice()
			.sort((a, b) => a.title.localeCompare(b.title));
	});

	const currentMedications = $derived(
		(medications.current ?? [])
			.filter((med) => isCurrent(med))
			.slice()
			.sort((a, b) => a.name.localeCompare(b.name))
	);

	const discussedHere = $derived(
		(discussed.current ?? []).filter((row) => row.appointment_id === id)
	);
	const discussedIds = $derived(new Set(discussedHere.map((row) => row.concern_id)));
	const allConcerns = $derived(
		(concerns.current ?? [])
			.slice()
			.sort((a, b) => {
				if (isOpen(a) !== isOpen(b)) return isOpen(a) ? -1 : 1;
				return a.title.localeCompare(b.title);
			})
	);

	function medName(medId: string): string {
		return medications.current?.find((med) => med.id === medId)?.name ?? strings.visits.medicationFallback;
	}

	function itemLabel(item: (typeof bringUps)[number]): string {
		if (item.kind === 'concern') {
			return (
				concerns.current?.find((concern) => concern.id === item.concern_id)?.title ??
				strings.visits.concernFallback
			);
		}
		const med = medications.current?.find((row) => row.id === item.medication_id);
		return med
			? `${med.name}${med.strength ? ` ${med.strength}` : ''}`
			: strings.visits.medicationFallback;
	}

	let saved = $state<'idle' | 'saving' | 'saved' | 'error'>('idle');
	let confirming = $state(false);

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
		try {
			deleteAppointment(db, visit.id);
			confirming = false;
			void goto('/visits');
		} catch (cause) {
			console.error('Could not delete the visit', cause);
			confirming = false;
			toast.show(strings.visits.couldNotDelete);
		}
	}

	function toggleConcernItem(concernId: string) {
		if (!visit) return;
		const existing = bringUps.find(
			(item) => item.kind === 'concern' && item.concern_id === concernId
		);
		if (existing) {
			removeVisitItem(db, existing.id);
		} else {
			addVisitItem(db, visit.profile_id, {
				appointment_id: visit.id,
				kind: 'concern',
				concern_id: concernId
			});
		}
		saved = 'saved';
	}

	function toggleMedicationItem(medicationId: string) {
		if (!visit) return;
		const existing = bringUps.find(
			(item) => item.kind === 'medication' && item.medication_id === medicationId
		);
		if (existing) {
			removeVisitItem(db, existing.id);
		} else {
			addVisitItem(db, visit.profile_id, {
				appointment_id: visit.id,
				kind: 'medication',
				medication_id: medicationId
			});
		}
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

{#if appointments.current === undefined}
	<div class="space-y-2 px-4" role="status" aria-label={strings.visits.loadingLabel}>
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
	<div class="px-4 space-y-4">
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
						<p class="px-4 py-3.5 text-[13px] mt-muted">
							{strings.visits.emptyNotMarked}
						</p>
					{:else}
						{#each bringUps as item (item.id)}
							<div class="flex min-h-14 items-center gap-3 px-4 py-2.5">
								<span class="shrink-0 text-icon-muted">
									<Icon name={item.kind === 'concern' ? 'concerns' : 'meds'} size={17} />
								</span>
								<span class="min-w-0 flex-1 truncate text-[15px] text-black dark:text-white">
									{itemLabel(item)}
								</span>
								{#if appState.canEdit}
									<button
										class="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-icon-muted active:bg-black/[0.05] dark:active:bg-white/[0.08]"
										aria-label={strings.visits.removeFromList(itemLabel(item))}
										onclick={() =>
											item.kind === 'concern'
												? toggleConcernItem(item.concern_id ?? '')
												: toggleMedicationItem(item.medication_id ?? '')}
									>
										<Icon name="close" size={16} />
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

		<section class="{CARD_CLASS} p-5">
			<div class="flex items-start justify-between gap-3">
				<div class="min-w-0">
					<span
						class="inline-flex items-center rounded-lg bg-black/[0.045] px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted dark:bg-white/[0.07]"
					>
						{VISIT_STATUS_LABELS[visit.status]}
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
					class="mt-4 flex items-center gap-2.5 rounded-xl bg-black/[0.035] px-3 py-2.5 dark:bg-white/[0.06]"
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
		</section>

		<div>
			<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
				{strings.visits.reason}
			</p>
			<div class="{CARD_CLASS} p-4">
				<p class="text-[15px] leading-relaxed text-black dark:text-white">{visit.reason}</p>
			</div>
		</div>

		{#if visit.notes}
			<div>
				<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.visits.notes}
				</p>
				<div class="{CARD_CLASS} p-4">
					<p class="text-[14px] leading-relaxed text-black dark:text-white whitespace-pre-line">
						{visit.notes}
					</p>
				</div>
			</div>
		{/if}

		{#if visit.follow_up_on}
			<div class="{CARD_CLASS} flex items-center justify-between px-4 py-3.5">
				<span class="flex items-center gap-2 text-[14px] text-black dark:text-white">
					<span class="text-icon-muted"><Icon name="calendar" size={17} /></span>
					{strings.visits.followUp}
				</span>
				<span class="text-[14px] mt-muted">{formatDate(visit.follow_up_on)}</span>
			</div>
		{/if}

		{#if appState.canEdit}
			<div>
				<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.visits.status}
				</p>
				<div class="grid grid-cols-2 gap-2">
					{#each statuses as option (option.value)}
						<button
							class="h-11 rounded-xl text-[14px] font-medium transition-colors {visit.status ===
							option.value
								? 'bg-accent-fill text-white'
								: 'bg-white dark:bg-white/[0.06] text-black/70 dark:text-white/75 border border-black/[0.05] dark:border-white/[0.08]'}"
							aria-pressed={visit.status === option.value}
							onclick={() => changeStatus(option.value)}
						>
							{option.label}
						</button>
					{/each}
				</div>
			</div>
		{/if}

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
						{#if concerns.current?.find((concern) => concern.id === row.concern_id)}
							<span
								class="inline-flex min-h-11 items-center rounded-full border border-black/[0.1] px-3.5 text-[13px] text-black/70 dark:border-white/[0.14] dark:text-white/75"
							>
								{concerns.current?.find((concern) => concern.id === row.concern_id)?.title}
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
					{#each visitChanges as change (change.id)}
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
			{/if}
		</div>

		{#if appState.canEdit}
			<div class="pt-1">
				<button
					class="w-full h-12 rounded-2xl bg-black/[0.04] dark:bg-white/[0.07] text-[15px] font-medium text-[#c2564b]"
					onclick={() => (confirming = true)}
				>
					{strings.visits.deleteVisit}
				</button>
			</div>
		{/if}
	</div>

	{#if confirming}
		<div
			class="fixed inset-0 z-40 bg-black/40 flex items-center justify-center px-6"
			role="dialog"
			aria-modal="true"
			aria-label={strings.visits.deleteConfirmTitle}
		>
			<div class="w-full max-w-sm rounded-2xl bg-white dark:bg-[#1c1f1e] p-5 shadow-xl">
				<p class="text-[17px] font-semibold text-black dark:text-white">
					{strings.visits.deleteConfirmTitle}
				</p>
				<p class="mt-1 text-[14px] leading-relaxed mt-muted">
					{strings.visits.deleteConfirmBody}
				</p>
				<div class="flex gap-2 mt-5">
					<button
						class="flex-1 h-11 rounded-xl bg-black/[0.05] dark:bg-white/[0.09] text-[15px] font-medium text-black dark:text-white"
						onclick={() => (confirming = false)}
					>
						{strings.visits.cancel}
					</button>
					<button
						class="flex-1 h-11 rounded-xl bg-[#c2564b] text-white text-[15px] font-medium"
						onclick={remove}
					>
						{strings.visits.delete}
					</button>
				</div>
			</div>
		</div>
	{/if}
{/if}
