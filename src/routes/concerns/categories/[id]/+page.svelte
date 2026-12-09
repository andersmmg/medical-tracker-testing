<script lang="ts">
	import { page } from '$app/stores';
	import CategoryForm from '$lib/components/CategoryForm.svelte';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';

	const id = $derived($page.params.id);
	const categories = $derived(profileData.concernCategories);
	const concerns = $derived(profileData.concerns);
	const category = $derived(categories.find((row) => row.id === id) ?? null);
	const concernCount = $derived(
		concerns.filter((concern) => concern.category_id === id).length
	);
</script>

<CategoryForm {category} {id} {concernCount} />
