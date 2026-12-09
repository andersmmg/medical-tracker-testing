<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Saved from '$lib/components/Saved.svelte';
	import { CARD_CLASS, ROW_CLASS } from '$lib/components/ui.ts';
	import { deleteAppointment, setAppointmentStatus } from '$lib/data/appointments.ts';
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
	import { CHANGE_KIND_LABELS } from '$lib/medications.ts';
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

	const visit = $derived(appointments.current?.find((row) => row.id === id) ?? null);
	const doctor = $derived(doctors.current?.find((row) => row.id === visit?.doctor_id) ?? null);
	const visitChanges = $derived(
		(medChanges.current ?? [])
			.filter((row) => row.appointment_id === id)
			.slice()
			.sort((a, b) => b.occurred_on.getTime() - a.occurred_on.getTime())
	);

	function medName(medId: string): string {
		return medications.current?.find((med) => med.id === medId)?.name ?? 'Medication';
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
		void goto(`/visits/${id}/edit`);
	}

	onMount(() => ui.set({ title: 'Visit', back: '/visits' }));

	$effect(() => {
		if (!ui.nav) return;
		ui.nav.title = visit ? formatDate(visit.starts_at) : 'Visit';
		const canEdit = appState.canEdit;
		ui.nav.actionLabel = canEdit ? 'Edit' : undefined;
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
		setAppointmentStatus(db, visit.id, status);
		saved = 'saved';
	}

	function remove() {
		if (!visit) return;
		deleteAppointment(db, visit.id);
		confirming = false;
		void goto('/visits');
	}
</script>

{#if appointments.current === undefined}
	<div class="space-y-2 px-4" role="status" aria-label="Loading">
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else if !visit}
	<EmptyState
		icon="visits"
		title="Visit not found"
		text="It may belong to a different profile."
	/>
{:else}
	<div class="px-4 space-y-4">
		<section class="{CARD_CLASS} p-5">
			<div class="flex items-start justify-between gap-3">
				<div class="min-w-0">
					<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						{VISIT_STATUS_LABELS[visit.status]}
					</p>
					<h1 class="mt-1 text-[22px] leading-tight font-semibold tracking-tight text-black dark:text-white">
						{formatDateLong(visit.starts_at)}
					</h1>
					<p class="mt-0.5 text-[15px] text-black/70 dark:text-white/75">
						{formatTime(visit.starts_at)}
						{#if visit.duration_minutes}
							· {visit.duration_minutes} min
						{/if}
						· {VISIT_KIND_LABELS[visit.kind]}
					</p>
				</div>
				<Saved state={saved} />
			</div>

			{#if doctor}
				<a
					href="/doctors/{doctor.id}"
					class="mt-4 flex items-center gap-2.5 rounded-xl bg-black/[0.035] dark:bg-white/[0.06] px-3 py-2.5"
				>
					<span
						class="w-8 h-8 rounded-full shrink-0 bg-[#2f7d75]/10 dark:bg-[#7fbdb4]/15 text-[#2f7d75] dark:text-[#7fbdb4] flex items-center justify-center text-[13px] font-semibold"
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
					<span class="text-black/20 dark:text-white/25"><Icon name="chevron-right" size={17} /></span>
				</a>
			{/if}
		</section>

		<div>
			<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
				Reason
			</p>
			<div class="{CARD_CLASS} p-4">
				<p class="text-[15px] leading-relaxed text-black dark:text-white">{visit.reason}</p>
			</div>
		</div>

		{#if visit.notes}
			<div>
				<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					Notes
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
					<span class="text-black/40 dark:text-white/45"><Icon name="calendar" size={17} /></span>
					Follow-up
				</span>
				<span class="text-[14px] mt-muted">{formatDate(visit.follow_up_on)}</span>
			</div>
		{/if}

		{#if appState.canEdit}
			<div>
				<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					Status
				</p>
				<div class="grid grid-cols-2 gap-2">
					{#each statuses as option (option.value)}
						<button
							class="h-11 rounded-xl text-[14px] font-medium transition-colors {visit.status ===
							option.value
								? 'bg-[#2f7d75] text-white'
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
			<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
				From this visit
			</p>
			<div class="space-y-2">
				<div class={CARD_CLASS}>
					<div class="flex items-center justify-between px-4 pt-3.5 pb-1">
						<p class="text-[13px] font-medium text-black dark:text-white">Medication changes</p>
						{#if appState.canEdit}
							<a
								href="/visits/{visit.id}/changes/new"
								class="text-[13px] text-[#2f7d75] dark:text-[#7fbdb4]"
							>
								Add change
							</a>
						{/if}
					</div>
					{#if visitChanges.length === 0}
						<p class="px-4 pb-3.5 text-[13px] mt-muted">None recorded at this visit.</p>
					{:else}
						<div class="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
							{#each visitChanges as change (change.id)}
								<a href="/meds/{change.medication_id}" class={ROW_CLASS}>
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
									<span class="text-black/20 dark:text-white/25 shrink-0">
										<Icon name="chevron-right" size={17} />
									</span>
								</a>
							{/each}
						</div>
					{/if}
				</div>
				<div class="rounded-2xl border border-dashed border-black/[0.12] dark:border-white/[0.15] px-4 py-3.5">
					<p class="text-[13px] font-medium text-black/45 dark:text-white/50">Concerns discussed</p>
					<p class="text-[12px] mt-muted">This part arrives in a later phase.</p>
				</div>
			</div>
		</div>

		{#if appState.canEdit}
			<div class="pt-1">
				<button
					class="w-full h-12 rounded-2xl bg-black/[0.04] dark:bg-white/[0.07] text-[15px] font-medium text-[#c2564b]"
					onclick={() => (confirming = true)}
				>
					Delete visit
				</button>
			</div>
		{/if}
	</div>

	{#if confirming}
		<div
			class="fixed inset-0 z-40 bg-black/40 flex items-center justify-center px-6"
			role="dialog"
			aria-modal="true"
			aria-label="Delete this visit?"
		>
			<div class="w-full max-w-sm rounded-2xl bg-white dark:bg-[#1c1f1e] p-5 shadow-xl">
				<p class="text-[17px] font-semibold text-black dark:text-white">Delete this visit?</p>
				<p class="mt-1 text-[14px] leading-relaxed mt-muted">
					This removes the visit and its notes from this profile. It cannot be undone.
				</p>
				<div class="flex gap-2 mt-5">
					<button
						class="flex-1 h-11 rounded-xl bg-black/[0.05] dark:bg-white/[0.09] text-[15px] font-medium text-black dark:text-white"
						onclick={() => (confirming = false)}
					>
						Cancel
					</button>
					<button
						class="flex-1 h-11 rounded-xl bg-[#c2564b] text-white text-[15px] font-medium"
						onclick={remove}
					>
						Delete
					</button>
				</div>
			</div>
		</div>
	{/if}
{/if}
