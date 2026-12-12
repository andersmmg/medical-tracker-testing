<script lang="ts">
	import { goto, returnOne } from '$lib/nav.ts';
	import DoctorSheet from '$lib/components/DoctorSheet.svelte';
	import Field from '$lib/components/Field.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import SeverityPicker from '$lib/components/SeverityPicker.svelte';
	import { CARD_CLASS } from '$lib/components/ui.ts';
	import {
		CONCERN_STATUSES,
		clampSeverity
	} from '$lib/concerns.ts';
	import {
		createConcern,
		ensureDefaultCategories,
		setConcernDoctors,
		updateConcern,
		type ConcernFields
	} from '$lib/data/concerns.ts';
	import { dateInputValue, dateOnly } from '$lib/dates.ts';
	import type { Concern, Doctor } from '$lib/jazz.generated.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { showFailure } from '$lib/stores/toast.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { startOnEdit, unsaved } from '$lib/stores/unsaved.svelte.ts';
	import { getDb } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	let {
		concern = null,
		id = null
	}: { concern?: Concern | null; id?: string | null } = $props();

	const db = getDb();
	const editing = $derived(id !== null);
	const backPath = $derived(editing ? `/concerns/${id}` : '/concerns');

	const categories = $derived(profileData.concernCategories);
	const doctors = $derived(profileData.doctors);
	const concernDoctors = $derived(profileData.concernDoctors);

	let form = $state<ConcernFields>({
		title: '',
		category_id: '',
		severity: 3,
		status: 'active',
		started_on: null,
		notes: ''
	});
	let started = $state('');
	let doctorIds = $state<string[]>([]);
	let doctorSheet = $state(false);
	let loaded = $state(false);
	let error = $state<string | null>(null);
	let invalid = $state(false);
	let saving = $state(false);
	let titleInput = $state<HTMLInputElement | null>(null);
	let profileIdAtStart: string | null = appState.activeProfileId;

	const snapshot = () => JSON.stringify([form, started, [...doctorIds].sort()]);
	let opening = $state<string | null>(null);
	const dirty = $derived(opening !== null && snapshot() !== opening);

	function startEditing() {
		if (opening === null) opening = snapshot();
	}

	const categoryOptions = $derived(
		categories.slice().sort((a, b) => a.sort_order - b.sort_order)
	);
	const selectedDoctors = $derived(
		doctorIds
			.map((doctorId) => doctors.find((doctor) => doctor.id === doctorId))
			.filter((doctor): doctor is Doctor => !!doctor)
	);
	const hasDoctors = $derived(
		doctors.some((doctor) => !doctor.archived) || doctorIds.length > 0
	);

	onMount(() =>
		ui.set({
			title: editing ? strings.concerns.editTitle : strings.concerns.newTitle,
			back: backPath,
			actionLabel: strings.concerns.save,
			action: save,
			hideTabs: true
		})
	);

	onMount(() => () => unsaved.reset());

	$effect(() => {
		if (loaded) return;
		if (editing) {
			if (!concern) return;
			form.title = concern.title;
			form.category_id = concern.category_id;
			form.severity = concern.severity;
			form.status = concern.status;
			form.notes = concern.notes ?? '';
			started = concern.started_on ? dateInputValue(concern.started_on) : '';
			doctorIds = concernDoctors
				.filter((tag) => tag.concern_id === concern.id)
				.map((tag) => tag.doctor_id);
			loaded = true;
			return;
		}
		if (!profileData.loaded) return;
		// New profile with no categories yet: lay down the starting list first.
		if (categories.length === 0) {
			if (appState.canEdit && appState.activeProfileId) {
				ensureDefaultCategories(db, appState.activeProfileId);
			}
			return;
		}
		if (!form.category_id) form.category_id = categoryOptions[0]?.id ?? '';
		loaded = true;
	});

	$effect(() => unsaved.mark(dirty));

	// The sheet's Save runs this form's own save, and closes on a refused one.
	onMount(() =>
		unsaved.offerSave(async () => {
			await save();
			return !unsaved.dirty;
		})
	);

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
		if (saving || !loaded) return;
		if (!form.title.trim()) {
			error = strings.concerns.errorTitle;
			invalid = true;
			showFailure(strings.concerns.errorTitle, titleInput);
			return;
		}
		if (!form.category_id) {
			error = strings.concerns.errorCategory;
			showFailure(strings.concerns.errorCategory);
			return;
		}
		if (!profileIdAtStart) {
			error = strings.concerns.errorProfile;
			showFailure(strings.concerns.errorProfile);
			return;
		}
		invalid = false;
		const fields: ConcernFields = {
			...form,
			severity: clampSeverity(form.severity),
			started_on: started ? dateOnly(started) : null
		};
		error = null;
		saving = true;
		try {
			if (editing && id) {
				updateConcern(db, id, fields);
				const current = concernDoctors.filter((tag) => tag.concern_id === id);
				setConcernDoctors(db, profileIdAtStart, id, doctorIds, current);
				await unsaved.saved();
				// One traversal back to the record: the form leaves no step behind.
				returnOne();
			} else {
				const row = createConcern(db, profileIdAtStart, fields);
				if (doctorIds.length > 0) {
					setConcernDoctors(db, profileIdAtStart, row.id, doctorIds, []);
				}
				await unsaved.saved();
				void goto(`/concerns/${row.id}`, { replaceState: true });
			}
		} catch (cause) {
			console.error('Could not save the concern', cause);
			error = strings.concerns.errorSave;
			showFailure(strings.concerns.errorSave);
			saving = false;
		}
	}

	function onSubmit(event: SubmitEvent) {
		event.preventDefault();
		save();
	}

	function toggleDoctor(doctorId: string) {
		doctorIds = doctorIds.includes(doctorId)
			? doctorIds.filter((value) => value !== doctorId)
			: [...doctorIds, doctorId];
	}

	function segmentClass(active: boolean): string {
		return `h-9 rounded-lg text-[13px] font-medium transition-colors ${
			active
				? 'bg-white dark:bg-white/[0.16] text-black dark:text-white shadow-sm active:bg-black/[0.06] dark:active:bg-white/[0.22]'
				: 'text-black/55 dark:text-white/60 active:bg-black/[0.04] dark:active:bg-white/[0.08]'
		}`;
	}
