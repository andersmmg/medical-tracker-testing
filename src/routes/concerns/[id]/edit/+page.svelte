<script lang="ts">
	import { page } from '$app/stores';
	import ConcernForm from '$lib/components/ConcernForm.svelte';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';

	const id = $derived($page.params.id);
	const concerns = $derived(profileData.concerns);
	const concern = $derived(concerns.find((row) => row.id === id) ?? null);
</script>

<ConcernForm {concern} {id} />
