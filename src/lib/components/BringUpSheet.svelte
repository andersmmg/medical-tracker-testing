<script lang="ts">
	import AppSheet from './AppSheet.svelte';
	import Icon from './Icon.svelte';
	import MedLook from './MedLook.svelte';
	import { isOpen } from '$lib/concerns.ts';
	import { hasLook } from '$lib/med-look.ts';
	import { addVisitItem, removeVisitItem } from '$lib/data/visits.ts';
	import { sheetDrag } from '$lib/sheet-drag.ts';
	import { strings } from '$lib/strings.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { getDb } from 'jazz-tools/svelte';

	/**
	 * The concerns and medications a visit can raise. A tap adds or takes away
	 * one row of the visit's own list, so the page and its count change at once.
	 */
	let {
		open = $bindable(false),
		appointmentId,
		profileId,
		doctorId = null,
		onChanged
	}: {
		open?: boolean;
		appointmentId: string;
		profileId: string;
		doctorId?: string | null;
		onChanged?: () => void;
	} = $props();

	const db = getDb();

	const doctor = $derived(profileData.doctors.find((row) => row.id === doctorId) ?? null);
	const items = $derived(
		profileData.visitItems.filter((item) => item.appointment_id === appointmentId)
	);
	const concernIds = $derived(
		new Set(items.filter((item) => item.kind === 'concern').map((item) => item.concern_id))
	);
	const medicationIds = $derived(
		new Set(items.filter((item) => item.kind === 'medication').map((item) => item.medication_id))
	);

	const allConcerns = $derived(
		profileData.concerns
			.slice()
			.sort((a, b) => {
				if (isOpen(a) !== isOpen(b)) return isOpen(a) ? -1 : 1;
				return a.title.localeCompare(b.title);
			})
	);
	const allMedications = $derived(
		profileData.medications.slice().sort((a, b) => a.name.localeCompare(b.name))
	);
	const taggedConcerns = $derived.by(() => {
		if (!doctor) return [];
		const tagged = new Set(
			profileData.concernDoctors
				.filter((tag) => tag.doctor_id === doctor.id)
				.map((tag) => tag.concern_id)
		);
		return allConcerns.filter((concern) => tagged.has(concern.id) && isOpen(concern));
	});
	const doctorMedications = $derived(
		doctor ? allMedications.filter((med) => med.prescriber_id === doctor.id) : []
	);

	/** The heart keeps the concern's own category colour, as its rows do elsewhere. */
	function concernColour(concern: (typeof allConcerns)[number]): string | null {
		return profileData.concernCategories.find((row) => row.id === concern.category_id)?.colour ?? null;
	}

	function close() {
		open = false;
	}

	function toggleConcern(concernId: string) {
		const existing = items.find(
			(item) => item.kind === 'concern' && item.concern_id === concernId
		);
		if (existing) removeVisitItem(db, existing.id);
		else addVisitItem(db, profileId, { appointment_id: appointmentId, kind: 'concern', concern_id: concernId });
		onChanged?.();
	}

	function toggleMedication(medicationId: string) {
		const existing = items.find(
			(item) => item.kind === 'medication' && item.medication_id === medicationId
		);
		if (existing) removeVisitItem(db, existing.id);
		else
			addVisitItem(db, profileId, {
				appointment_id: appointmentId,
				kind: 'medication',
				medication_id: medicationId
			});
		onChanged?.();
	}
</script>

