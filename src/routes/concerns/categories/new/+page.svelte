<script lang="ts">
	import CategoryForm from '$lib/components/CategoryForm.svelte';
	import { app } from '$lib/jazz.generated.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { QuerySubscription } from 'jazz-tools/svelte';

	const categories = new QuerySubscription(() =>
		appState.activeProfileId
			? app.concernCategories.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const nextOrder = $derived(
		(categories.current ?? []).reduce((max, row) => Math.max(max, row.sort_order + 1), 0)
	);
</script>

<CategoryForm {nextOrder} />
