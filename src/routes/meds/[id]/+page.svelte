<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Saved from '$lib/components/Saved.svelte';
	import { CARD_CLASS, ROW_CLASS } from '$lib/components/ui.ts';
	import { stopMedication } from '$lib/data/medications.ts';
	import { formatDate } from '$lib/dates.ts';
	import { app } from '$lib/jazz.generated.ts';
	import {
		CHANGE_KIND_LABELS,
		MED_FORM_LABELS,
		viewLabel,
		viewStatus
	} from '$lib/medications.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { toast } from '$lib/stores/toast.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { getDb, QuerySubscription } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	const db = getDb();
	const id = $derived($page.params.id);
	let profileIdAtStart: string | null = appState.activeProfileId;

	const medications = new QuerySubscription(() =>
		appState.activeProfileId
			? app.medications.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const changes = new QuerySubscription(() =>
		appState.activeProfileId
			? app.medicationChanges.where({ profile_id: appState.activeProfileId })
			: undefined
	);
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

	const med = $derived(medications.current?.find((row) => row.id === id) ?? null);
	const history = $derived(
		(changes.current ?? [])
			.filter((row) => row.medication_id === id)
			.slice()
			.sort((a, b) => b.occurred_on.getTime() - a.occurred_on.getTime())
	);
	const prescriber = $derived(
		(doctors.current ?? []).find((doc) => doc.id === med?.prescriber_id) ?? null
	);
	const status = $derived(med ? viewStatus(med) : null);

	let saved = $state<'idle' | 'saving' | 'saved' | 'error'>('idle');
	let stopping = $state(false);
	let stopReason = $state('');

	function openEdit() {
		void goto(`/meds/${id}/edit`, { replaceState: true });
	}

	function visitLabel(appointmentId: string | null): string | null {
		if (!appointmentId) return null;
		const visit = (appointments.current ?? []).find((row) => row.id === appointmentId);
		return visit
			? strings.medications.visitLine(formatDate(visit.starts_at), visit.reason)
			: strings.medications.visitFallback;
	}

	onMount(() => ui.set({ title: strings.medications.title, back: '/meds' }));

	$effect(() => {
		if (!ui.nav) return;
		ui.nav.title = med?.name ?? strings.medications.title;
		const canEdit = appState.canEdit;
		ui.nav.actionLabel = canEdit ? strings.medications.editMedication : undefined;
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

	function confirmStop() {
		if (!med) return;
		try {
			stopMedication(db, med.id, stopReason);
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

{#if medications.current === undefined}
	<div class="space-y-2 px-4" role="status" aria-label={strings.medications.loadingAria}>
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
	<div class="px-4 space-y-4">
		<section class="{CARD_CLASS} p-5">
			<div class="flex items-start justify-between gap-3">
				<div class="min-w-0">
					<h1 class="text-[22px] leading-tight font-semibold tracking-tight text-black dark:text-white">
						{med.name}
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
				<div class="px-4 py-3">
					<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						{strings.medications.dosageLabel}
					</p>
					<p class="mt-0.5 text-[16px] text-black dark:text-white">{med.dosage}</p>
				</div>
				<div class="px-4 py-3">
					<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						{strings.medications.frequencyLabel}
					</p>
					<p class="mt-0.5 text-[16px] text-black dark:text-white">{med.frequency}</p>
				</div>
			</div>
		</div>

		<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<div class="flex items-center justify-between px-4 py-3.5">
				<span class="text-[14px] text-black/55 dark:text-white/60">
					{strings.medications.startLabel}
				</span>
				<span class="text-[14px] text-black dark:text-white">
					{med.start_date ? formatDate(med.start_date) : strings.medications.notSet}
				</span>
			</div>
			<div class="flex items-center justify-between px-4 py-3.5">
				<span class="text-[14px] text-black/55 dark:text-white/60">
					{strings.medications.endLabel}
				</span>
				<span class="text-[14px] text-black dark:text-white">
					{med.end_date ? formatDate(med.end_date) : strings.medications.notSet}
				</span>
			</div>
			{#if med.pharmacy}
				<div class="flex items-center justify-between gap-3 px-4 py-3.5">
					<span class="text-[14px] text-black/55 dark:text-white/60">
						{strings.medications.pharmacyLabel}
					</span>
					<span class="text-[14px] text-black dark:text-white text-right">{med.pharmacy}</span>
				</div>
			{/if}
			{#if med.refills_left != null}
				<div class="flex items-center justify-between px-4 py-3.5">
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
						class="text-[13px] text-accent"
					>
						{strings.medications.addChange}
					</button>
				{/if}
			</div>

			{#if history.length === 0}
				<p class="px-1 py-2 text-[13px] mt-muted">{strings.medications.noChanges}</p>
			{:else}
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#each history as change (change.id)}
						<div class="px-4 py-3.5">
							<div class="flex items-center justify-between gap-2">
								<p class="text-[14px] font-medium text-black dark:text-white">
									{CHANGE_KIND_LABELS[change.kind]}
								</p>
								<p class="text-[12px] mt-muted shrink-0">
									{change.no_date ? strings.medications.noDate : formatDate(change.occurred_on)}
								</p>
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
									class="mt-1.5 inline-flex items-center gap-1 text-[12px] text-accent"
								>
									<Icon name="visits" size={13} />
									{visitLabel(change.appointment_id)}
								</button>
							{/if}
						</div>
					{/each}
				</div>
			{/if}
		</div>

		{#if appState.canEdit && status !== 'stopped' && status !== 'ended'}
			<button
				class="w-full h-12 rounded-2xl bg-black/[0.04] dark:bg-white/[0.07] text-[15px] font-medium text-[#c2564b]"
				onclick={() => (stopping = true)}
			>
				{strings.medications.stopMedication}
			</button>
		{/if}
	</div>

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
						{strings.medications.reasonLabel}
					</span>
					<textarea
						class="mt-1.5 block w-full rounded-xl bg-black/[0.04] dark:bg-white/[0.07] px-3 py-2.5 text-[16px] text-black dark:text-white placeholder:text-black/25 dark:placeholder:text-white/25 focus:outline-none"
						rows="3"
						bind:value={stopReason}
						placeholder={strings.medications.reasonPlaceholder}
					></textarea>
				</label>
				<div class="flex gap-2 mt-4">
					<button
						class="flex-1 h-11 rounded-xl bg-black/[0.05] dark:bg-white/[0.09] text-[15px] font-medium text-black dark:text-white"
						onclick={() => (stopping = false)}
					>
						{strings.medications.cancel}
					</button>
					<button
						class="flex-1 h-11 rounded-xl bg-[#c2564b] text-white text-[15px] font-medium"
						onclick={confirmStop}
					>
						{strings.medications.stop}
					</button>
				</div>
			</div>
		</div>
	{/if}
{/if}
