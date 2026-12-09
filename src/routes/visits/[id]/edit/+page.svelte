<script lang="ts">
	import { page } from '$app/stores';
	import VisitForm from '$lib/components/VisitForm.svelte';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { app } from '$lib/jazz.generated.ts';
	import { QuerySubscription } from 'jazz-tools/svelte';

	const id = $derived($page.params.id);
	const appointments = new QuerySubscription(() =>
		appState.activeProfileId
			? app.appointments.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const visit = $derived(appointments.current?.find((row) => row.id === id) ?? null);
</script>

<VisitForm {visit} {id} />
