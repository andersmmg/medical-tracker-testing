<script lang="ts">
	import { page } from '$app/stores';
	import DoctorForm from '$lib/components/DoctorForm.svelte';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { app } from '$lib/jazz.generated.ts';
	import { QuerySubscription } from 'jazz-tools/svelte';

	const id = $derived($page.params.id);
	const doctors = new QuerySubscription(() =>
		appState.activeProfileId
			? app.doctors.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const doctor = $derived(doctors.current?.find((row) => row.id === id) ?? null);
</script>

<DoctorForm {doctor} {id} />
