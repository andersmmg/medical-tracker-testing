<script lang="ts">
	import { page } from '$app/stores';
	import ConcernEntryForm from '$lib/components/ConcernEntryForm.svelte';

	const id = $derived($page.params.id ?? '');
</script>

<ConcernEntryForm concernId={id} />
