<script lang="ts">
	import { page } from '$app/stores';
	import CategoryForm from '$lib/components/CategoryForm.svelte';
	import { app } from '$lib/jazz.generated.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { QuerySubscription } from 'jazz-tools/svelte';

	const id = $derived($page.params.id);
	const categories = new QuerySubscription(() =>
		appState.activeProfileId
			? app.concernCategories.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const concerns = new QuerySubscription(() =>
		appState.activeProfileId
			? app.concerns.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const category = $derived(categories.current?.find((row) => row.id === id) ?? null);
	const concernCount = $derived(
		(concerns.current ?? []).filter((concern) => concern.category_id === id).length
	);
</script>

<CategoryForm {category} {id} {concernCount} />
