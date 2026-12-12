<script lang="ts">
	import AppSheet from './AppSheet.svelte';
	import Icon from './Icon.svelte';
	import { linkDoctors, sameDetails, shareDoctor } from '$lib/data/doctors.ts';
	import type { Doctor, Profile } from '$lib/jazz.generated.ts';
	import { app } from '$lib/jazz.generated.ts';
	import { sheetDrag } from '$lib/sheet-drag.ts';
	import { strings } from '$lib/strings.ts';
	import { toast } from '$lib/stores/toast.svelte.ts';
	import { getDb } from 'jazz-tools/svelte';

	let {
		open = $bindable(false),
		doctor,
		profiles,
		onDone
	}: {
		open?: boolean;
		doctor: Doctor;
		profiles: Profile[];
		onDone: () => void;
	} = $props();

	const db = getDb();

	type Choice = { key: string; profile: Profile; target: Doctor | null };

	let rows = $state<Record<string, Doctor[]>>({});
	let loaded = $state(false);
	let busy = $state(false);
	let choice = $state<string | null>(null);

	// A profile with a doctor of the same name offers a link. Otherwise the
	// doctor is copied there.
	const choices = $derived.by(() => {
		const list: Choice[] = [];
		const name = doctor.name.trim().toLowerCase();
		for (const profile of profiles) {
			// Only an unshared doctor can join this link; a shared one would leave
			// its own link behind.
			const matches = (rows[profile.id] ?? []).filter(
				(row) => !row.archived && !row.link_id && row.name.trim().toLowerCase() === name
			);
			if (matches.length === 0) {
				list.push({ key: `${profile.id}:copy`, profile, target: null });
				continue;
			}
			for (const match of matches) {
				list.push({ key: `${profile.id}:${match.id}`, profile, target: match });
			}
		}
		return list;
	});

	const selected = $derived(choices.find((item) => item.key === choice) ?? null);
	const replaces = $derived(
		!!selected?.target && !sameDetails(doctor, selected.target)
	);

	$effect(() => {
		if (!open) return;
		const list = profiles;
		let live = true;
		loaded = false;
		rows = {};
		void Promise.all(
			list.map(async (profile) => {
				const doctors = await db.all(app.doctors.where({ profile_id: profile.id }));
				return [profile.id, doctors] as const;
			})
		).then((entries) => {
			if (!live) return;
			rows = Object.fromEntries(entries);
			loaded = true;
		});
		return () => {
			live = false;
		};
	});

	$effect(() => {
		if (!open) return;
		if (choice && choices.some((item) => item.key === choice)) return;
		choice = choices[0]?.key ?? null;
	});

	function close() {
		open = false;
	}

	function confirm() {
		if (!selected || busy) return;
		// Another profile's policy is checked on the server when it syncs.
		if (!navigator.onLine) {
			toast.show(strings.offline.needConnection);
			return;
		}
		busy = true;
		try {
			if (selected.target) linkDoctors(db, doctor, selected.target);
			else shareDoctor(db, doctor, selected.profile.id);
			toast.show(strings.doctors.sharedTo(selected.profile.name));
			close();
			onDone();
		} catch (cause) {
			console.error('Could not share the doctor', cause);
			toast.show(strings.doctors.errorSave);
		} finally {
			busy = false;
		}
	}

</script>

<AppSheet opened={open} onBackdropClick={close} class="pb-safe">
	<div class="contents" use:sheetDrag={{ onClose: close }}>
		<div class="pt-2.5 pb-1 flex justify-center">
			<div class="h-1 w-9 rounded-full bg-black/15 dark:bg-white/20"></div>
		</div>

		<div class="px-5 pt-2 pb-1">
			<h2 class="text-[17px] font-semibold text-black dark:text-white">
				{strings.doctors.share}
			</h2>
			<p class="mt-1 text-[13px] mt-muted">{strings.doctors.shareHint}</p>
		</div>

		<div class="mt-3 max-h-[48vh] overflow-y-auto px-4">
			{#if !loaded}
				<p class="px-1 py-3 text-[13px] mt-muted">{strings.doctors.loadingText}</p>
			{:else if choices.length === 0}
				<p class="px-1 py-3 text-[13px] mt-muted">{strings.doctors.shareDisabled}</p>
			{:else}
				<div
					class="divide-y divide-black/[0.05] overflow-hidden rounded-2xl bg-black/[0.035] dark:divide-white/[0.07] dark:bg-white/[0.06]"
				>
					{#each choices as item (item.key)}
						<button
							type="button"
							onclick={() => (choice = item.key)}
							aria-pressed={choice === item.key}
							class="flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
						>
							<span class="min-w-0 flex-1">
								<span class="block truncate text-[15px] font-medium text-black dark:text-white">
									{item.profile.name}
								</span>
								<span class="block truncate text-[12px] mt-muted">
									{item.target
										? strings.doctors.shareLink(item.target.name)
										: strings.doctors.shareCopy}
								</span>
							</span>
							<span
								class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border {choice ===
								item.key
									? 'border-accent text-accent'
									: 'border-black/20 dark:border-white/25'}"
							>
								{#if choice === item.key}<Icon name="check" size={12} />{/if}
							</span>
						</button>
					{/each}
				</div>
			{/if}
		</div>

		<div class="px-4 pb-6 pt-4">
			{#if replaces}
				<p class="px-1 pb-2 text-[12px] mt-muted">{strings.doctors.shareFields}</p>
			{/if}
			<button
				class="h-12 w-full rounded-xl bg-accent-fill text-[15px] font-semibold text-white active:brightness-95 disabled:bg-black/[0.07] disabled:text-black/40 dark:disabled:bg-white/10 dark:disabled:text-white/45"
				disabled={!selected || busy}
				onclick={confirm}
			>
				{busy
					? strings.common.saving
					: selected?.target
						? strings.doctors.shareLinkConfirm
						: strings.doctors.shareCopyConfirm}
			</button>
			<button
				class="mt-2 h-12 w-full rounded-xl text-[15px] font-medium text-black dark:text-white active:bg-black/[0.03] dark:active:bg-white/[0.05]"
				onclick={close}
			>
				{strings.nav.cancel}
			</button>
		</div>
	</div>
</AppSheet>
