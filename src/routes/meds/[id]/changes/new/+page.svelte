<script lang="ts">
	import { page } from '$app/stores';
	import MedicationChangeForm from '$lib/components/MedicationChangeForm.svelte';

	const id = $derived($page.params.id);
</script>

<MedicationChangeForm medicationId={id} />
