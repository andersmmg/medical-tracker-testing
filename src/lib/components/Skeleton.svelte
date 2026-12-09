<script lang="ts">
	let {
		height = 16,
		width = '100%',
		class: className = ''
	}: { height?: number; width?: string; class?: string } = $props();
</script>

<div
	class="mt-skel {className}"
	style="height: {height}px; width: {width}"
	aria-hidden="true"
></div>
