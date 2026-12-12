<script lang="ts">
	import { SEVERITY_STEPS } from '$lib/concerns.ts';
	import { strings } from '$lib/strings.ts';

	/** Five big steps, easy to hit with a thumb. No slider. */
	let { value = $bindable(3) }: { value?: number } = $props();
</script>

<div class="grid grid-cols-5 gap-2" role="group" aria-label={strings.a11y.severity}>
	{#each SEVERITY_STEPS as step (step.value)}
		<button
			type="button"
			class="h-[62px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors {value ===
			step.value
				? 'bg-accent-fill text-white active:brightness-95'
				: 'bg-black/[0.04] dark:bg-white/[0.07] text-black dark:text-white active:bg-black/[0.08] dark:active:bg-white/[0.12]'}"
			aria-pressed={value === step.value}
			aria-label={strings.a11y.severityStep(step.value, step.word)}
			onclick={() => (value = step.value)}
		>
			<span class="text-[19px] leading-none font-semibold">{step.value}</span>
			<span class="text-[10px] leading-tight opacity-80">{step.word}</span>
		</button>
	{/each}
</div>
