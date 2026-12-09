<script lang="ts">
	import { SEVERITY_STEPS } from '$lib/concerns.ts';

	/** Five big steps, easy to hit with a thumb. No slider. */
	let { value = $bindable(3) }: { value?: number } = $props();
</script>

<div class="grid grid-cols-5 gap-2" role="group" aria-label="Severity">
	{#each SEVERITY_STEPS as step (step.value)}
		<button
			type="button"
			class="h-[62px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors {value ===
			step.value
				? 'bg-accent-fill text-white'
				: 'bg-black/[0.04] dark:bg-white/[0.07] text-black dark:text-white'}"
			aria-pressed={value === step.value}
			aria-label="{step.value}{step.word ? ` ${step.word}` : ''}"
			onclick={() => (value = step.value)}
		>
			<span class="text-[19px] leading-none font-semibold">{step.value}</span>
			{#if step.word}
				<span class="text-[10px] leading-tight opacity-80">{step.word}</span>
			{/if}
		</button>
	{/each}
</div>
