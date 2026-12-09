<script lang="ts">
	import { goto } from '$app/navigation';
	import Field from '$lib/components/Field.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { CARD_CLASS } from '$lib/components/ui.ts';
	import { addMedicationChange, type ChangeFields } from '$lib/data/medications.ts';
	import { dateInputValue, dateOnly, formatDate } from '$lib/dates.ts';
	import type { MedicationChangeKind } from '$lib/jazz.generated.ts';
	import { app } from '$lib/jazz.generated.ts';
	import { CHANGE_KINDS, CHANGE_KIND_LABELS } from '$lib/medications.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { showFailure } from '$lib/stores/toast.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { getDb, QuerySubscription } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	let {
		medicationId = null,
		visitId = null
	}: { medicationId?: string | null; visitId?: string | null } = $props();

	const db = getDb();
	const backPath = $derived(
		visitId ? `/visits/${visitId}` : medicationId ? `/meds/${medicationId}` : '/meds'
	);

	const medications = new QuerySubscription(() =>
		appState.activeProfileId
			? app.medications.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const appointments = new QuerySubscription(() =>
		appState.activeProfileId
			? app.appointments.where({ profile_id: appState.activeProfileId })
			: undefined
	);

	let medId = $state('');
	let apptId = $state('');
	let kind = $state<MedicationChangeKind>('discussed');
	let changeText = $state('');
	let note = $state('');
	let date = $state(dateInputValue(new Date()));
	let loaded = $state(false);
	let error = $state<string | null>(null);
	let invalid = $state(false);
	let saving = $state(false);
	let medSelect = $state<HTMLSelectElement | null>(null);
	let filledFromVisit = false;
	let profileIdAtStart: string | null = appState.activeProfileId;

	const medicationOptions = $derived(
		(medications.current ?? [])
			.slice()
			.sort((a, b) => a.name.localeCompare(b.name))
	);
	const visitOptions = $derived(
		(appointments.current ?? [])
			.slice()
			.sort((a, b) => b.starts_at.getTime() - a.starts_at.getTime())
	);
	const shownMed = $derived(medications.current?.find((row) => row.id === medId) ?? null);
	const shownVisit = $derived(appointments.current?.find((row) => row.id === apptId) ?? null);

	onMount(() => {
		medId = medicationId ?? '';
		apptId = visitId ?? '';
		ui.set({
			title: 'Add change',
			back: backPath,
			actionLabel: 'Save',
			action: save,
			hideTabs: true
		});
	});

	// The screen is usable at once; the preset visit fills the date when it arrives.
	$effect(() => {
		if (loaded) return;
		if (medicationId && medications.current === undefined) return;
		if (visitId && appointments.current === undefined) return;
		if (visitId && shownVisit && !filledFromVisit) {
			date = dateInputValue(shownVisit.starts_at);
			filledFromVisit = true;
		}
		loaded = true;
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
		if (saving || !loaded) return;
		if (!medId) {
			error = 'Choose a medication';
			invalid = true;
			showFailure('Choose a medication', medSelect);
			return;
		}
		invalid = false;
		const day = dateOnly(date);
		if (!profileIdAtStart) {
			error = 'Choose a profile first';
			showFailure('Choose a profile first');
			return;
		}
		const fields: ChangeFields = {
			medication_id: medId,
			appointment_id: apptId,
			kind,
			change_text: changeText,
			note,
			occurred_on: day
		};
		error = null;
		saving = true;
		try {
			addMedicationChange(db, profileIdAtStart, fields);
			void goto(backPath);
		} catch (cause) {
			console.error('Could not save the change', cause);
			error = 'Could not save. Try again.';
			showFailure('Could not save. Try again.');
			saving = false;
		}
	}

	function onSubmit(event: SubmitEvent) {
		event.preventDefault();
		save();
	}

	function segmentClass(active: boolean): string {
		return `h-9 rounded-lg text-[13px] font-medium transition-colors ${
			active
				? 'bg-white dark:bg-white/[0.16] text-black dark:text-white shadow-sm'
				: 'text-black/55 dark:text-white/60'
		}`;
	}
</script>

{#if !loaded}
	<div class="space-y-2 px-4" role="status" aria-label="Loading">
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else if !medicationId && medications.current !== undefined && medicationOptions.length === 0}
	<div class="px-4 pt-6 text-center">
		<div
			class="mx-auto w-14 h-14 rounded-2xl bg-black/[0.035] dark:bg-white/[0.06] flex items-center justify-center text-black/30 dark:text-white/40"
		>
			<Icon name="meds" size={26} />
		</div>
		<p class="mt-4 text-[15px] font-medium text-black dark:text-white">Add a medication first</p>
		<p class="mt-1 text-[13px] mt-muted">A change needs a medicine.</p>
		<button type="button"
			onclick={() => goto('/meds/new')}
			class="mt-5 inline-flex items-center gap-1.5 h-11 px-5 rounded-full bg-accent-fill text-white text-[15px] font-medium"
		>
			<Icon name="plus" size={17} /> New medication
		</button>
	</div>
{:else}
	<form class="px-4 pb-8 space-y-4" onsubmit={onSubmit}>
		<section class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			{#if medicationId}
				<div class="px-4 py-3">
					<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						Medication
					</span>
					<p class="mt-1 text-[16px] text-black dark:text-white">
						{shownMed?.name ?? 'Medication'}
					</p>
				</div>
			{:else}
				<label class="block px-4 py-3">
					<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						Medication
					</span>
					<select
						class="mt-1.5 block w-full bg-transparent text-[16px] text-black dark:text-white focus:outline-none"
						bind:value={medId}
						bind:this={medSelect}
						aria-invalid={invalid || undefined}
					>
						<option value="" disabled>Choose a medication</option>
						{#each medicationOptions as med (med.id)}
							<option value={med.id} class="bg-white dark:bg-[#1c1f1e]">
								{med.name}{med.strength ? ` ${med.strength}` : ''}
							</option>
						{/each}
					</select>
				</label>
			{/if}

			{#if visitId}
				<div class="px-4 py-3">
					<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						Visit
					</span>
					<p class="mt-1 text-[15px] text-black dark:text-white">
						{shownVisit ? `${formatDate(shownVisit.starts_at)} · ${shownVisit.reason}` : 'Visit'}
					</p>
				</div>
			{:else}
				<label class="block px-4 py-3">
					<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						Visit
					</span>
					<select
						class="mt-1.5 block w-full bg-transparent text-[16px] text-black dark:text-white focus:outline-none"
						bind:value={apptId}
					>
						<option value="">No visit</option>
						{#each visitOptions as visit (visit.id)}
							<option value={visit.id} class="bg-white dark:bg-[#1c1f1e]">
								{formatDate(visit.starts_at)} · {visit.reason}
							</option>
						{/each}
					</select>
				</label>
			{/if}
		</section>

		<section class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<div class="px-4 py-3">
				<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					What changed
				</span>
				<div
					class="mt-2 grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06]"
				>
					{#each CHANGE_KINDS as option (option.value)}
						<button
							type="button"
							class={segmentClass(kind === option.value)}
							aria-pressed={kind === option.value}
							onclick={() => (kind = option.value)}
						>
							{CHANGE_KIND_LABELS[option.value]}
						</button>
					{/each}
				</div>
			</div>
			<Field label="Date" type="date" bind:value={date} 			hint="Optional. Leave it blank if you are not sure." />
			<Field
				label="New dosage or frequency"
				bind:value={changeText}
				placeholder="2 puffs, twice a day"
				hint="Optional. Write it in your own words."
			/>
			<Field
				label="Note"
				multiline
				rows={4}
				bind:value={note}
				placeholder="What the doctor said."
			/>
		</section>

		{#if error}
			<p class="px-1 text-[13px] text-[#c2564b]" role="alert">{error}</p>
		{/if}
	</form>
{/if}
