<script lang="ts">
	import { goto } from '$app/navigation';
	import Field from '$lib/components/Field.svelte';
	import { byName, CARD_CLASS } from '$lib/components/ui.ts';
	import {
		createMedication,
		updateMedication,
		type MedicationFields
	} from '$lib/data/medications.ts';
	import { dateInputValue, dateOnly } from '$lib/dates.ts';
	import type { Medication } from '$lib/jazz.generated.ts';
	import { MED_FORMS, MED_STATUSES } from '$lib/medications.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { showFailure } from '$lib/stores/toast.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { unsaved } from '$lib/stores/unsaved.svelte.ts';
	import { getDb } from 'jazz-tools/svelte';
	import { onMount, tick } from 'svelte';

	let {
		medication = null,
		id = null
	}: { medication?: Medication | null; id?: string | null } = $props();

	const db = getDb();
	const editing = $derived(id !== null);
	const backPath = $derived(editing ? `/meds/${id}` : '/meds');

	let form = $state<MedicationFields>({
		name: '',
		strength: '',
		form: 'tablet',
		dosage: '',
		frequency: '',
		start_date: null,
		end_date: null,
		prescriber_id: '',
		pharmacy: '',
		refills_left: null,
		status: 'active',
		stop_reason: ''
	});
	let start = $state('');
	let end = $state('');
	let refills = $state('');
	let filled = $state(false);
	let error = $state<string | null>(null);
	let invalid = $state<string | null>(null);
	let saving = $state(false);
	let nameInput = $state<HTMLInputElement | null>(null);
	let dosageInput = $state<HTMLInputElement | null>(null);
	let frequencyInput = $state<HTMLInputElement | null>(null);
	let profileIdAtStart: string | null = appState.activeProfileId;

	const doctorOptions = $derived(
		profileData.doctors
			.filter((doc) => !doc.archived || doc.id === form.prescriber_id)
			.sort(byName)
	);
	// The row is in the store's cache already when the screen opens, so the form
	// draws filled on its first frame. Only a row that has not answered waits.
	const ready = $derived(!editing || !!medication);

	const snapshot = () => JSON.stringify([form, start, end, refills]);
	let opening = $state<string | null>(null);
	const dirty = $derived(opening !== null && snapshot() !== opening);

	onMount(() =>
		ui.set({
			title: editing ? strings.medications.editMedication : strings.medications.newMedication,
			back: backPath,
			actionLabel: strings.nav.save,
			action: save,
			hideTabs: true
		})
	);

	onMount(() => () => unsaved.reset());

	// The edit route renders at once, then the row arrives from the local store.
	$effect(() => {
		if (!editing) {
			filled = true;
			return;
		}
		if (filled || !medication) return;
		form.name = medication.name;
		form.strength = medication.strength ?? '';
		form.form = medication.form;
		form.dosage = medication.dosage;
		form.frequency = medication.frequency;
		form.prescriber_id = medication.prescriber_id ?? '';
		form.pharmacy = medication.pharmacy ?? '';
		form.refills_left = medication.refills_left;
		form.status = medication.status;
		form.stop_reason = medication.stop_reason ?? '';
		start = medication.start_date ? dateInputValue(medication.start_date) : '';
		end = medication.end_date ? dateInputValue(medication.end_date) : '';
		refills = medication.refills_left != null ? String(medication.refills_left) : '';
		filled = true;
	});

	$effect(() => {
		if (ui.nav) ui.nav.actionBusy = saving;
	});

	$effect(() => {
		if (!ready || opening !== null) return;
		void tick().then(() => {
			if (opening === null) opening = snapshot();
		});
	});

	$effect(() => unsaved.mark(dirty));

	// A viewer has no place on this screen.
	$effect(() => {
		if (!appState.loading && appState.role && !appState.canEdit) void goto(backPath);
	});

	// A profile switch in the middle of a form would save to the wrong profile.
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
		if (!form.name.trim()) {
			error = strings.medications.errorName;
			invalid = 'name';
			showFailure(strings.medications.errorName, nameInput);
			return;
		}
		if (!form.dosage.trim()) {
			error = strings.medications.errorDosage;
			invalid = 'dosage';
			showFailure(strings.medications.errorDosage, dosageInput);
			return;
		}
		if (!form.frequency.trim()) {
			error = strings.medications.errorFrequency;
			invalid = 'frequency';
			showFailure(strings.medications.errorFrequency, frequencyInput);
			return;
		}
		let refillsLeft: number | null = null;
		if (refills.trim()) {
			refillsLeft = Number.parseInt(refills, 10);
			if (!Number.isFinite(refillsLeft) || refillsLeft < 0) {
				error = strings.medications.errorRefills;
				invalid = null;
				showFailure(strings.medications.errorRefills);
				return;
			}
		}
		if (!profileIdAtStart) {
			error = strings.medications.errorChooseProfile;
			showFailure(strings.medications.errorChooseProfile);
			return;
		}
		invalid = null;

		const fields: MedicationFields = {
			...form,
			// Keep the raw text, trim only the ends.
			strength: form.strength,
			dosage: form.dosage,
			frequency: form.frequency,
			start_date: start ? dateOnly(start) : null,
			end_date: end ? dateOnly(end) : null,
			refills_left: refillsLeft
		};

		error = null;
		saving = true;
		try {
			if (editing && id) {
				updateMedication(db, id, fields);
				await unsaved.saved();
				void goto(`/meds/${id}`, { replaceState: true });
			} else {
				const row = createMedication(db, profileIdAtStart, fields);
				await unsaved.saved();
				void goto(`/meds/${row.id}`);
			}
		} catch (cause) {
			console.error('Could not save the medication', cause);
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
				? 'bg-white dark:bg-white/[0.16] text-black dark:text-white shadow-sm'
				: 'text-black/55 dark:text-white/60'
		}`;
	}

	function onStatus(next: MedicationFields['status']) {
		form.status = next;
		if (next !== 'stopped') form.stop_reason = '';
	}
</script>

{#if !ready}
	<div class="space-y-2 px-4" role="status" aria-label={strings.medications.loadingAria}>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else}
	<form class="px-4 pb-8 space-y-4" onsubmit={onSubmit}>
		<p class="px-1 text-[13px] mt-muted">{strings.medications.copyPrescription}</p>

		<section class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<Field
				label={strings.medications.nameLabel}
				bind:value={form.name}
				bind:element={nameInput}
				invalid={invalid === 'name'}
				placeholder={strings.medications.namePlaceholder}
				required
			/>
			<Field
				label={strings.medications.strengthLabel}
				bind:value={form.strength}
				placeholder={strings.medications.strengthPlaceholder}
			/>
			<div class="px-4 py-3">
				<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.medications.formLabel}
				</span>
				<div
					class="mt-2 grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06]"
				>
					{#each MED_FORMS as option (option.value)}
						<button
							type="button"
							class={segmentClass(form.form === option.value)}
							aria-pressed={form.form === option.value}
							onclick={() => (form.form = option.value)}
						>
							{option.label}
						</button>
					{/each}
				</div>
			</div>
		</section>

		<section class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<Field
				label={strings.medications.dosageLabel}
				bind:value={form.dosage}
				bind:element={dosageInput}
				invalid={invalid === 'dosage'}
				placeholder={strings.medications.dosagePlaceholder}
				hint={strings.medications.dosageHint}
				required
			/>
			<Field
				label={strings.medications.frequencyLabel}
				bind:value={form.frequency}
				bind:element={frequencyInput}
				invalid={invalid === 'frequency'}
				placeholder={strings.medications.frequencyPlaceholder}
				required
			/>
		</section>

		<section class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<Field
				label={strings.medications.startDateLabel}
				type="date"
				bind:value={start}
				hint={strings.medications.startDateHint}
			/>
			<Field
				label={strings.medications.endDateLabel}
				type="date"
				bind:value={end}
				hint={strings.medications.endDateHint}
			/>
		</section>

		<section class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<label class="block px-4 py-3">
				<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.medications.prescriberLabel}
				</span>
				<select
					class="mt-1.5 block w-full bg-transparent text-[16px] text-black dark:text-white focus:outline-none"
					bind:value={form.prescriber_id}
				>
					<option value="">{strings.medications.noPrescriber}</option>
					{#each doctorOptions as doctor (doctor.id)}
						<option value={doctor.id} class="bg-white dark:bg-[#1c1f1e]">
							{strings.medications.prescriberOption(doctor.name, doctor.specialty)}
						</option>
					{/each}
				</select>
			</label>
			<Field
				label={strings.medications.pharmacyLabel}
				bind:value={form.pharmacy}
				placeholder={strings.medications.pharmacyPlaceholder}
			/>
			<Field
				label={strings.medications.refillsLabel}
				type="number"
				inputmode="numeric"
				bind:value={refills}
				placeholder={strings.medications.refillsPlaceholder}
				hint={strings.medications.refillsHint}
			/>
		</section>

		{#if editing}
			<section class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
				<div class="px-4 py-3">
					<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						{strings.medications.statusLabel}
					</span>
					<div
						class="mt-2 grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06]"
					>
						{#each MED_STATUSES as option (option.value)}
							<button
								type="button"
								class={segmentClass(form.status === option.value)}
								aria-pressed={form.status === option.value}
								onclick={() => onStatus(option.value)}
							>
								{option.label}
							</button>
						{/each}
					</div>
				</div>
				{#if form.status === 'stopped'}
					<Field
						label={strings.medications.stopReasonLabel}
						bind:value={form.stop_reason}
						placeholder={strings.medications.reasonPlaceholder}
						hint={strings.medications.optionalHint}
					/>
				{/if}
			</section>
		{/if}

		{#if error}
			<p class="px-1 text-[13px] text-[#c2564b]" role="alert">{error}</p>
		{/if}
	</form>
{/if}
