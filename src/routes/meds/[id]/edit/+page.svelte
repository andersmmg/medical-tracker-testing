<script lang="ts">
	import { page } from '$app/stores';
	import MedicationForm from '$lib/components/MedicationForm.svelte';
	import { app } from '$lib/jazz.generated.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { QuerySubscription } from 'jazz-tools/svelte';

	const id = $derived($page.params.id);
	const medications = new QuerySubscription(() =>
		appState.activeProfileId
			? app.medications.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const medication = $derived(medications.current?.find((row) => row.id === id) ?? null);
</script>

<MedicationForm {medication} {id} />
