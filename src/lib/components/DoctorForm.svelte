<script lang="ts">
	import { goto } from '$app/navigation';
	import Field from '$lib/components/Field.svelte';
	import { CARD_CLASS } from '$lib/components/ui.ts';
	import { createDoctor, updateDoctor, type DoctorFields } from '$lib/data/doctors.ts';
	import { cleanPhone, formatPhone } from '$lib/format/phone.ts';
	import type { Doctor } from '$lib/jazz.generated.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { showFailure } from '$lib/stores/toast.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { getDb } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	let {
		doctor = null,
		id = null
	}: { doctor?: Doctor | null; id?: string | null } = $props();

	const db = getDb();
	const editing = $derived(id !== null);
	const backPath = $derived(editing ? `/doctors/${id}` : '/doctors');

	let form = $state<DoctorFields>({
		name: '',
		specialty: '',
		organisation: '',
		phone: '',
		email: '',
		address: '',
		portal_url: '',
		notes: ''
	});
	let loaded = $state(false);
	let error = $state<string | null>(null);
	let invalid = $state(false);
	let saving = $state(false);
	let nameInput = $state<HTMLInputElement | null>(null);
	let profileIdAtStart: string | null = appState.activeProfileId;

	onMount(() =>
		ui.set({
			title: editing ? 'Edit doctor' : 'New doctor',
			back: backPath,
			actionLabel: 'Save',
			action: save,
			hideTabs: true
		})
	);

	// The edit route renders at once, then the doctor arrives from the local store.
	$effect(() => {
		if (!editing) {
			loaded = true;
			return;
		}
		if (loaded || !doctor) return;
		form.name = doctor.name ?? '';
		form.specialty = doctor.specialty ?? '';
		form.organisation = doctor.organisation ?? '';
		form.phone = formatPhone(doctor.phone ?? '').value;
		form.email = doctor.email ?? '';
		form.address = doctor.address ?? '';
		form.portal_url = doctor.portal_url ?? '';
		form.notes = doctor.notes ?? '';
		loaded = true;
	});

	$effect(() => {
		if (ui.nav) ui.nav.actionBusy = saving;
	});

	// A viewer has no place on this screen.
	$effect(() => {
		if (!appState.loading && appState.role && !appState.canEdit) void goto(backPath);
	});

	// A profile switch in the middle of a form would save to the wrong chart.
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
		if (!form.name.trim()) {
			error = 'Set a name';
			invalid = true;
			showFailure('Set a name', nameInput);
			return;
		}
		if (!profileIdAtStart) {
			error = 'Choose a profile first.';
			showFailure('Choose a profile first');
			return;
		}
		error = null;
		invalid = false;
		saving = true;
		// Store digits, with a leading + only when one was typed.
		form.phone = cleanPhone(form.phone);
		try {
			if (editing && id) {
				updateDoctor(db, id, form);
				void goto(`/doctors/${id}`, { replaceState: true });
			} else {
				const row = createDoctor(db, profileIdAtStart, form);
				void goto(`/doctors/${row.id}`);
			}
		} catch (cause) {
			console.error('Could not save the doctor', cause);
			error = 'Could not save. Try again.';
			showFailure('Could not save. Try again.');
			saving = false;
		}
	}

	function onSubmit(event: SubmitEvent) {
		event.preventDefault();
		save();
	}
</script>

{#if !loaded}
	<div class="space-y-2 px-4" role="status" aria-label="Loading">
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else}
	<form class="px-4 pb-8 space-y-4" onsubmit={onSubmit}>
		<p class="px-1 text-[13px] mt-muted">
			Only the name is needed. Fill the rest when you have it.
		</p>

		<section class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<Field
				label="Name"
				bind:value={form.name}
				bind:element={nameInput}
				invalid={invalid}
				placeholder="Dr Ana Ruiz"
				required
			/>
			<Field label="Specialty" bind:value={form.specialty} placeholder="Cardiology" />
			<Field
				label="Clinic or hospital"
				bind:value={form.organisation}
				placeholder="Riverside Clinic"
			/>
		</section>

		<section class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<Field
				label="Phone"
				type="tel"
				inputmode="tel"
				phone
				bind:value={form.phone}
				placeholder="+1 555 010 2233"
			/>
			<Field
				label="Email"
				type="email"
				inputmode="email"
				bind:value={form.email}
				placeholder="desk@clinic.example"
			/>
			<Field label="Address" bind:value={form.address} placeholder="Street, city" />
			<Field
				label="Portal link"
				type="url"
				inputmode="url"
				bind:value={form.portal_url}
				placeholder="clinic.example/book"
				hint="A booking page or patient portal."
			/>
		</section>

		<section class={CARD_CLASS}>
			<Field
				label="Practice notes"
				multiline
				rows={5}
				bind:value={form.notes}
				placeholder="Always runs 20 minutes late."
			/>
		</section>

		{#if error}
			<p class="px-1 text-[13px] text-[#c2564b]" role="alert">{error}</p>
		{/if}
	</form>
{/if}
