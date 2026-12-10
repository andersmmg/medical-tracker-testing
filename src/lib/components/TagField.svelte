<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import { strings } from '$lib/strings.ts';
	import { addTag, suggestTags } from '$lib/tags.ts';

	/** `used` is every tag already on a concern in this profile, repeats and all. */
	let {
		tags = $bindable<string[]>([]),
		used = []
	}: { tags?: string[]; used?: string[] } = $props();

	let text = $state('');

	const typed = $derived(text.trim());
	const suggestions = $derived(suggestTags(used, text, tags));
	const canAdd = $derived(
		typed !== '' && !tags.some((tag) => tag.toLowerCase() === typed.toLowerCase())
	);

	function add(raw: string) {
		tags = addTag(tags, raw);
		text = '';
	}

	function remove(tag: string) {
		tags = tags.filter((value) => value !== tag);
	}
</script>

<div class="px-4 py-3">
	<label class="block">
		<span class="block text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
			{strings.concerns.tags}
		</span>
		<input
			class="mt-1.5 block w-full bg-transparent text-[16px] text-black placeholder:text-black/25 focus:outline-none dark:text-white dark:placeholder:text-white/25"
			type="text"
			bind:value={text}
			placeholder={strings.concerns.tagsPlaceholder}
			autocomplete="off"
			enterkeyhint="done"
			onkeydown={(event) => {
				if (event.key !== 'Enter') return;
				event.preventDefault();
				add(text);
			}}
		/>
	</label>
	<p class="mt-1 text-[11px] mt-muted">{strings.concerns.tagsHint}</p>

	{#if tags.length > 0}
		<div class="mt-2 flex flex-wrap gap-x-1.5 gap-y-1">
			{#each tags as tag (tag)}
				<span
					class="inline-flex h-9 items-center rounded-full bg-accent/10 pl-3 text-[13px] font-medium text-accent dark:bg-accent/[0.14]"
				>
					<span class="max-w-[9rem] truncate">{tag}</span>
					<button
						type="button"
						class="-my-2 -mr-1 flex h-11 w-11 items-center justify-center rounded-full active:bg-black/[0.06] dark:active:bg-white/[0.1]"
						aria-label={strings.concerns.tagRemove(tag)}
						onclick={() => remove(tag)}
					>
						<Icon name="close" size={14} />
					</button>
				</span>
			{/each}
		</div>
	{/if}

	{#if suggestions.length > 0 || canAdd}
		<div
			class="mt-2 divide-y divide-black/[0.05] rounded-xl bg-black/[0.03] dark:divide-white/[0.06] dark:bg-white/[0.05]"
		>
			{#each suggestions as tag (tag)}
				<button
					type="button"
					class="flex min-h-11 w-full items-center gap-2 px-3 text-left text-[14px] text-black active:bg-black/[0.04] dark:text-white dark:active:bg-white/[0.06]"
					aria-label={strings.concerns.tagAdd(tag)}
					onclick={() => add(tag)}
				>
					<span class="shrink-0 text-icon-muted"><Icon name="plus" size={14} /></span>
					<span class="min-w-0 flex-1 truncate">{tag}</span>
				</button>
			{/each}
			{#if canAdd}
				<button
					type="button"
					class="flex min-h-11 w-full items-center gap-2 px-3 text-left text-[14px] text-accent active:bg-black/[0.04] dark:active:bg-white/[0.06]"
					onclick={() => add(text)}
				>
					<span class="shrink-0"><Icon name="plus" size={14} /></span>
					<span class="min-w-0 flex-1 truncate">{strings.concerns.tagNew(typed)}</span>
				</button>
			{/if}
		</div>
	{/if}
</div>
