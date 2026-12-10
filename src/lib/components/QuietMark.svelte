<script lang="ts">
	import Icon from './Icon.svelte';
	import { strings } from '$lib/strings.ts';
</script>

<!-- 14 px keeps the line height of the title it sits after. -->
<span
	class="inline-flex shrink-0 items-center justify-center text-[#b07d18] dark:text-[#e0b25a]"
	role="img"
	aria-label={strings.concerns.quietAria}
>
	<Icon name="alert" size={14} />
</span>
