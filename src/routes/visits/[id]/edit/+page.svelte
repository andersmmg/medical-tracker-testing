<script lang="ts">
	import { page } from '$app/stores';
	import VisitForm from '$lib/components/VisitForm.svelte';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';

	const id = $derived($page.params.id);
	const visit = $derived(profileData.appointments.find((row) => row.id === id) ?? null);
</script>

<VisitForm {visit} {id} />
