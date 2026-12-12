<script lang="ts">
	import AppSheet from './AppSheet.svelte';
	import { tierOf, type DeleteAction } from '$lib/deleteTiers.ts';
	import { sheetStack } from '$lib/sheets.ts';
	import { popHistory } from '$lib/nav.ts';
	import { sheetDrag } from '$lib/sheet-drag.ts';
	import { strings } from '$lib/strings.ts';
	import { onMount } from 'svelte';

	/** One delete confirmation for the whole app: the wait comes from the action's tier. */
	let {
		open = $bindable(false),
		title,
		name = '',
		body = '',
		confirmLabel,
		cancelLabel = strings.nav.cancel,
		tier,
		busy = false,
		busyLabel = '',
		onConfirm
	}: {
		open?: boolean;
		title: string;
		name?: string;
		body?: string;
		confirmLabel: string;
		cancelLabel?: string;
		tier: DeleteAction;
		busy?: boolean;
		busyLabel?: string;
		onConfirm: () => void;
	} = $props();

	const wait = $derived(tierOf(tier).seconds);
	let seconds = $state(0);
	let timer: ReturnType<typeof setInterval> | undefined;
	let mounted = $state(false);
	let held = false;
	let href = '';
	let confirmed = false;
	/** The content stays while the panel goes down, so the height never jumps. */
	let alive = $state(false);

	const blocked = $derived(seconds > 0 || busy);

	onMount(() => {
		mounted = true;
		const onPop = () => {
			// The user went back: close, and do not step back a second time.
			held = false;
			open = false;
		};
		window.addEventListener('popstate', onPop);
		return () => window.removeEventListener('popstate', onPop);
	});

	$effect(() => {
		if (!open) {
			stop();
			return;
		}
		alive = true;
		start(wait);
	});

	$effect(() => {
		if (!mounted) return;
		if (open) hold();
		else release();
	});

	function hold() {
		if (held) return;
		held = true;
		href = location.href;
		// A spent entry from the last delete is reused, so repeated deletes on
		// one screen do not stack history entries.
		if (history.state?.mtSheet) return;
		history.pushState({ ...history.state, mtSheet: true }, '');
	}

	function release() {
		if (!held) return;
		held = false;
		if (confirmed) {
			confirmed = false;
			return;
		}
		if (history.state?.mtSheet && location.href === href) popHistory();
	}

	function start(from: number) {
		stop();
		// A local value, so this effect never reads `seconds` and restarts itself.
		const count = Math.max(0, Math.floor(from));
		seconds = count;
		if (count === 0) return;
		timer = setInterval(() => {
			seconds -= 1;
			if (seconds <= 0) stop();
		}, 1000);
	}

	function stop() {
		if (timer) clearInterval(timer);
		timer = undefined;
	}

	function cancel() {
		open = false;
	}

	function confirm() {
		if (blocked) return;
		confirmed = true;
		open = false;
		// The action lands once the panel is down, so nothing changes behind it.
		void sheetStack.idle().then(() => onConfirm());
	}
</script>

<AppSheet
	opened={open}
	onBackdropClick={cancel}
	onClosed={() => (alive = false)}
	class="pb-safe"
>
	{#if alive}
		<div class="contents" use:sheetDrag={{ onClose: cancel }}>
			<div class="pt-2.5 pb-1 flex justify-center">
				<div class="h-1 w-9 rounded-full bg-black/15 dark:bg-white/20"></div>
			</div>

			<div class="px-5 pt-2 pb-1">
				<h2 class="text-[17px] font-semibold text-black dark:text-white">{title}</h2>
				{#if name}
					<p class="mt-2 text-[15px] font-medium text-black dark:text-white truncate">{name}</p>
				{/if}
				{#if body}
					<p class="mt-2 text-[13px] mt-muted">{body}</p>
				{/if}
			</div>

			<div class="px-4 pb-6 pt-4">
				<button
					class="w-full h-12 rounded-xl bg-[#c2564b] text-white text-[15px] font-semibold tabular-nums active:brightness-95 disabled:bg-black/[0.07] disabled:text-black/40 dark:disabled:bg-white/10 dark:disabled:text-white/45"
					onclick={confirm}
					disabled={blocked}
				>
					{seconds > 0
						? strings.common.waitSeconds(seconds)
						: busy
							? busyLabel || confirmLabel
							: confirmLabel}
				</button>
				<button
					class="mt-2 w-full h-12 rounded-xl text-[15px] font-medium text-black dark:text-white active:bg-black/[0.03] dark:active:bg-white/[0.05]"
					onclick={cancel}
				>
					{cancelLabel}
				</button>
			</div>
		</div>
	{/if}
</AppSheet>