</script>

{#if !loaded}
	<div class="space-y-2 px-4" role="status" aria-label={strings.concerns.loading}>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else}
	<form class="px-4 pb-8 space-y-4" onsubmit={onSubmit} use:startOnEdit={startEditing}>
		<section class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<Field
				label={strings.concerns.title}
				bind:value={form.title}
				bind:element={titleInput}
				invalid={invalid}
				placeholder={strings.concerns.titlePlaceholder}
				required
			/>
			<label class="block px-4 py-3">
				<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.concerns.category}
				</span>
				<select
					class="mt-1.5 block w-full bg-transparent text-[16px] text-black dark:text-white focus:outline-none"
					bind:value={form.category_id}
				>
					{#each categoryOptions as category (category.id)}
						<option value={category.id} class="bg-white dark:bg-[#1c1f1e]">
							{category.name}
						</option>
					{/each}
				</select>
			</label>
		</section>

		<section class="{CARD_CLASS} px-4 py-3">
			<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
				{strings.concerns.severityNow}
			</span>
			<div class="mt-2">
				<SeverityPicker bind:value={form.severity} />
			</div>
		</section>

		{#if editing}
			<section class="{CARD_CLASS} px-4 py-3">
				<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.concerns.status}
				</span>
				<div class="mt-2 grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
					{#each CONCERN_STATUSES as option (option.value)}
						<button
							type="button"
							class={segmentClass(form.status === option.value)}
							aria-pressed={form.status === option.value}
							onclick={() => (form.status = option.value)}
						>
							{option.label}
						</button>
					{/each}
				</div>
			</section>
		{/if}

		<section class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<Field
				label={strings.concerns.started}
				type="date"
				bind:value={started}
				hint={strings.concerns.optional}
			/>
			<Field
				label={strings.concerns.notes}
				multiline
				rows={4}
				bind:value={form.notes}
				placeholder={strings.concerns.notesPlaceholder}
			/>
		</section>

		<section class="{CARD_CLASS} px-4 py-3">
			<div class="flex items-center justify-between gap-3">
				<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.concerns.doctors}
				</span>
				<button
					type="button"
					onclick={() => (doctorSheet = true)}
					class="relative -mr-1 -my-1.5 inline-flex h-8 items-center px-1 text-[13px] font-medium text-accent active:bg-black/[0.03] after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] dark:active:bg-white/[0.05]"
				>
					{strings.concerns.addDoctors}
				</button>
			</div>
			{#if selectedDoctors.length > 0}
				<div class="mt-3 flex flex-wrap gap-x-2 gap-y-2">
					{#each selectedDoctors as doctor (doctor.id)}
						<button
							type="button"
							class="inline-flex h-11 items-center gap-1.5 rounded-full border border-black/[0.1] px-3.5 text-[13px] font-medium text-black/70 active:bg-black/[0.03] dark:border-white/[0.14] dark:text-white/75 dark:active:bg-white/[0.05]"
							aria-label={strings.concerns.removeDoctor(doctor.name)}
							onclick={() => toggleDoctor(doctor.id)}
						>
							{doctor.name}
							<Icon name="close" size={13} />
						</button>
					{/each}
				</div>
			{:else if !hasDoctors}
				<p class="mt-2 text-[13px] mt-muted">{strings.concerns.noDoctors}</p>
			{/if}
			{#if hasDoctors}
				<p class="mt-2 text-[11px] mt-muted">{strings.concerns.optional}</p>
			{/if}
		</section>

		{#if error}
			<p class="px-1 text-[13px] text-[#c2564b]" role="alert">{error}</p>
		{/if}
	</form>
{/if}

<DoctorSheet
	bind:open={doctorSheet}
	multi
	selected={doctorIds}
	onToggle={(picked) => toggleDoctor(picked.id)}
/>
