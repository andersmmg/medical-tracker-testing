<script lang="ts">
	import { LOOK_SHAPES, lookColour } from '$lib/med-look.ts';

	let {
		shape = null,
		colour = null,
		size = 14,
		class: className = ''
	}: {
		shape?: string | null;
		colour?: string | null;
		size?: number;
		class?: string;
	} = $props();

	const drawn = $derived(LOOK_SHAPES.some((option) => option.value === shape));
	const preset = $derived(lookColour(colour));
</script>

{#if drawn}
	<svg
		width={size}
		height={size}
		viewBox="0 0 24 24"
		class="look shrink-0 {className}"
		style="--look-fill-light: {preset.light.fill}; --look-rim-light: {preset.light.rim}; --look-fill-dark: {preset.dark.fill}; --look-rim-dark: {preset.dark.rim}"
		aria-hidden="true"
	>
		{#if shape === 'round'}
			<circle class="paint" cx="12" cy="12" r="7.6" />
		{:else if shape === 'oval'}
			<ellipse class="paint" cx="12" cy="12" rx="10" ry="6.4" />
		{:else if shape === 'capsule'}
			<rect class="paint" x="2.2" y="7.2" width="19.6" height="9.6" rx="4.8" />
		{:else if shape === 'oblong'}
			<rect class="paint" x="3" y="7.2" width="18" height="9.6" rx="2.6" />
		{:else if shape === 'square'}
			<rect class="paint" x="5" y="5" width="14" height="14" rx="3.2" />
		{:else if shape === 'bottle'}
			<rect class="paint" x="9.4" y="2.8" width="5.2" height="3.2" rx="1" />
			<path
				class="paint"
				d="M10.2 6h3.6v2l3 2.6a2.5 2.5 0 0 1 .9 1.9v7.1a2 2 0 0 1-2 2H8.3a2 2 0 0 1-2-2v-7.1c0-.7.3-1.4.9-1.9l3-2.6z"
			/>
		{:else if shape === 'spray'}
			<rect class="paint" x="6.8" y="8" width="10.4" height="13" rx="2.4" />
			<rect class="paint" x="8" y="5.6" width="8" height="2.6" rx="1" />
			<rect class="paint" x="10.6" y="3.2" width="3.6" height="2.6" rx="0.9" />
		{:else if shape === 'inhaler'}
			<rect class="paint" x="4.4" y="4" width="7.6" height="15.2" rx="2.4" />
			<rect class="paint" x="12" y="10.4" width="7.2" height="5.2" rx="1.6" />
		{:else if shape === 'droplet'}
			<path class="paint" d="M12 3.2c3.2 4.2 5.4 7.3 5.4 10a5.4 5.4 0 0 1-10.8 0c0-2.7 2.2-5.8 5.4-10z" />
		{/if}
	</svg>
{/if}

<style>
	.look {
		display: inline-block;
		vertical-align: -0.14em;
	}
	.paint {
		fill: var(--look-fill-light);
		stroke: var(--look-rim-light);
		stroke-width: 1.3;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	:global(.dark) .paint {
		fill: var(--look-fill-dark);
		stroke: var(--look-rim-dark);
	}
</style>
