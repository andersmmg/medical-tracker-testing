<script lang="ts">
	import { page } from '$app/stores';
	import ConcernForm from '$lib/components/ConcernForm.svelte';
	import { app } from '$lib/jazz.generated.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { QuerySubscription } from 'jazz-tools/svelte';

	const id = $derived($page.params.id);
	const concerns = new QuerySubscription(() =>
		appState.activeProfileId
			? app.concerns.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const concern = $derived(concerns.current?.find((row) => row.id === id) ?? null);
</script>

<ConcernForm {concern} {id} />
