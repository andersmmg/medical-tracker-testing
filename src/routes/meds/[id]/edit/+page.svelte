<script lang="ts">
	import { page } from '$app/stores';
	import MedicationForm from '$lib/components/MedicationForm.svelte';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';

	const id = $derived($page.params.id);
	const medication = $derived(profileData.medications.find((row) => row.id === id) ?? null);
</script>

<MedicationForm {medication} {id} />
