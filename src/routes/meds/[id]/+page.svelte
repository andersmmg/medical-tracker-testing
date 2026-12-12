<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import { page } from '$app/stores';
	import DeleteSheet from '$lib/components/DeleteSheet.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import MedLook from '$lib/components/MedLook.svelte';
	import Saved from '$lib/components/Saved.svelte';
	import { CARD_CLASS, ROW_CLASS } from '$lib/components/ui.ts';
	import {
		deleteMedication,
		deleteMedicationChange,
		stopMedicationWithNote
	} from '$lib/data/medications.ts';
	import { restoreMedication, restoreMedicationChange } from '$lib/data/restore.ts';
	import { offerUndo } from '$lib/deletes.ts';
	import type { MedicationChange } from '$lib/jazz.generated.ts';
	import { formatDate } from '$lib/dates.ts';
	import { newestFirst } from '$lib/history.ts';
	import { hasLook } from '$lib/med-look.ts';
	import {
		CHANGE_KIND_LABELS,
		MED_FORM_LABELS,
		viewLabel,
		viewStatus
	} from '$lib/medications.ts';
	import ShowMore, { STEP } from '$lib/components/ShowMore.svelte';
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

	const med = $derived(profileData.medications.find((row) => row.id === id) ?? null);
	const history = $derived(
		profileData.medicationChanges
			.filter((row) => row.medication_id === id)
			.slice()
			.sort(newestFirst((row) => row.occurred_on))
	);
	// Five changes at a time, newest first. The rest stay one tap away.
	let shownChanges = $state(STEP);
	const visibleHistory = $derived(history.slice(0, shownChanges));
	const hiddenChanges = $derived(history.length - visibleHistory.length);
	const pharmacy = $derived(
		profileData.pharmacies.find((row) => row.id === med?.pharmacy_id) ?? null
	);
	const prescriber = $derived(
		profileData.doctors.find((doc) => doc.id === med?.prescriber_id) ?? null
	);
	const status = $derived(med ? viewStatus(med) : null);

	let saved = $state<'idle' | 'saving' | 'saved' | 'error'>('idle');
	let stopping = $state(false);
	let stopReason = $state('');
	let confirming = $state(false);
	let removingChange = $state<MedicationChange | null>(null);
	let changeOpen = $state(false);

	function openEdit() {
		void goto(`/meds/${id}/edit`, { replaceState: true });
	}

	function visitLabel(appointmentId: string | null): string | null {
		if (!appointmentId) return null;
		const visit = profileData.appointments.find((row) => row.id === appointmentId);
		return visit
			? strings.common.visitLine(formatDate(visit.starts_at), visit.reason)
			: strings.medications.visitFallback;
	}

	onMount(() => ui.set({ title: strings.medications.title, back: '/meds' }));

	$effect(() => {
		if (!ui.nav) return;
		ui.nav.title = med?.name ?? strings.medications.title;
		const canEdit = appState.canEdit;
		ui.nav.actionLabel = canEdit ? strings.nav.edit : undefined;
		ui.nav.action = canEdit ? openEdit : undefined;
	});

	// A profile switch leaves this record behind.
	$effect(() => {
		const current = appState.activeProfileId;
		if (!profileIdAtStart) {
			profileIdAtStart = current;
			return;
		}
		if (current && current !== profileIdAtStart) void goto('/meds');
	});

	function removeMedication() {
		if (!med) return;
		const row = { ...med };
		try {
			deleteMedication(db, med.id);
			confirming = false;
			offerUndo(strings.medications.deleted, () => restoreMedication(db, row), 'medication');
			void goto('/meds');
		} catch (cause) {
			console.error('Could not delete the medication', cause);
			confirming = false;
			toast.show(strings.medications.saveFailed);
		}
	}

	function requestRemoveChange(change: MedicationChange) {
		if (!appState.canEdit) return;
		removingChange = change;
		changeOpen = true;
	}

	function confirmRemoveChange() {
		const change = removingChange;
		if (!change) return;
		const row = { ...change };
		try {
			deleteMedicationChange(db, row.id);
			removingChange = null;
			changeOpen = false;
			offerUndo(strings.medications.changeDeleted, () => restoreMedicationChange(db, row), 'medicationChange');
		} catch (cause) {
			console.error('Could not delete the change', cause);
			toast.show(strings.medications.saveFailed);
		}
	}

	function confirmStop() {
		if (!med) return;
		try {
			// One write: the note lands in the Stopped change and the status moves.
			stopMedicationWithNote(db, med.profile_id ?? profileIdAtStart ?? '', med, stopReason);
			saved = 'saved';
			stopping = false;
			stopReason = '';
		} catch (cause) {
			console.error('Could not stop the medication', cause);
			saved = 'error';
			stopping = false;
			toast.show(strings.medications.saveFailed);
		}
	}
