<script lang="ts">
	import { goto, returnOne } from '$lib/nav.ts';
	import Field from '$lib/components/Field.svelte';
	import { CARD_CLASS } from '$lib/components/ui.ts';
	import { createPharmacy, updatePharmacy, type PharmacyFields } from '$lib/data/pharmacies.ts';
	import { cleanPhone, formatPhone } from '$lib/format/phone.ts';
	import type { Pharmacy } from '$lib/jazz.generated.ts';
	import { strings } from '$lib/strings.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { showFailure } from '$lib/stores/toast.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { startOnEdit, unsaved } from '$lib/stores/unsaved.svelte.ts';
	import { getDb } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	let {
		pharmacy = null,
		id = null,
		embedded = false,
		onSaved
	}: {
		pharmacy?: Pharmacy | null;
		id?: string | null;
		/** Drawn inside the pharmacy sheet, with its own Save and no route. */
		embedded?: boolean;
		onSaved?: (pharmacy: Pharmacy) => void;
	} = $props();

	const db = getDb();
	const editing = $derived(id !== null);
	const backPath = $derived(editing ? `/pharmacies/${id}` : '/pharmacies');

	let form = $state<PharmacyFields>({ name: '', phone: '', address: '', notes: '' });
	let loaded = $state(false);
	let error = $state<string | null>(null);
	let invalid = $state(false);
	let saving = $state(false);
	let nameInput = $state<HTMLInputElement | null>(null);
	let profileIdAtStart: string | null = appState.activeProfileId;

	const snapshot = () => JSON.stringify(form);
	let opening = $state<string | null>(null);
	const dirty = $derived(opening !== null && snapshot() !== opening);

	function startEditing() {
		if (opening === null) opening = snapshot();
	}

	onMount(() => {
		if (embedded) return;
		ui.set({
			title: editing ? strings.pharmacies.editTitle : strings.pharmacies.newPharmacy,
			back: backPath,
			actionLabel: strings.nav.save,
			action: save,
			hideTabs: true
		});
	});

	onMount(() => {
		if (embedded) return;
		return () => unsaved.reset();
	});

	// The edit route renders at once, then the pharmacy arrives from the store.
	$effect(() => {
		if (!editing) {
			loaded = true;
			return;
		}
		if (loaded || !pharmacy) return;
		form.name = pharmacy.name ?? '';
		form.phone = formatPhone(pharmacy.phone ?? '').value;
		form.address = pharmacy.address ?? '';
		form.notes = pharmacy.notes ?? '';
		loaded = true;
	});

	$effect(() => {
		if (embedded) return;
		if (ui.nav) ui.nav.actionBusy = saving;
	});

	$effect(() => {
		if (embedded) return;
		unsaved.mark(dirty);
	});

	// The sheet's Save runs this form's own save, and closes on a refused one.
	onMount(() => {
		if (embedded) return;
		unsaved.offerSave(async () => {
			await save();
			return !unsaved.dirty;
		});
	});

	// A viewer has no place on this screen.
	$effect(() => {
		if (embedded) return;
		if (!appState.loading && appState.role && !appState.canEdit) void goto(backPath);
	});

	// A profile switch in the middle of a form would save to the wrong profile.
	$effect(() => {
		if (embedded) return;
		const current = appState.activeProfileId;
		if (!profileIdAtStart) {
			profileIdAtStart = current;
			return;
		}
		if (current && current !== profileIdAtStart) void goto(backPath);
	});

	async function save() {
		if (saving || !loaded) return;
		if (!form.name.trim()) {
			error = strings.pharmacies.errorName;
			invalid = true;
			showFailure(strings.pharmacies.errorName, nameInput);
			return;
		}
		if (!profileIdAtStart) {
			error = strings.doctors.errorNoProfile;
			showFailure(strings.doctors.errorNoProfileToast);
			return;
		}
		error = null;
		invalid = false;
		saving = true;
		// Store digits, with a leading + only when one was typed.
		form.phone = cleanPhone(form.phone);
		try {
			if (editing && id && pharmacy) {
				updatePharmacy(db, id, form);
				if (embedded) {
					saving = false;
					onSaved?.(pharmacy);
					return;
				}
				await unsaved.saved();
				// One traversal back to the record: the form leaves no step behind.
				returnOne();
			} else {
				const row = createPharmacy(db, profileIdAtStart, form);
				if (embedded) {
					saving = false;
					onSaved?.(row);
					return;
				}
				await unsaved.saved();
				void goto(`/pharmacies/${row.id}`, { replaceState: true });
			}
		} catch (cause) {
			console.error('Could not save the pharmacy', cause);
			error = strings.pharmacies.errorSave;
			showFailure(strings.pharmacies.errorSave);
			saving = false;
		}
	}

	function onSubmit(event: SubmitEvent) {
		event.preventDefault();
		save();
	}
</script>

{#if !loaded}
	<div class="space-y-2 px-4" role="status" aria-label={strings.doctors.loading}>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else}
	<form class="px-4 pb-8 space-y-4" onsubmit={onSubmit} use:startOnEdit={startEditing}>
		<p class="px-1 text-[13px] mt-muted">{strings.pharmacies.formHint}</p>

		<section class={CARD_CLASS}>
			<Field
				label={strings.pharmacies.nameLabel}
				bind:value={form.name}
				bind:element={nameInput}
				invalid={invalid}
				placeholder={strings.medications.pharmacyPlaceholder}
				required
			/>
		</section>

		<section class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<Field
				label={strings.pharmacies.phoneLabel}
				type="tel"
				inputmode="tel"
				phone
				bind:value={form.phone}
				placeholder={strings.doctors.phonePlaceholder}
			/>
			<Field
				label={strings.pharmacies.addressLabel}
				bind:value={form.address}
				placeholder={strings.pharmacies.addressPlaceholder}
			/>
		</section>

		<section class={CARD_CLASS}>
			<Field
				label={strings.pharmacies.notesLabel}
				multiline
				rows={5}
				bind:value={form.notes}
				placeholder={strings.pharmacies.notesPlaceholder}
			/>
		</section>

		{#if error}
			<p class="px-1 text-[13px] text-[#c2564b]" role="alert">{error}</p>
		{/if}

		{#if embedded}
			<div class="px-1">
				<button
					type="submit"
					disabled={saving}
					class="h-12 w-full rounded-xl bg-accent-fill text-[15px] font-semibold text-white active:brightness-95 disabled:opacity-50"
				>
					{saving ? strings.common.saving : strings.nav.save}
				</button>
			</div>
		{/if}
	</form>
{/if}
