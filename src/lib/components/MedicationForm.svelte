<script lang="ts">
	import { goto, returnOne } from '$lib/nav.ts';
	import DoctorSheet from '$lib/components/DoctorSheet.svelte';
	import Field from '$lib/components/Field.svelte';
	import PharmacySheet from '$lib/components/PharmacySheet.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { CARD_CLASS } from '$lib/components/ui.ts';
	import {
		createMedication,
		stopMedicationWithNote,
		updateMedication,
		type MedicationFields
	} from '$lib/data/medications.ts';
	import { dateInputValue, dateOnly } from '$lib/dates.ts';
	import type { Medication } from '$lib/jazz.generated.ts';
	import { LOOK_COLOURS, LOOK_SHAPES } from '$lib/med-look.ts';
	import MedLook from '$lib/components/MedLook.svelte';
	import noneArt from '$lib/med-look/none.svg?raw';
	import { MED_FORMS, MED_STATUSES } from '$lib/medications.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { showFailure } from '$lib/stores/toast.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { startOnEdit, unsaved } from '$lib/stores/unsaved.svelte.ts';
	import { getDb } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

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
		pharmacy_id: '',
		refills_left: null,
		status: 'active',
		look_shape: '',
		look_color: ''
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
	let prescriberSheet = $state(false);
	let pharmacySheet = $state(false);
	let profileIdAtStart: string | null = appState.activeProfileId;

	const chosenPrescriber = $derived(
		profileData.doctors.find((doctor) => doctor.id === form.prescriber_id) ?? null
	);
	const chosenPharmacy = $derived(
		profileData.pharmacies.find((pharmacy) => pharmacy.id === form.pharmacy_id) ?? null
	);
	// The row is in the store's cache already when the screen opens, so the form
	// draws filled on its first frame. Only a row that has not answered waits.
	const ready = $derived(!editing || !!medication);
	// The picker ends with no shape. It clears the look and reads as the choice
	// when nothing is set.
	const lookChoices = [...LOOK_SHAPES, { value: '', label: strings.medications.shapeNone }];

	const snapshot = () => JSON.stringify([form, start, end, refills]);
	let opening = $state<string | null>(null);
	const dirty = $derived(opening !== null && snapshot() !== opening);

	function startEditing() {
		if (opening === null) opening = snapshot();
	}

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
		form.pharmacy_id = medication.pharmacy_id ?? '';
		form.refills_left = medication.refills_left;
		form.status = medication.status;
		form.look_shape = medication.look_shape ?? '';
		form.look_color = medication.look_color ?? '';
		start = medication.start_date ? dateInputValue(medication.start_date) : '';
		end = medication.end_date ? dateInputValue(medication.end_date) : '';
		refills = medication.refills_left != null ? String(medication.refills_left) : '';
		filled = true;
	});

	$effect(() => {
		if (ui.nav) ui.nav.actionBusy = saving;
	});

	$effect(() => unsaved.mark(dirty));

	// The sheet's Save runs this form's own save, and closes on a refused one.
	onMount(() =>
		unsaved.offerSave(async () => {
			await save();
			return !unsaved.dirty;
		})
	);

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
				const stopped = medication?.status === 'stopped';
				updateMedication(db, id, fields);
				// A status set to Stopped here leaves the same trail as the Stop sheet.
				if (fields.status === 'stopped' && !stopped && medication) {
					stopMedicationWithNote(db, medication.profile_id ?? profileIdAtStart, medication, '');
				}
				await unsaved.saved();
				// One traversal back to the record: the form leaves no step behind.
				returnOne();
			} else {
				const row = createMedication(db, profileIdAtStart, fields);
				await unsaved.saved();
				void goto(`/meds/${row.id}`, { replaceState: true });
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
				? 'bg-white dark:bg-white/[0.16] text-black dark:text-white shadow-sm active:bg-black/[0.06] dark:active:bg-white/[0.22]'
				: 'text-black/55 dark:text-white/60 active:bg-black/[0.04] dark:active:bg-white/[0.08]'
		}`;
	}

	function onStatus(next: MedicationFields['status']) {
		form.status = next;
	}

	function switchClass(active: boolean): string {
		return `flex h-11 items-center justify-center rounded-xl transition-colors ${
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
{:else}
	{#snippet lookPreview()}
		<MedLook shape={form.look_shape} colour={form.look_color} size={22} />
	{/snippet}
	<form class="px-4 pb-8 space-y-4" onsubmit={onSubmit} use:startOnEdit={startEditing}>
		<p class="px-1 text-[13px] mt-muted">{strings.medications.copyPrescription}</p>

		<section class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<Field
				label={strings.medications.nameLabel}
				bind:value={form.name}
				bind:element={nameInput}
				invalid={invalid === 'name'}
				placeholder={strings.medications.namePlaceholder}
				required
				trailing={form.look_shape ? lookPreview : undefined}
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
			<div class="px-4 py-3">
				<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.medications.lookShape}
				</span>
				<div class="mt-2 grid grid-cols-5 gap-1 p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
					{#each lookChoices as option (option.value)}
						<button
							type="button"
							class={switchClass(form.look_shape === option.value)}
							aria-pressed={form.look_shape === option.value}
							aria-label={option.label}
							onclick={() => {
								form.look_shape = option.value;
								if (!option.value) form.look_color = '';
							}}
						>
							{#if option.value}
								<MedLook shape={option.value} colour={form.look_color} size={22} />
							{:else}
								<span
									class="none-look shrink-0 text-black/35 dark:text-white/40"
									aria-hidden="true"
								>
									{@html noneArt}
								</span>
							{/if}
						</button>
					{/each}
				</div>
			</div>
			<div class="px-4 py-3">
				<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.medications.lookColour}
				</span>
				<div class="mt-2 grid grid-cols-6 gap-1 p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
					{#each LOOK_COLOURS as option (option.value)}
						<button
							type="button"
							class={switchClass(form.look_color === option.value)}
							aria-pressed={form.look_color === option.value}
							aria-label={option.label}
							onclick={() => (form.look_color = option.value)}
						>
							<span
								class="h-6 w-6 rounded-full border border-black/10 dark:hidden"
								style="background-color: {option.light.fill}"
							></span>
							<span
								class="hidden h-6 w-6 rounded-full border border-white/15 dark:block"
								style="background-color: {option.dark.fill}"
							></span>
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
				required
			/>
			<Field
				label={strings.medications.frequencyLabel}
				bind:value={form.frequency}
				bind:element={frequencyInput}
				invalid={invalid === 'frequency'}
				placeholder={strings.medications.frequencyPlaceholder}
				autocapitalize="off"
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
			<div class="px-4 py-3">
				<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.medications.prescriberLabel}
				</span>
				<button
					type="button"
					onclick={() => (prescriberSheet = true)}
					class="mt-1.5 flex min-h-11 w-full items-center gap-2 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
				>
					<span
						class="min-w-0 flex-1 truncate text-[16px] {chosenPrescriber
							? 'text-black dark:text-white'
							: 'text-black/40 dark:text-white/40'}"
					>
						{chosenPrescriber
							? strings.medications.prescriberOption(
									chosenPrescriber.name,
									chosenPrescriber.specialty
								)
							: strings.medications.noPrescriber}
					</span>
					<Icon name="chevron-down" size={18} class="shrink-0 text-icon-muted" />
				</button>
			</div>
			<div class="px-4 py-3">
				<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.medications.pharmacyLabel}
				</span>
				<div class="mt-1.5 flex items-center gap-1">
					<button
						type="button"
						onclick={() => (pharmacySheet = true)}
						class="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
					>
						<span
							class="min-w-0 flex-1 truncate text-[16px] {chosenPharmacy
								? 'text-black dark:text-white'
								: 'text-black/40 dark:text-white/40'}"
						>
							{chosenPharmacy ? chosenPharmacy.name : strings.pharmacies.noPharmacy}
						</span>
						<Icon name="chevron-down" size={18} class="shrink-0 text-icon-muted" />
					</button>
					{#if chosenPharmacy}
						<button
							type="button"
							class="flex h-11 w-11 shrink-0 items-center justify-center text-icon-muted active:bg-black/[0.05] dark:active:bg-white/[0.08]"
							aria-label={strings.a11y.clearField(strings.medications.pharmacyLabel)}
							onclick={() => (form.pharmacy_id = '')}
						>
							<Icon name="close" size={16} />
						</button>
					{/if}
				</div>
			</div>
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
			</section>
		{/if}

		{#if error}
			<p class="px-1 text-[13px] text-[#c2564b]" role="alert">{error}</p>
		{/if}
	</form>
{/if}

<DoctorSheet
	bind:open={prescriberSheet}
	selected={form.prescriber_id ? [form.prescriber_id] : []}
	allowNone
	noneLabel={strings.medications.noPrescriber}
	onPick={(picked) => (form.prescriber_id = picked.id)}
	onClear={() => (form.prescriber_id = '')}
/>

<PharmacySheet
	bind:open={pharmacySheet}
	selected={form.pharmacy_id ? [form.pharmacy_id] : []}
	onPick={(picked) => (form.pharmacy_id = picked.id)}
/>

<style>
	.none-look :global(svg) {
		display: block;
		width: 22px;
		height: 22px;
	}
</style>
