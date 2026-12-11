<script lang="ts">
	import { page } from '$app/stores';
	import PharmacyForm from '$lib/components/PharmacyForm.svelte';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';

	const id = $derived($page.params.id);
	const pharmacy = $derived(profileData.pharmacies.find((row) => row.id === id) ?? null);
</script>

<PharmacyForm {pharmacy} {id} />
