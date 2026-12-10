<script lang="ts">
	import { Sheet } from 'konsta/svelte';
	import { sheetDrag } from '$lib/sheet-drag.ts';
	import { strings } from '$lib/strings.ts';
	import { onMount } from 'svelte';

	/**
	 * One delete confirmation for the whole app. `countdown` 0 asks at once, for
	 * a record that matters. A number holds Delete for that many seconds, for the
	 * small rows that are easy to put back.
	 */
	let {
		open = $bindable(false),
		title,
		name = '',
		body = '',
		confirmLabel,
		cancelLabel = strings.nav.cancel,
		countdown = 0,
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
		countdown?: number;
		busy?: boolean;
		busyLabel?: string;
		onConfirm: () => void;
	} = $props();

	let seconds = $state(0);
	let timer: ReturnType<typeof setInterval> | undefined;
	let mounted = $state(false);
	let held = false;
	let href = '';
	let confirmed = false;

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
		start(countdown);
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
		if (history.state?.mtSheet && location.href === href) history.back();
	}

	function start(from: number) {
		stop();
		// A local value, so this effect never reads `seconds` and restarts itself.
		const wait = Math.max(0, Math.floor(from));
		seconds = wait;
		if (wait === 0) return;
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
		if (!busy) open = false;
	}

	function confirm() {
		if (blocked) return;
		confirmed = true;
		open = false;
		onConfirm();
	}
</script>

<Sheet opened={open} onBackdropClick={cancel} class="pb-safe">
	{#if open}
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
					class="w-full h-12 rounded-xl bg-[#c2564b] text-white text-[15px] font-semibold disabled:bg-black/[0.07] disabled:text-black/40 dark:disabled:bg-white/10 dark:disabled:text-white/45"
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
					class="mt-2 w-full h-12 rounded-xl text-[15px] font-medium text-black dark:text-white disabled:opacity-60"
					onclick={cancel}
					disabled={busy}
				>
					{cancelLabel}
				</button>
			</div>
		</div>
	{/if}
</Sheet>
