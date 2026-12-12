<script module lang="ts">
	/** How many rows one tap adds. */
	export const STEP = 5;
</script>

<script lang="ts">
	import { strings } from '$lib/strings.ts';

	let { hidden, onclick }: { hidden: number; onclick: () => void } = $props();
</script>

<button
	type="button"
	{onclick}
	class="mt-2 h-12 w-full rounded-2xl bg-black/[0.04] text-[15px] font-medium text-accent active:bg-black/[0.07] dark:bg-white/[0.07] dark:active:bg-white/[0.1]"
>
	{strings.app.showMore(Math.min(STEP, hidden))}
</button>
