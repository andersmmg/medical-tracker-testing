<script lang="ts">
	import { page } from '$app/stores';
	import DoctorForm from '$lib/components/DoctorForm.svelte';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';

	const id = $derived($page.params.id);
	const doctor = $derived(profileData.doctors.find((row) => row.id === id) ?? null);
</script>

<DoctorForm {doctor} {id} />