</script>

{#if !profileData.loaded}
	<div class="space-y-2 px-3" role="status" aria-label={strings.medications.loadingAria}>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else if !med}
	<EmptyState
		icon="meds"
		title={strings.medications.medicationNotFound}
		text={strings.medications.medicationNotFoundText}
	/>
{:else}
	<div class="px-3 space-y-3">
		<section class="{CARD_CLASS} p-4">
			<div class="flex items-start justify-between gap-3">
				<div class="min-w-0">
					<h1 class="flex min-w-0 items-center gap-2 text-[22px] leading-tight font-semibold tracking-tight text-black dark:text-white">
						{#if hasLook(med)}<MedLook shape={med.look_shape} colour={med.look_color} size={19} />{/if}
						<span class="truncate">{med.name}</span>
					</h1>
					<p class="mt-0.5 text-[14px] mt-muted">
						{strings.medications.strengthLine(med.strength, MED_FORM_LABELS[med.form])}
					</p>
				</div>
				<Saved state={saved} />
			</div>

			<p
				class="mt-3 inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-medium {status ===
				'active'
					? 'bg-accent/10 text-accent dark:bg-accent/[0.14]'
					: status === 'paused'
						? 'bg-[#a2674c]/10 text-[#a2674c] dark:bg-[#d0a184]/15 dark:text-[#d0a184]'
						: 'bg-black/[0.06] text-black/55 dark:bg-white/[0.09] dark:text-white/60'}"
				role="status"
			>
				{viewLabel(status!)}
			</p>

			{#if med.stop_reason && status === 'stopped'}
				<p class="mt-2 text-[13px] mt-muted">
					{strings.medications.stoppedReason(med.stop_reason)}
				</p>
			{/if}
		</section>

		<div>
			<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
				{strings.medications.asWritten}
			</p>
			<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
				<div class="px-3.5 py-3">
					<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						{strings.medications.dosageLabel}
					</p>
					<p class="mt-0.5 text-[16px] text-black dark:text-white">{med.dosage}</p>
				</div>
				<div class="px-3.5 py-3">
					<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						{strings.medications.frequencyLabel}
					</p>
					<p class="mt-0.5 text-[16px] text-black dark:text-white">{med.frequency}</p>
				</div>
			</div>
		</div>

		<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<div class="flex items-center justify-between px-3.5 py-3">
				<span class="text-[14px] text-black/55 dark:text-white/60">
					{strings.medications.startLabel}
				</span>
				<span class="text-[14px] text-black dark:text-white">
					{med.start_date ? formatDate(med.start_date) : strings.medications.notSet}
				</span>
			</div>
			<div class="flex items-center justify-between px-3.5 py-3">
				<span class="text-[14px] text-black/55 dark:text-white/60">
					{strings.medications.endLabel}
				</span>
				<span class="text-[14px] text-black dark:text-white">
					{med.end_date ? formatDate(med.end_date) : strings.medications.notSet}
				</span>
			</div>
			{#if pharmacy}
				<button type="button" onclick={() => goto(`/pharmacies/${pharmacy.id}`)} class={ROW_CLASS}>
					<span class="text-[14px] text-black/55 dark:text-white/60">
						{strings.medications.pharmacyLabel}
					</span>
					<span class="min-w-0 flex-1 text-right text-[14px] font-medium text-black dark:text-white truncate">
						{pharmacy.name}
					</span>
					<span class="text-icon-disabled"><Icon name="chevron-right" size={17} /></span>
				</button>
			{:else if med.pharmacy}
				<div class="flex items-center justify-between gap-3 px-3.5 py-3">
					<span class="text-[14px] text-black/55 dark:text-white/60">
						{strings.medications.pharmacyLabel}
					</span>
					<span class="text-[14px] text-black dark:text-white text-right">{med.pharmacy}</span>
				</div>
			{/if}
			{#if med.refills_left != null}
				<div class="flex items-center justify-between px-3.5 py-3">
					<span class="text-[14px] text-black/55 dark:text-white/60">
						{strings.medications.refillsLabel}
					</span>
					<span class="text-[14px] text-black dark:text-white">{med.refills_left}</span>
				</div>
			{/if}
			{#if prescriber}
				<button type="button" onclick={() => goto(`/doctors/${prescriber.id}`)} class={ROW_CLASS}>
					<span class="text-[14px] text-black/55 dark:text-white/60">
						{strings.medications.prescriberLabel}
					</span>
					<span class="min-w-0 flex-1 text-right text-[14px] font-medium text-black dark:text-white truncate">
						{prescriber.name}
					</span>
					<span class="text-icon-disabled"><Icon name="chevron-right" size={17} /></span>
				</button>
			{/if}
		</div>

		<div>
			<div class="flex items-center justify-between px-1 pb-2">
				<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.medications.historyTitle}
				</p>
				{#if appState.canEdit}
					<button type="button"
						onclick={() => goto(`/meds/${med.id}/changes/new`)}
						class="text-[13px] text-accent active:bg-black/[0.03] dark:active:bg-white/[0.05]"
					>
						{strings.medications.addChange}
					</button>
				{/if}
			</div>

			{#if history.length === 0}
				<p class="px-1 py-2 text-[13px] mt-muted">{strings.medications.noChanges}</p>
			{:else}
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#each visibleHistory as change (change.id)}
						<div class="px-3.5 py-3">
							<div class="flex items-center justify-between gap-2">
																	<p class="text-[14px] font-medium text-black dark:text-white">
										{CHANGE_KIND_LABELS[change.kind]}
									</p>
									<span class="flex shrink-0 items-center gap-1">
										<p class="text-[12px] mt-muted shrink-0">
											{change.no_date ? strings.medications.noDate : formatDate(change.occurred_on)}
										</p>
										{#if appState.canEdit}
											<button
												type="button"
												class="-my-2.5 -mr-2 flex h-11 w-11 items-center justify-center rounded-full text-icon-muted active:bg-black/[0.05] dark:active:bg-white/[0.08]"
												aria-label={strings.medications.deleteChangeAria(
													CHANGE_KIND_LABELS[change.kind]
												)}
												onclick={() => requestRemoveChange(change)}
											>
												<Icon name="trash" size={16} />
											</button>
										{/if}
									</span>
								</div>
							{#if change.change_text}
								<p class="text-[13px] mt-muted">{change.change_text}</p>
							{/if}
							{#if change.note}
								<p class="text-[13px] mt-muted">{change.note}</p>
							{/if}
							{#if change.appointment_id}
								<button type="button"
									onclick={() => goto(`/visits/${change.appointment_id}`)}
									class="mt-1.5 inline-flex items-center gap-1 text-[12px] text-accent active:bg-black/[0.03] dark:active:bg-white/[0.05]"
								>
									<Icon name="visits" size={13} />
									{visitLabel(change.appointment_id)}
								</button>
							{/if}
						</div>
					{/each}
				</div>
				{#if hiddenChanges > 0}
					<ShowMore hidden={hiddenChanges} onclick={() => (shownChanges += STEP)} />
				{/if}
			{/if}
		</div>

		{#if appState.canEdit}
			<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
				{#if status !== 'stopped' && status !== 'ended'}
					<button
						type="button"
						class="flex min-h-12 w-full items-center gap-3 px-3.5 py-2 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
						onclick={() => (stopping = true)}
					>
						<span
							class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#c2564b]/10 text-[#c2564b]"
						>
							<Icon name="stop" size={17} />
						</span>
						<span class="min-w-0 flex-1 text-[15px] font-medium text-[#c2564b]">
							{strings.medications.stopMedication}
						</span>
						<span class="shrink-0 text-icon-disabled"><Icon name="chevron-right" size={17} /></span>
					</button>
				{/if}
				<button
					type="button"
					class="flex min-h-12 w-full items-center gap-3 px-3.5 py-2 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
					onclick={() => (confirming = true)}
				>
					<span
						class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#c2564b]/10 text-[#c2564b]"
					>
						<Icon name="trash" size={17} />
					</span>
					<span class="min-w-0 flex-1 text-[15px] font-medium text-[#c2564b]">
						{strings.medications.deleteMedication}
					</span>
					<span class="shrink-0 text-icon-disabled"><Icon name="chevron-right" size={17} /></span>
				</button>
			</div>
		{/if}
	</div>

	<DeleteSheet
		bind:open={confirming}
		title={strings.medications.deleteTitle}
		name={med.name}
		body={strings.medications.deleteBody}
		confirmLabel={strings.nav.delete}
		tier="medication"
		onConfirm={removeMedication}
	/>

	<DeleteSheet
		bind:open={changeOpen}
		title={strings.medications.deleteChangeTitle}
		name={removingChange ? CHANGE_KIND_LABELS[removingChange.kind] : ''}
		confirmLabel={strings.nav.delete}
		tier="medicationChange"
		onConfirm={confirmRemoveChange}
	/>

	{#if stopping}
		<div
			class="fixed inset-0 z-40 bg-black/40 flex items-center justify-center px-6"
			role="dialog"
			aria-modal="true"
			aria-label={strings.medications.stopDialogAria}
		>
			<div class="w-full max-w-sm rounded-2xl bg-white dark:bg-[#1c1f1e] p-5 shadow-xl">
				<p class="text-[17px] font-semibold text-black dark:text-white">
					{strings.medications.stopDialogTitle(med.name)}
				</p>
				<p class="mt-1 text-[13px] mt-muted">{strings.medications.stopDialogText}</p>
				<label class="mt-4 block">
					<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						{strings.medications.stopNoteLabel}
					</span>
					<textarea
						class="mt-1.5 block w-full rounded-xl bg-black/[0.04] dark:bg-white/[0.07] px-3 py-2.5 text-[16px] text-black dark:text-white placeholder:text-black/25 dark:placeholder:text-white/25 focus:outline-none"
						rows="3"
						bind:value={stopReason}
						placeholder={strings.medications.stopNotePlaceholder}
					></textarea>
				</label>
				<div class="flex gap-2 mt-4">
					<button
						class="flex-1 h-11 rounded-xl bg-black/[0.05] dark:bg-white/[0.09] text-[15px] font-medium text-black dark:text-white active:brightness-95"
						onclick={() => (stopping = false)}
					>
						{strings.medications.cancel}
					</button>
					<button
						class="flex-1 h-11 rounded-xl bg-[#c2564b] text-white text-[15px] font-medium active:brightness-95"
						onclick={confirmStop}
					>
						{strings.medications.stop}
					</button>
				</div>
			</div>
		</div>
	{/if}
{/if}
