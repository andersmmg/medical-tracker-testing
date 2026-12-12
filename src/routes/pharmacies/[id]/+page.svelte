<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import { page } from '$app/stores';
	import ActionRow from '$lib/components/ActionRow.svelte';
	import DeleteSheet from '$lib/components/DeleteSheet.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import MedLook from '$lib/components/MedLook.svelte';
	import { CARD_CLASS, initial, ROW_CLASS } from '$lib/components/ui.ts';
	import { deletePharmacy, pharmacyInUse } from '$lib/data/pharmacies.ts';
	import { restorePharmacy } from '$lib/data/restore.ts';
	import { offerUndo } from '$lib/deletes.ts';
	import { hasLook } from '$lib/med-look.ts';
	import { strings } from '$lib/strings.ts';
	import { toast } from '$lib/stores/toast.svelte.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { getDb } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	const db = getDb();
	const id = $derived($page.params.id);
	let profileIdAtStart: string | null = appState.activeProfileId;

	const pharmacy = $derived(profileData.pharmacies.find((row) => row.id === id) ?? null);
	const medications = $derived(profileData.medications);
	/** Medicines filled at this pharmacy. */
	const filled = $derived(
		medications
			.filter((med) => med.pharmacy_id === id)
			.slice()
			.sort((a, b) => a.name.localeCompare(b.name))
	);
	/** A pharmacy still in use cannot be deleted. */
	const used = $derived(pharmacyInUse(medications, id ?? ''));

	let confirming = $state(false);

	onMount(() => ui.set({ title: strings.pharmacies.titleOne, back: '/pharmacies' }));

	$effect(() => {
		if (!ui.nav) return;
		ui.nav.title = pharmacy?.name ?? strings.pharmacies.titleOne;
		const canEdit = appState.canEdit;
		ui.nav.actionLabel = canEdit ? strings.nav.edit : undefined;
		ui.nav.action = canEdit
			? () => void goto(`/pharmacies/${id}/edit`, { replaceState: true })
			: undefined;
	});

	// A profile switch leaves this record behind.
	$effect(() => {
		const current = appState.activeProfileId;
		if (!profileIdAtStart) {
			profileIdAtStart = current;
			return;
		}
		if (current && current !== profileIdAtStart) void goto('/pharmacies');
	});

	function removePharmacy() {
		if (!pharmacy || used) return;
		const row = { ...pharmacy };
		try {
			deletePharmacy(db, pharmacy);
			confirming = false;
			offerUndo(strings.pharmacies.deleted, () => restorePharmacy(db, row), 'pharmacy');
			void goto('/pharmacies');
		} catch (cause) {
			console.error('Could not delete the pharmacy', cause);
			confirming = false;
			toast.show(strings.pharmacies.errorSave);
		}
	}
</script>

{#if !profileData.loaded}
	<div class="space-y-2 px-3" role="status" aria-label={strings.doctors.loading}>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else if !pharmacy}
	<EmptyState
		icon="pin"
		title={strings.pharmacies.emptyNotFound}
		text={strings.pharmacies.emptyNotFoundText}
	/>
{:else}
	<div class="px-3 space-y-3">
		<section class={CARD_CLASS}>
			<div class="p-4">
				<div class="flex items-start gap-3">
					<span
						class="w-11 h-11 rounded-full shrink-0 bg-accent/10 dark:bg-accent/[0.14] text-accent flex items-center justify-center text-[18px] font-semibold"
					>
						{initial(pharmacy.name)}
					</span>
					<div class="min-w-0 flex-1">
						<h1
							class="text-[20px] leading-tight font-semibold tracking-tight text-black dark:text-white"
						>
							{pharmacy.name}
						</h1>
					</div>
				</div>

				{#if pharmacy.phone}
					<a
						href="tel:{pharmacy.phone}"
						class="mt-4 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-black/[0.04] text-[13px] font-medium text-black active:brightness-95 dark:bg-white/[0.08] dark:text-white"
					>
						<Icon name="phone" size={16} /> {strings.doctors.call}
					</a>
				{/if}

				{#if pharmacy.address}
					<p class="mt-3 flex gap-2 text-[13px] mt-muted">
						<span class="shrink-0 mt-[1px]"><Icon name="pin" size={15} /></span>
						<span class="whitespace-pre-line">{pharmacy.address}</span>
					</p>
				{/if}
			</div>
		</section>

		{#if filled.length > 0}
			<div>
				<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.pharmacies.filledHere}
				</p>
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#each filled as med (med.id)}
						<button type="button" onclick={() => goto(`/meds/${med.id}`)} class={ROW_CLASS}>
							<span class="min-w-0 flex-1">
								<span class="flex min-w-0 items-center gap-1.5 text-[14px] font-medium text-black dark:text-white">
									{#if hasLook(med)}<MedLook shape={med.look_shape} colour={med.look_color} size={13} />{/if}
									<span class="truncate">{med.name}{med.strength ? ` ${med.strength}` : ''}</span>
								</span>
								<span class="block text-[12px] mt-muted truncate">
									{med.dosage} · {med.frequency}
								</span>
							</span>
							<span class="text-icon-disabled shrink-0">
								<Icon name="chevron-right" size={17} />
							</span>
						</button>
					{/each}
				</div>
			</div>
		{/if}

		{#if pharmacy.notes}
			<div>
				<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.pharmacies.notesLabel}
				</p>
				<div class="{CARD_CLASS} p-3.5">
					<p class="text-[14px] leading-relaxed text-black dark:text-white whitespace-pre-line">
						{pharmacy.notes}
					</p>
				</div>
			</div>
		{/if}

		{#if appState.canEdit}
			<div class="pt-2">
				<div class={CARD_CLASS}>
					<ActionRow
						icon="trash"
						tone="danger"
						label={strings.pharmacies.deletePharmacy}
						disabled={used}
						onclick={() => (confirming = true)}
					/>
				</div>
				{#if used}
					<p class="mt-2 px-1 text-[12px] mt-muted">{strings.pharmacies.inUse}</p>
				{/if}
			</div>
		{/if}
	</div>

	{#if !used}
		<DeleteSheet
			bind:open={confirming}
			title={strings.pharmacies.deleteTitle}
			name={pharmacy.name}
			body={strings.pharmacies.deleteBody}
			confirmLabel={strings.nav.delete}
			tier="pharmacy"
			onConfirm={removePharmacy}
		/>
	{/if}
{/if}
