<script lang="ts">
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { CARD_CLASS, ROW_CLASS } from '$lib/components/ui.ts';
	import { formatDate, formatTime, relativeDays } from '$lib/dates.ts';
	import { currentSeverity, isOpen, lastActivity, severityWord } from '$lib/concerns.ts';
	import { viewStatus } from '$lib/medications.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { app } from '$lib/jazz.generated.ts';
	import { QuerySubscription } from 'jazz-tools/svelte';
	import { Sheet } from 'konsta/svelte';

	const appointments = new QuerySubscription(() =>
		appState.activeProfileId
			? app.appointments.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const doctors = new QuerySubscription(() =>
		appState.activeProfileId
			? app.doctors.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const medications = new QuerySubscription(() =>
		appState.activeProfileId
			? app.medications.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const concerns = new QuerySubscription(() =>
		appState.activeProfileId
			? app.concerns.where({ profile_id: appState.activeProfileId })
			: undefined
	);
	const concernEntries = new QuerySubscription(() =>
		appState.activeProfileId
			? app.concernEntries.where({ profile_id: appState.activeProfileId })
			: undefined
	);

	let adding = $state(false);

	const upcoming = $derived(
		(appointments.current ?? [])
			.filter((visit) => visit.status === 'upcoming')
			.sort((a, b) => a.starts_at.getTime() - b.starts_at.getTime())
	);
	const next = $derived(upcoming[0] ?? null);
	const doctorCount = $derived((doctors.current ?? []).filter((d) => !d.archived).length);
	const doctorName = $derived(
		next ? (doctors.current?.find((d) => d.id === next.doctor_id)?.name ?? 'Doctor') : ''
	);
	const profileName = $derived(appState.activeProfile?.name ?? '');
	// The three most recently started active medicines, one short list.
	const activeMeds = $derived(
		(medications.current ?? [])
			.filter((med) => viewStatus(med) === 'active')
			.slice()
			.sort((a, b) => {
				const at = a.start_date?.getTime() ?? Number.NEGATIVE_INFINITY;
				const bt = b.start_date?.getTime() ?? Number.NEGATIVE_INFINITY;
				return bt - at || a.name.localeCompare(b.name);
			})
			.slice(0, 3)
	);
	// Open concerns (active or watching), newest activity first, at most three.
	const openConcerns = $derived(
		(concerns.current ?? [])
			.filter((concern) => isOpen(concern))
			.slice()
			.sort((a, b) => {
				const at = lastActivity(a, entriesFor(a.id))?.getTime() ?? 0;
				const bt = lastActivity(b, entriesFor(b.id))?.getTime() ?? 0;
				return bt - at || a.title.localeCompare(b.title);
			})
			.slice(0, 3)
	);

	function entriesFor(concernId: string) {
		return (concernEntries.current ?? []).filter((entry) => entry.concern_id === concernId);
	}

	function severityText(value: number): string {
		const word = severityWord(value);
		return word ? `${value} · ${word}` : String(value);
	}
</script>

<div class="px-4 pt-4 space-y-4">
	<div class="px-1">
		<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">Active profile</p>
		<h1 class="text-[21px] leading-tight font-semibold tracking-tight text-black dark:text-white">
			{appState.loading ? 'Loading…' : profileName || 'No profile yet'}
		</h1>
	</div>

	{#if appointments.current === undefined}
		<div class="{CARD_CLASS} p-5 text-[14px] mt-muted">Loading visits…</div>
	{:else if next}
		<a href="/visits/{next.id}" class="block {CARD_CLASS} p-5 active:bg-black/[0.02] dark:active:bg-white/[0.04]">
			<div class="flex items-center justify-between gap-3">
				<p class="text-[11px] font-semibold uppercase tracking-[0.09em] text-[#2f7d75] dark:text-[#7fbdb4]">
					Next visit
				</p>
				<span
					class="text-[12px] font-medium text-[#2f7d75] dark:text-[#7fbdb4] bg-[#2f7d75]/10 dark:bg-[#7fbdb4]/15 rounded-full px-2.5 py-1"
				>
					{relativeDays(next.starts_at)}
				</span>
			</div>
			<p class="mt-3 text-[19px] leading-tight font-semibold text-black dark:text-white">
				{formatDate(next.starts_at)} · {formatTime(next.starts_at)}
			</p>
			<p class="mt-1 text-[14px] text-black/70 dark:text-white/75">{doctorName}</p>
			<p class="text-[13px] mt-muted truncate">{next.reason}</p>
		</a>
	{:else}
		<div class="{CARD_CLASS} p-5">
			<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">Next visit</p>
			<p class="mt-2 text-[15px] font-medium text-black dark:text-white">No upcoming visits</p>
			<p class="text-[13px] mt-muted">Add one when you book an appointment.</p>
		</div>
	{/if}

	<a href="/doctors" class="{CARD_CLASS} flex items-center justify-between px-4 py-3.5">
		<span class="flex items-center gap-2.5 text-[14px] font-medium text-black dark:text-white">
			<span class="text-black/40 dark:text-white/45"><Icon name="doctors" size={18} /></span>
			Doctors
		</span>
		<span class="flex items-center gap-1 text-[14px] mt-muted">
			{doctors.current === undefined ? '…' : doctorCount}
			<span class="text-black/20 dark:text-white/25"><Icon name="chevron-right" size={17} /></span>
		</span>
	</a>

	<div>
		<div class="flex items-center justify-between px-1 pb-2">
			<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">Concerns</p>
			<a href="/concerns" class="text-[13px] text-[#2f7d75] dark:text-[#7fbdb4]">All</a>
		</div>
		{#if concerns.current === undefined}
			<div class="{CARD_CLASS} p-4 text-[14px] mt-muted">Loading concerns…</div>
		{:else if openConcerns.length === 0}
			<a href="/concerns" class="{CARD_CLASS} block p-4">
				<p class="text-[14px] font-medium text-black dark:text-white">No open concerns</p>
				<p class="text-[12px] mt-muted">Symptoms and worries appear here.</p>
			</a>
		{:else}
			<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
				{#each openConcerns as concern (concern.id)}
					<a href="/concerns/{concern.id}" class={ROW_CLASS}>
						<span class="min-w-0 flex-1">
							<span class="block text-[14px] font-medium text-black dark:text-white truncate">
								{concern.title}
							</span>
							<span class="block text-[12px] mt-muted truncate">
								{concern.status === 'watching' ? 'Watching' : 'Active'}
							</span>
						</span>
						<span class="shrink-0 text-[13px] font-medium text-black/60 dark:text-white/65">
							{severityText(currentSeverity(concern, entriesFor(concern.id)))}
						</span>
						<span class="text-black/20 dark:text-white/25 shrink-0">
							<Icon name="chevron-right" size={17} />
						</span>
					</a>
				{/each}
			</div>
		{/if}
	</div>

	<div>
		<div class="flex items-center justify-between px-1 pb-2">
			<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">Medications</p>
			<a href="/meds" class="text-[13px] text-[#2f7d75] dark:text-[#7fbdb4]">All</a>
		</div>
		{#if medications.current === undefined}
			<div class="{CARD_CLASS} p-4 text-[14px] mt-muted">Loading medications…</div>
		{:else if activeMeds.length === 0}
			<a href="/meds" class="{CARD_CLASS} block p-4">
				<p class="text-[14px] font-medium text-black dark:text-white">No active medications</p>
				<p class="text-[12px] mt-muted">Medicines appear here as they are added.</p>
			</a>
		{:else}
			<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
				{#each activeMeds as med (med.id)}
					<a href="/meds/{med.id}" class={ROW_CLASS}>
						<span class="min-w-0 flex-1">
							<span class="block text-[14px] font-medium text-black dark:text-white truncate">
								{med.name}{med.strength ? ` ${med.strength}` : ''}
							</span>
							<span class="block text-[12px] mt-muted truncate">
								{med.dosage} · {med.frequency}
							</span>
						</span>
						<span class="text-black/20 dark:text-white/25 shrink-0">
							<Icon name="chevron-right" size={17} />
						</span>
					</a>
				{/each}
			</div>
		{/if}
	</div>

	{#if appState.canEdit}
		<button
			class="w-full h-14 rounded-2xl bg-[#2f7d75] text-white flex items-center justify-center gap-2 text-[16px] font-medium"
			onclick={() => (adding = true)}
		>
			<Icon name="plus" size={20} /> Add
		</button>
	{:else if appointments.current && (appointments.current.length > 0 || doctorCount > 0)}
		<p class="text-[12px] mt-muted text-center px-4">
			You can read this chart. Ask the owner for editor access to add records.
		</p>
	{:else}
		<EmptyState
			icon="home"
			title="Nothing here yet"
			text="Visits and doctors will appear here once they are added."
		/>
	{/if}
</div>

<Sheet opened={adding} onBackdropClick={() => (adding = false)} class="pb-safe">
	<div class="px-4 pt-3 pb-4">
		<p class="px-1 pb-2 text-[12px] mt-muted">
			Add to {profileName || 'this profile'}
		</p>
		<a
			href="/visits/new"
			onclick={() => (adding = false)}
			class="w-full flex items-center gap-3 px-4 py-4 rounded-2xl bg-black/[0.035] dark:bg-white/[0.06] text-left"
		>
			<span
				class="w-10 h-10 rounded-full bg-[#2f7d75]/10 dark:bg-[#7fbdb4]/15 text-[#2f7d75] dark:text-[#7fbdb4] flex items-center justify-center"
			>
				<Icon name="visits" size={20} />
			</span>
			<span class="flex-1">
				<span class="block text-[16px] font-medium text-black dark:text-white">New visit</span>
				<span class="block text-[12px] mt-muted">A date with a doctor, past or future.</span>
			</span>
			<span class="text-black/25 dark:text-white/30"><Icon name="chevron-right" size={18} /></span>
		</a>
		<a
			href="/doctors/new"
			onclick={() => (adding = false)}
			class="mt-2 w-full flex items-center gap-3 px-4 py-4 rounded-2xl bg-black/[0.035] dark:bg-white/[0.06] text-left"
		>
			<span
				class="w-10 h-10 rounded-full bg-[#2f7d75]/10 dark:bg-[#7fbdb4]/15 text-[#2f7d75] dark:text-[#7fbdb4] flex items-center justify-center"
			>
				<Icon name="doctors" size={20} />
			</span>
			<span class="flex-1">
				<span class="block text-[16px] font-medium text-black dark:text-white">New doctor</span>
				<span class="block text-[12px] mt-muted">A person or clinic in this chart.</span>
			</span>
			<span class="text-black/25 dark:text-white/30"><Icon name="chevron-right" size={18} /></span>
		</a>
		<a
			href="/meds/new"
			onclick={() => (adding = false)}
			class="mt-2 w-full flex items-center gap-3 px-4 py-4 rounded-2xl bg-black/[0.035] dark:bg-white/[0.06] text-left"
		>
			<span
				class="w-10 h-10 rounded-full bg-[#2f7d75]/10 dark:bg-[#7fbdb4]/15 text-[#2f7d75] dark:text-[#7fbdb4] flex items-center justify-center"
			>
				<Icon name="meds" size={20} />
			</span>
			<span class="flex-1">
				<span class="block text-[16px] font-medium text-black dark:text-white">New medication</span>
				<span class="block text-[12px] mt-muted">Write the prescription as it appears.</span>
			</span>
			<span class="text-black/25 dark:text-white/30"><Icon name="chevron-right" size={18} /></span>
		</a>
		<button
			class="mt-3 w-full h-12 rounded-2xl text-[15px] font-medium text-black/60 dark:text-white/65"
			onclick={() => (adding = false)}
		>
			Cancel
		</button>
	</div>
</Sheet>
