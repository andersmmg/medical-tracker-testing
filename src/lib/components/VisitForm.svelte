<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import { page } from '$app/stores';
	import Field from '$lib/components/Field.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { byName, CARD_CLASS, SEGMENT_GROUP_CLASS, segmentClass } from '$lib/components/ui.ts';
	import {
		createAppointment,
		updateAppointment,
		type AppointmentFields
	} from '$lib/data/appointments.ts';
	import {
		combineDateTime,
		dateInputValue,
		dateOnly,
		timeInputValue,
		VISIT_KIND_LABELS,
		VISIT_STATUS_LABELS
	} from '$lib/dates.ts';
	import type { Appointment, AppointmentStatus } from '$lib/jazz.generated.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import { showFailure } from '$lib/stores/toast.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { startOnEdit, unsaved } from '$lib/stores/unsaved.svelte.ts';
	import { getDb } from 'jazz-tools/svelte';
	import { onMount, untrack } from 'svelte';

	let {
		visit = null,
		id = null
	}: { visit?: Appointment | null; id?: string | null } = $props();

	const db = getDb();
	const editing = $derived(id !== null);
	const backPath = $derived(editing ? `/visits/${id}` : '/visits');
	const presetDoctor = $page.url.searchParams.get('doctor') ?? '';

	const doctors = $derived(profileData.doctors);

	const defaultDate = new Date();
	defaultDate.setSeconds(0, 0);
	defaultDate.setMinutes(defaultDate.getMinutes() > 30 ? 60 : 30);

	// The store hands the visit over before the first frame, so an edit opens
	// with its fields already filled. The snapshot is read once on purpose: the
	// fields below own the values from here on.
	const snapshot = untrack(() => (id !== null ? visit : null));
	let doctorId = $state(snapshot?.doctor_id ?? presetDoctor);
	let date = $state(dateInputValue(snapshot?.starts_at ?? defaultDate));
	let time = $state(timeInputValue(snapshot?.starts_at ?? defaultDate));
	let duration = $state(snapshot?.duration_minutes ? String(snapshot.duration_minutes) : '');
	let kind = $state<AppointmentFields['kind']>(snapshot?.kind ?? 'in_person');
	let reason = $state(snapshot?.reason ?? '');
	let status = $state<AppointmentStatus>(snapshot?.status ?? 'upcoming');
	let notes = $state(snapshot?.notes ?? '');
	let followUp = $state(snapshot?.follow_up_on ? dateInputValue(snapshot.follow_up_on) : '');
	let loaded = $state(untrack(() => snapshot !== null || id === null));
	let error = $state<string | null>(null);
	let invalid = $state<string | null>(null);
	let saving = $state(false);
	let doctorSelect = $state<HTMLSelectElement | null>(null);
	let dateInput = $state<HTMLInputElement | null>(null);
	let reasonInput = $state<HTMLInputElement | null>(null);
	let profileIdAtStart: string | null = appState.activeProfileId;

	const options = $derived(
		doctors.filter((d) => !d.archived || d.id === doctorId).sort(byName)
	);
	const hasDoctors = $derived(doctors.some((d) => !d.archived) || !!doctorId);

	// The form as it opened: the person is warned only when it differs now.
	const formValues = () =>
		JSON.stringify([doctorId, date, time, duration, kind, reason, status, notes, followUp]);
	let opening = $state<string | null>(null);
	const dirty = $derived(opening !== null && formValues() !== opening);

	/** The values before the first change: a doctor picked for the person is part of them. */
	function startEditing() {
		if (opening === null) opening = formValues();
	}

	onMount(() =>
		ui.set({
			title: editing ? strings.visits.editTitle : strings.visits.newVisit,
			back: backPath,
			actionLabel: strings.visits.save,
			action: save,
			hideTabs: true
		})
	);

	onMount(() => () => unsaved.reset());

	// The edit route renders at once, then the visit arrives from the local store.
	$effect(() => {
		if (!editing) {
			loaded = true;
			return;
		}
		if (loaded || !visit) return;
		doctorId = visit.doctor_id;
		date = dateInputValue(visit.starts_at);
		time = timeInputValue(visit.starts_at);
		duration = visit.duration_minutes ? String(visit.duration_minutes) : '';
		kind = visit.kind;
		reason = visit.reason;
		status = visit.status;
		notes = visit.notes ?? '';
		followUp = visit.follow_up_on ? dateInputValue(visit.follow_up_on) : '';
		loaded = true;
	});

	// One doctor in the profile? Pick it.
	$effect(() => {
		if (!loaded || doctorId || options.length !== 1) return;
		doctorId = options[0].id;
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

	function fail(message: string, field: string, element: HTMLElement | null) {
		error = message;
		invalid = field;
		showFailure(message, element);
	}

	async function save() {
		if (saving || !loaded) return;
		if (!doctorId) {
			fail(strings.visits.pickADoctor, 'doctor', doctorSelect);
			return;
		}
		const startsAt = combineDateTime(date, time);
		if (!startsAt) {
			fail(strings.visits.pickADate, 'date', dateInput);
			return;
		}
		const minutes = duration.trim() ? Number.parseInt(duration, 10) : null;
		if (minutes !== null && (!Number.isFinite(minutes) || minutes <= 0)) {
			fail(strings.visits.setMinutes, 'duration', null);
			return;
		}
		if (!profileIdAtStart) {
			error = strings.visits.chooseProfileFirst;
			showFailure(strings.visits.chooseProfileFirstShort);
			return;
		}
		invalid = null;

		const fields: AppointmentFields = {
			doctor_id: doctorId,
			starts_at: startsAt,
			duration_minutes: minutes,
			kind,
			reason,
			status,
			notes,
			follow_up_on: followUp ? dateOnly(followUp) : null
		};

		error = null;
		saving = true;
		try {
			if (editing && id) {
				updateAppointment(db, id, fields);
				await unsaved.saved();
				// Replace the edit entry, so back leaves the record instead of re-entering the form.
				void goto(`/visits/${id}`, { replaceState: true });
			} else {
				const row = createAppointment(db, profileIdAtStart, fields);
				await unsaved.saved();
				void goto(`/visits/${row.id}`, { replaceState: true });
			}
		} catch (cause) {
			console.error('Could not save the visit', cause);
			error = strings.visits.couldNotSave;
			showFailure(strings.visits.couldNotSave);
			saving = false;
		}
	}

	function onSubmit(event: SubmitEvent) {
		event.preventDefault();
		save();
	}

	const kinds = [
		{ value: 'in_person', label: VISIT_KIND_LABELS.in_person },
		{ value: 'video', label: VISIT_KIND_LABELS.video },
		{ value: 'phone', label: VISIT_KIND_LABELS.phone }
	] as const;

	const statuses = [
		{ value: 'upcoming', label: VISIT_STATUS_LABELS.upcoming },
		{ value: 'done', label: VISIT_STATUS_LABELS.done },
		{ value: 'cancelled', label: VISIT_STATUS_LABELS.cancelled },
		{ value: 'no_show', label: VISIT_STATUS_LABELS.no_show }
	] as const;
</script>

{#if !loaded}
	<div class="space-y-2 px-4" role="status" aria-label={strings.visits.loadingLabel}>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else if !editing && profileData.loaded && !hasDoctors}
	<div class="px-4 pt-6 text-center">
		<div
			class="mx-auto w-14 h-14 rounded-2xl bg-black/[0.035] dark:bg-white/[0.06] flex items-center justify-center text-icon-muted"
		>
			<Icon name="doctors" size={26} />
		</div>
		<p class="mt-4 text-[15px] font-medium text-black dark:text-white">
			{strings.visits.addDoctorFirst}
		</p>
		<p class="mt-1 text-[13px] mt-muted">{strings.visits.visitHint}</p>
		<button type="button"
			onclick={() => goto('/doctors/new')}
			class="mt-5 inline-flex items-center gap-1.5 h-11 px-5 rounded-full bg-accent-fill text-white text-[15px] font-medium"
		>
			<Icon name="plus" size={17} /> {strings.visits.newDoctor}
		</button>
	</div>
{:else}
	<form class="px-4 pb-8 space-y-4" onsubmit={onSubmit} use:startOnEdit={startEditing}>
		<section class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<label class="block px-4 py-3 {invalid === 'doctor'
				? 'ring-1 ring-inset ring-[#c2564b]/50'
				: ''}">
				<span
					class="block text-[11px] font-semibold uppercase tracking-[0.09em] {invalid === 'doctor'
						? 'text-[#c2564b]'
						: 'mt-muted'}"
				>
					{strings.visits.doctor}
				</span>
				<select
					class="mt-1.5 block w-full bg-transparent text-[16px] text-black dark:text-white focus:outline-none"
					bind:value={doctorId}
					bind:this={doctorSelect}
					aria-invalid={invalid === 'doctor' || undefined}
				>
					<option value="" disabled>{strings.visits.chooseDoctor}</option>
					{#each options as doctor (doctor.id)}
						<option value={doctor.id} class="bg-white dark:bg-[#1c1f1e]">
							{doctor.name}{doctor.specialty ? ` · ${doctor.specialty}` : ''}
						</option>
					{/each}
				</select>
			</label>
			<Field
				label={strings.visits.date}
				type="date"
				bind:value={date}
				bind:element={dateInput}
				invalid={invalid === 'date'}
				required
			/>
			<Field label={strings.visits.time} type="time" bind:value={time} required />
			<Field
				label={strings.visits.duration}
				type="number"
				inputmode="numeric"
				bind:value={duration}
				placeholder={strings.visits.durationPlaceholder}
			/>
			<div class="px-4 py-3">
				<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.visits.kind}
				</span>
				<div class="mt-2 grid grid-cols-3 {SEGMENT_GROUP_CLASS}">
					{#each kinds as option (option.value)}
						<button
							type="button"
							class={segmentClass(kind === option.value)}
							aria-pressed={kind === option.value}
							onclick={() => (kind = option.value)}
						>
							{option.label}
						</button>
					{/each}
				</div>
			</div>
		</section>

		<section class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<Field
				label={strings.visits.reason}
				bind:value={reason}
				bind:element={reasonInput}
				invalid={invalid === 'reason'}
				placeholder={strings.visits.reasonPlaceholder}
				hint={strings.visits.optional}
			/>
			<div class="px-4 py-3">
				<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.visits.status}
				</span>
				<div class="mt-2 grid grid-cols-2 {SEGMENT_GROUP_CLASS}">
					{#each statuses as option (option.value)}
						<button
							type="button"
							class={segmentClass(status === option.value)}
							aria-pressed={status === option.value}
							onclick={() => (status = option.value)}
						>
							{option.label}
						</button>
					{/each}
				</div>
			</div>
			<Field
				label={strings.visits.followUpDate}
				type="date"
				bind:value={followUp}
				hint={strings.visits.optional}
			/>
		</section>

		<section class={CARD_CLASS}>
			<Field
				label={strings.visits.notes}
				multiline
				rows={8}
				bind:value={notes}
				placeholder={strings.visits.notesPlaceholder}
			/>
		</section>

		{#if error}
			<p class="px-1 text-[13px] text-[#c2564b]" role="alert">{error}</p>
		{/if}
	</form>
{/if}
