<script lang="ts">
	import { LOOK_SHAPES, lookColour, type LookShape } from '$lib/med-look.ts';
	import bottle from '$lib/med-look/bottle.svg?raw';
	import capsule from '$lib/med-look/capsule.svg?raw';
	import droplet from '$lib/med-look/droplet.svg?raw';
	import inhaler from '$lib/med-look/inhaler.svg?raw';
	import oblong from '$lib/med-look/oblong.svg?raw';
	import oval from '$lib/med-look/oval.svg?raw';
	import round from '$lib/med-look/round.svg?raw';
	import spray from '$lib/med-look/spray.svg?raw';
	import square from '$lib/med-look/square.svg?raw';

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

	/** One file per shape: the outline is edited in the file, not in this code. */
	const ART: Record<LookShape, string> = {
		round,
		oval,
		capsule,
		oblong,
		square,
		bottle,
		spray,
		inhaler,
		droplet
	};

	const art = $derived(
		LOOK_SHAPES.some((option) => option.value === shape) ? ART[shape as LookShape] : null
	);
	const preset = $derived(lookColour(colour));
</script>

{#if art}
	<span
		class="look shrink-0 {className}"
		style="width: {size}px; height: {size}px; --look-fill-light: {preset.light.fill}; --look-rim-light: {preset.light.rim}; --look-fill-dark: {preset.dark.fill}; --look-rim-dark: {preset.dark.rim}"
		aria-hidden="true"
	>
		{@html art}
	</span>
{/if}

<style>
	.look {
		display: inline-block;
		vertical-align: -0.14em;
		--look-fill: var(--look-fill-light);
		--look-stroke: var(--look-rim-light);
	}
	:global(.dark) .look {
		--look-fill: var(--look-fill-dark);
		--look-stroke: var(--look-rim-dark);
	}
	.look :global(svg) {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
