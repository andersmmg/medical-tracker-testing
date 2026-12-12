<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import Field from '$lib/components/Field.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import MedLook from '$lib/components/MedLook.svelte';
	import { CARD_CLASS } from '$lib/components/ui.ts';
	import { addMedicationChange, type ChangeFields } from '$lib/data/medications.ts';
	import { dateInputValue, dateOnly, formatDate } from '$lib/dates.ts';
	import type { MedicationChangeKind } from '$lib/jazz.generated.ts';
	import { hasLook } from '$lib/med-look.ts';
	import { CHANGE_KINDS, CHANGE_KIND_LABELS } from '$lib/medications.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { showFailure } from '$lib/stores/toast.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { startOnEdit, unsaved } from '$lib/stores/unsaved.svelte.ts';
	import { getDb } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	let {
		medicationId = null,
		visitId = null
	}: { medicationId?: string | null; visitId?: string | null } = $props();

	const db = getDb();
	const backPath = $derived(
		visitId ? `/visits/${visitId}` : medicationId ? `/meds/${medicationId}` : '/meds'
	);

	let medId = $state('');
	let apptId = $state('');
	let kind = $state<MedicationChangeKind>('discussed');
	let changeText = $state('');
	let newDosage = $state('');
	let newFrequency = $state('');
	let doseFilledFor = $state<string | null>(null);
	let note = $state('');
	let date = $state(dateInputValue(new Date()));
	let error = $state<string | null>(null);
	let invalid = $state(false);
	let saving = $state(false);
	let medSelect = $state<HTMLSelectElement | null>(null);
	let filledFromVisit = false;
	let profileIdAtStart: string | null = appState.activeProfileId;

	const medicationOptions = $derived(
		profileData.medications.slice().sort((a, b) => a.name.localeCompare(b.name))
	);
	const visitOptions = $derived(
		profileData.appointments
			.slice()
			.sort((a, b) => b.starts_at.getTime() - a.starts_at.getTime())
	);
	const shownMed = $derived(profileData.medications.find((row) => row.id === medId) ?? null);
	const shownVisit = $derived(profileData.appointments.find((row) => row.id === apptId) ?? null);
	// The store's rows are already there on a profile it has opened, so the form
	// only waits on a profile that has not answered yet.
	const ready = $derived(profileData.loaded);

	const snapshot = () =>
		JSON.stringify([medId, apptId, kind, changeText, newDosage, newFrequency, note, date]);
	let opening = $state<string | null>(null);
	const dirty = $derived(opening !== null && snapshot() !== opening);

	function startEditing() {
		if (opening === null) opening = snapshot();
	}

	onMount(() => {
		medId = medicationId ?? '';
		apptId = visitId ?? '';
		ui.set({
			title: strings.medications.addChange,
			back: backPath,
			actionLabel: strings.nav.save,
			action: save,
			hideTabs: true
		});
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

	// The preset visit fills the date once its row is there.
	$effect(() => {
		if (!profileData.loaded || !visitId || !shownVisit || filledFromVisit) return;
		date = dateInputValue(shownVisit.starts_at);
		filledFromVisit = true;
	});

	// A new dose starts from what the medication says now, so only the changed
	// half has to be typed.
	$effect(() => {
		if (kind !== 'dose_changed' || !shownMed || doseFilledFor === shownMed.id) return;
		newDosage = shownMed.dosage;
		newFrequency = shownMed.frequency;
		doseFilledFor = shownMed.id;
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

	async function save() {
		if (saving || !ready) return;
		if (!medId) {
			error = strings.medications.errorChooseMedication;
			invalid = true;
			showFailure(strings.medications.errorChooseMedication, medSelect);
			return;
		}
		invalid = false;
		const day = dateOnly(date);
		if (!profileIdAtStart) {
			error = strings.medications.errorChooseProfile;
			showFailure(strings.medications.errorChooseProfile);
			return;
		}
		const fields: ChangeFields = {
			medication_id: medId,
			appointment_id: apptId,
			kind,
			change_text:
				kind === 'dose_changed' ? [newDosage, newFrequency].filter(Boolean).join(' · ') : changeText,
			new_dosage: kind === 'dose_changed' ? newDosage : '',
			new_frequency: kind === 'dose_changed' ? newFrequency : '',
			note,
			occurred_on: day
		};
		error = null;
		saving = true;
		try {
			addMedicationChange(db, profileIdAtStart, fields, shownMed);
			await unsaved.saved();
			// The form leaves no step behind: one back leaves the whole flow.
			void goto(backPath, { replaceState: true });
		} catch (cause) {
			console.error('Could not save the change', cause);
			error = strings.medications.errorSave;
			showFailure(strings.medications.errorSave);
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
				? 'bg-white dark:bg-white/[0.16] text-black dark:text-white shadow-sm active:bg-black/[0.06] dark:active:bg-white/[0.22]'
				: 'text-black/55 dark:text-white/60 active:bg-black/[0.04] dark:active:bg-white/[0.08]'
		}`;
	}
</script>

{#if !ready}
	<div class="space-y-2 px-4" role="status" aria-label={strings.medications.loadingAria}>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else if !medicationId && medicationOptions.length === 0}
	<div class="px-4 pt-6 text-center">
		<div
			class="mx-auto w-14 h-14 rounded-2xl bg-black/[0.035] dark:bg-white/[0.06] flex items-center justify-center text-icon-muted"
		>
			<Icon name="meds" size={26} />
		</div>
		<p class="mt-4 text-[15px] font-medium text-black dark:text-white">
			{strings.medications.addFirstMedication}
		</p>
		<p class="mt-1 text-[13px] mt-muted">{strings.medications.addFirstMedicationText}</p>
		<button type="button"
			onclick={() => goto('/meds/new')}
			class="mt-5 inline-flex items-center gap-1.5 h-11 px-5 rounded-full bg-accent-fill text-white text-[15px] font-medium active:brightness-95"
		>
			<Icon name="plus" size={17} /> {strings.medications.newMedication}
		</button>
	</div>
{:else}
	<form class="px-4 pb-8 space-y-4" onsubmit={onSubmit} use:startOnEdit={startEditing}>
		<section class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			{#if medicationId}
				<div class="px-4 py-3">
					<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						{strings.medications.medicationLabel}
					</span>
					<p class="mt-1 flex items-center gap-1.5 text-[16px] text-black dark:text-white">
						{#if shownMed && hasLook(shownMed)}<MedLook shape={shownMed.look_shape} colour={shownMed.look_color} size={15} />{/if}
						{shownMed?.name ?? strings.medications.medicationLabel}
					</p>
				</div>
			{:else}
				<label class="block px-4 py-3">
					<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						{strings.medications.medicationLabel}
					</span>
					<select
						class="mt-1.5 block w-full bg-transparent text-[16px] text-black dark:text-white focus:outline-none"
						bind:value={medId}
						bind:this={medSelect}
						aria-invalid={invalid || undefined}
					>
						<option value="" disabled>{strings.medications.chooseMedication}</option>
						{#each medicationOptions as med (med.id)}
							<option value={med.id} class="bg-white dark:bg-[#1c1f1e]">
								{strings.medications.nameWithStrength(med.name, med.strength)}
							</option>
						{/each}
					</select>
				</label>
			{/if}

			{#if visitId}
				<div class="px-4 py-3">
					<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						{strings.medications.visitLabel}
					</span>
					<p class="mt-1 text-[15px] text-black dark:text-white">
						{shownVisit
							? strings.common.visitLine(formatDate(shownVisit.starts_at), shownVisit.reason)
							: strings.medications.visitFallback}
					</p>
				</div>
			{:else}
				<label class="block px-4 py-3">
					<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						{strings.medications.visitLabel}
					</span>
					<select
						class="mt-1.5 block w-full bg-transparent text-[16px] text-black dark:text-white focus:outline-none"
						bind:value={apptId}
					>
						<option value="">{strings.medications.noVisit}</option>
						{#each visitOptions as visit (visit.id)}
							<option value={visit.id} class="bg-white dark:bg-[#1c1f1e]">
								{strings.common.visitLine(formatDate(visit.starts_at), visit.reason)}
							</option>
						{/each}
					</select>
				</label>
			{/if}
		</section>

		<section class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<div class="px-4 py-3">
				<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.medications.whatChanged}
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
			<Field
				label={strings.medications.changeDateLabel}
				type="date"
				bind:value={date}
				hint={strings.medications.changeDateHint}
			/>
			{#if kind === 'dose_changed'}
				<Field
					label={strings.medications.dosageLabel}
					bind:value={newDosage}
					placeholder={strings.medications.dosagePlaceholder}
				/>
				<Field
					label={strings.medications.frequencyLabel}
					bind:value={newFrequency}
					placeholder={strings.medications.frequencyPlaceholder}
				/>
			{:else}
				<Field
					label={strings.medications.changeTextLabel}
					bind:value={changeText}
					placeholder={strings.medications.changeTextPlaceholder}
					hint={strings.medications.changeTextHint}
				/>
			{/if}
			<Field
				label={strings.medications.changeNoteLabel}
				multiline
				rows={4}
				bind:value={note}
				placeholder={kind === 'stopped'
					? strings.medications.stopNotePlaceholder
					: strings.medications.changeNotePlaceholder}
			/>
		</section>

		{#if error}
			<p class="px-1 text-[13px] text-[#c2564b]" role="alert">{error}</p>
		{/if}
	</form>
{/if}
