<script lang="ts">
	import CategoryForm from '$lib/components/CategoryForm.svelte';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';

	const categories = $derived(profileData.concernCategories);
	const nextOrder = $derived(
		categories.reduce((max, row) => Math.max(max, row.sort_order + 1), 0)
	);
</script>

<CategoryForm {nextOrder} />