{#snippet row(label: string, on: boolean, onclick: () => void, colour: string | null)}
	<button
		type="button"
		class="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
		aria-pressed={on}
		{onclick}
	>
		<span
			class="flex h-[17px] w-[17px] shrink-0 items-center justify-center {colour ? '' : 'text-icon-muted'}"
			style={colour ? `color: ${colour}` : undefined}
		>
			<Icon name="concerns" filled size={17} />
		</span>
		<span class="min-w-0 flex-1 truncate text-[15px] text-black dark:text-white">{label}</span>
		<span class="shrink-0 {on ? 'text-accent' : 'text-icon-muted'}">
			<Icon name={on ? 'check' : 'plus'} size={17} />
		</span>
	</button>
{/snippet}

<!-- The medication's own look, or the app's medication icon when it has none. -->
{#snippet medRow(med: (typeof allMedications)[number], on: boolean, onclick: () => void)}
	<button
		type="button"
		class="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
		aria-pressed={on}
		{onclick}
	>
		<span class="flex h-[17px] w-[17px] shrink-0 items-center justify-center">
			{#if hasLook(med)}
				<MedLook shape={med.look_shape} colour={med.look_color} size={16} />
			{:else}
				<span class="text-icon-muted"><Icon name="meds" size={17} /></span>
			{/if}
		</span>
		<span class="min-w-0 flex-1 truncate text-[15px] text-black dark:text-white"
			>{med.name}{med.strength ? ` ${med.strength}` : ''}</span
		>
		<span class="shrink-0 {on ? 'text-accent' : 'text-icon-muted'}">
			<Icon name={on ? 'check' : 'plus'} size={17} />
		</span>
	</button>
{/snippet}

<AppSheet opened={open} onBackdropClick={close} class="pb-safe">
	<div
		class="mx-auto flex max-h-[76vh] w-full max-w-2xl flex-col"
		use:sheetDrag={{ onClose: close }}
	>
		<div class="pt-2.5 pb-1 flex justify-center">
			<div class="h-1 w-9 rounded-full bg-black/15 dark:bg-white/20"></div>
		</div>

		<div class="flex items-center justify-between px-5 pt-2 pb-1">
			<h2 class="text-[17px] font-semibold text-black dark:text-white">
				{strings.visits.addToBringThisUp}
			</h2>
			<button
				type="button"
				class="-mr-3 flex h-11 w-11 items-center justify-center rounded-full text-icon-muted active:bg-black/[0.05] dark:active:bg-white/[0.08]"
				aria-label={strings.nav.close}
				onclick={close}
			>
				<Icon name="close" size={18} />
			</button>
		</div>

		<div class="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4">
			{#if taggedConcerns.length > 0 || doctorMedications.length > 0}
				<div>
					<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						{strings.visits.forDoctor(doctor?.name ?? '')}
					</p>
					<div
						class="divide-y divide-black/[0.05] overflow-hidden rounded-2xl bg-black/[0.035] dark:divide-white/[0.07] dark:bg-white/[0.06]"
					>
						{#each taggedConcerns as concern (concern.id)}
							{@render row(
								concern.title,
								concernIds.has(concern.id),
								() => toggleConcern(concern.id),
								concernColour(concern)
							)}
						{/each}
						{#each doctorMedications as med (med.id)}
							{@render medRow(
								med,
								medicationIds.has(med.id),
								() => toggleMedication(med.id)
							)}
						{/each}
					</div>
				</div>
			{/if}

			{#if allConcerns.length > 0}
				<div>
					<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						{strings.visits.allConcerns}
					</p>
					<div
						class="divide-y divide-black/[0.05] overflow-hidden rounded-2xl bg-black/[0.035] dark:divide-white/[0.07] dark:bg-white/[0.06]"
					>
						{#each allConcerns as concern (concern.id)}
							{@render row(
								concern.title,
								concernIds.has(concern.id),
								() => toggleConcern(concern.id),
								concernColour(concern)
							)}
						{/each}
					</div>
				</div>
			{/if}

			{#if allMedications.length > 0}
				<div>
					<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						{strings.visits.allMedications}
					</p>
					<div
						class="divide-y divide-black/[0.05] overflow-hidden rounded-2xl bg-black/[0.035] dark:divide-white/[0.07] dark:bg-white/[0.06]"
					>
						{#each allMedications as med (med.id)}
							{@render medRow(
								med,
								medicationIds.has(med.id),
								() => toggleMedication(med.id)
							)}
						{/each}
					</div>
				</div>
			{/if}
		</div>
	</div>
</AppSheet>
