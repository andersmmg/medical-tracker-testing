<script lang="ts">
	import { replaceState } from '$app/navigation';
	import { page } from '$app/stores';
	import { goto } from '$lib/nav.ts';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import ShowMore, { STEP } from '$lib/components/ShowMore.svelte';
	import { byName, CARD_CLASS, ROW_CLASS } from '$lib/components/ui.ts';
	import { formatTime, isVisitPassed, relativeDays, VISIT_STATUS_LABELS } from '$lib/dates.ts';
	import { newestFirst } from '$lib/history.ts';
	import { strings } from '$lib/strings.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { sharedVisits } from '$lib/stores/shared-visits.svelte.ts';
	import { toast } from '$lib/stores/toast.svelte.ts';
	import { clock } from '$lib/stores/clock.svelte.ts';
	import type { Appointment } from '$lib/jazz.generated.ts';

	// A doctor's See all link opens with the filter set, so the list says why it is short.
	let doctorFilter = $state<string | null>($page.url.searchParams.get('doctor'));

	// On the primary profile only, and only with the switch on and picks made.
	const all = $derived(
		sharedVisits.usable ? [...profileData.appointments, ...sharedVisits.visits] : profileData.appointments
	);
	const doctorRows = $derived(
		sharedVisits.usable ? [...profileData.doctors, ...sharedVisits.doctors] : profileData.doctors
	);
	const ready = $derived(profileData.loaded && (sharedVisits.usable ? sharedVisits.ready : true));
	const visible = $derived(
		doctorFilter ? all.filter((visit) => visit.doctor_id === doctorFilter) : all
	);
	const upcoming = $derived(
		visible
			.filter((visit) => visit.status === 'upcoming' && !isVisitPassed(visit.starts_at, clock.now))
			.sort((a, b) => a.starts_at.getTime() - b.starts_at.getTime())
	);
	// Still open, but the day has gone: its own group between Upcoming and Past.
	const toUpdate = $derived(
		visible
			.filter((visit) => visit.status === 'upcoming' && isVisitPassed(visit.starts_at, clock.now))
			.sort((a, b) => a.starts_at.getTime() - b.starts_at.getTime())
	);
	const past = $derived(
		visible
			.filter((visit) => visit.status !== 'upcoming')
			.sort(newestFirst((row) => row.starts_at))
	);
	// Five past visits at a time, newest first. The rest stay one tap away.
	let shownPast = $state(STEP);
	const visiblePast = $derived(past.slice(0, shownPast));
	const hiddenPast = $derived(past.length - visiblePast.length);
	// A new doctor filter starts from the top again.
	$effect(() => {
		void doctorFilter;
		shownPast = STEP;
	});
	const chips = $derived(
		doctorRows.filter((doctor) => all.some((visit) => visit.doctor_id === doctor.id)).sort(byName)
	);

	/** The filter and the URL stay together, so a reload keeps the choice. */
	function setFilter(id: string | null) {
		doctorFilter = id;
		const search = id ? `?doctor=${encodeURIComponent(id)}` : '';
		if ($page.url.search !== search) void replaceState(`/visits${search}`, {});
	}

	// A link for a doctor with no visits would leave no visible choice: clear it.
	$effect(() => {
		if (!ready) return;
		if (doctorFilter && !chips.some((doctor) => doctor.id === doctorFilter)) setFilter(null);
	});

	let chipRow = $state<HTMLDivElement | null>(null);

	// The chosen chip can sit off the row: centre it, so the filter is on show.
	$effect(() => {
		const id = doctorFilter;
		if (!chipRow || !id) return;
		const chip = chipRow.querySelector<HTMLElement>(`[data-doctor="${CSS.escape(id)}"]`);
		if (!chip) return;
		const row = chipRow.getBoundingClientRect();
		const box = chip.getBoundingClientRect();
		chipRow.scrollLeft += box.left - row.left - (chipRow.clientWidth - box.width) / 2;
	});

	function doctorName(id: string): string {
		return doctorRows.find((doctor) => doctor.id === id)?.name ?? strings.visits.doctor;
	}

	/** The profile a visit comes from, when it is not the active one. */
	function from(visit: Appointment) {
		if (visit.profile_id === appState.activeProfileId) return null;
		const profile = appState.profiles.find((row) => row.id === visit.profile_id);
		return profile ?? null;
	}

	function openVisit(visit: Appointment) {
		if (visit.profile_id !== appState.activeProfileId) {
			// The app switched profiles for this tap, so say which one it opened.
			const name = appState.profiles.find((row) => row.id === visit.profile_id)?.name;
			appState.setActive(visit.profile_id);
			if (name) toast.show(strings.profile.switchedTo(name));
		}
		void goto(`/visits/${visit.id}`);
	}

	function month(date: Date): string {
		return new Intl.DateTimeFormat(undefined, { month: 'short' }).format(date);
	}
</script>

{#snippet openRow(visit: Appointment)}
		<button type="button" onclick={() => openVisit(visit)} class={ROW_CLASS}>
			<span class="w-9 shrink-0 text-center">
				<span class="block text-[10px] uppercase tracking-wide mt-muted">
					{month(visit.starts_at)}
				</span>
				<span class="block text-[17px] leading-tight font-semibold text-black dark:text-white">
					{visit.starts_at.getDate()}
				</span>
			</span>
			<span class="min-w-0 flex-1">
				<span class="block text-[15px] font-medium text-black dark:text-white truncate">
					{doctorName(visit.doctor_id)}
				</span>
				{#if visit.reason}
					<span class="block text-[13px] mt-muted truncate">{visit.reason}</span>
				{/if}
				{#if from(visit)}
					{@const owner = from(visit)!}
					<span class="mt-1 inline-flex max-w-full items-center gap-1.5 rounded-full bg-black/[0.04] dark:bg-white/[0.08] px-2 py-0.5 align-middle">
						<span class="h-1.5 w-1.5 shrink-0 rounded-full" style="background-color: {owner.colour}"></span>
						<span class="truncate text-[11px] font-medium text-black/60 dark:text-white/65">{owner.name}</span>
					</span>
				{/if}
			</span>
			<span class="text-right shrink-0">
				<span class="block text-[12px] mt-muted">{formatTime(visit.starts_at)}</span>
				{#if isVisitPassed(visit.starts_at, clock.now)}
					<span
						class="mt-1 inline-block whitespace-nowrap rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-medium text-accent dark:bg-accent/[0.14]"
					>
						{strings.common.needsUpdate}
					</span>
				{:else}
					<span class="block text-[11px] text-accent">
						{relativeDays(visit.starts_at)}
					</span>
				{/if}
			</span>
		</button>
{/snippet}

<div class="flex items-center justify-between gap-3 px-3 pb-2">
	<p class="text-[13px] mt-muted">
		{#if !ready}{strings.visits.loading}{:else}{strings.visits.upcomingCount(
				upcoming.length
			)}{/if}
	</p>
	{#if appState.canEdit}
		<button
			type="button"
			onclick={() => goto(doctorFilter ? `/visits/new?doctor=${doctorFilter}` : '/visits/new')}
			class="inline-flex items-center gap-1 h-11 px-3.5 rounded-full bg-accent-fill text-white text-[14px] font-medium active:brightness-95"
		>
			<Icon name="plus" size={16} /> {strings.visits.newVisit}
		</button>
	{/if}
</div>

{#if chips.length > 0}
	<div class="chips flex gap-2 overflow-x-auto px-3 pb-3" bind:this={chipRow}>
		<button
			class="shrink-0 h-10 px-3.5 rounded-full text-[13px] font-medium transition-colors {doctorFilter ===
			null
				? 'bg-accent-fill text-white active:brightness-95'
				: 'bg-white dark:bg-white/[0.06] text-black/65 dark:text-white/70 border border-black/[0.05] dark:border-white/[0.08] active:bg-black/[0.03] dark:active:bg-white/[0.05]'}"
			onclick={() => setFilter(null)}
		>
			{strings.visits.all}
		</button>
		{#each chips as doctor (doctor.id)}
			<button
				data-doctor={doctor.id}
				class="shrink-0 h-10 px-3.5 rounded-full text-[13px] font-medium transition-colors {doctorFilter ===
				doctor.id
					? 'bg-accent-fill text-white active:brightness-95'
					: 'bg-white dark:bg-white/[0.06] text-black/65 dark:text-white/70 border border-black/[0.05] dark:border-white/[0.08] active:bg-black/[0.03] dark:active:bg-white/[0.05]'}"
				onclick={() => setFilter(doctorFilter === doctor.id ? null : doctor.id)}
			>
				{doctor.name}
			</button>
		{/each}
	</div>
{:else}
	<div class="pb-1"></div>
{/if}

{#if !ready}
	<div class="space-y-2 px-3" role="status" aria-label={strings.visits.loadingLabel}>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else if all.length === 0}
	<EmptyState
		icon="visits"
		title={strings.visits.emptyNoVisits}
		text={appState.canEdit ? strings.visits.addFirstHint : strings.visits.emptyNoVisitsViewer}
	/>
{:else if visible.length === 0}
	<EmptyState
		icon="visits"
		title={strings.visits.emptyNoVisitsDoctor}
		text={strings.visits.emptyNoVisitsDoctorHint}
	/>
{:else}
	<div class="px-3 space-y-4">
		{#if upcoming.length > 0}
			<div>
				<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.visits.upcoming}
				</p>
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#each upcoming as visit (visit.id)}
						{@render openRow(visit)}
					{/each}
				</div>
			</div>
		{/if}

		{#if toUpdate.length > 0}
			<div>
				<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.home.passedHeading}
				</p>
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#each toUpdate as visit (visit.id)}
						{@render openRow(visit)}
					{/each}
				</div>
			</div>
		{/if}

		{#if past.length > 0}
			<div>
				<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.visits.past}
				</p>
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#each visiblePast as visit (visit.id)}
						<button type="button" onclick={() => openVisit(visit)} class={ROW_CLASS}>
							<span class="w-9 shrink-0 text-center">
								<span class="block text-[10px] uppercase tracking-wide mt-muted">
									{month(visit.starts_at)}
								</span>
								<span class="block text-[17px] leading-tight font-semibold text-black/70 dark:text-white/80">
									{visit.starts_at.getDate()}
								</span>
							</span>
							<span class="min-w-0 flex-1">
								<span class="block text-[15px] font-medium text-black dark:text-white truncate">
									{doctorName(visit.doctor_id)}
								</span>
								{#if visit.reason}
									<span class="block text-[13px] mt-muted truncate">{visit.reason}</span>
								{/if}
								{#if from(visit)}
									{@const owner = from(visit)!}
									<span class="mt-1 inline-flex max-w-full items-center gap-1.5 rounded-full bg-black/[0.04] dark:bg-white/[0.08] px-2 py-0.5 align-middle">
										<span class="h-1.5 w-1.5 shrink-0 rounded-full" style="background-color: {owner.colour}"></span>
										<span class="truncate text-[11px] font-medium text-black/60 dark:text-white/65">{owner.name}</span>
									</span>
								{/if}
							</span>
							<span class="text-right shrink-0">
								<span class="block text-[11px] text-black/45 dark:text-white/50">
									{VISIT_STATUS_LABELS[visit.status]}
								</span>
							</span>
						</button>
					{/each}
				</div>
				{#if hiddenPast > 0}
					<ShowMore hidden={hiddenPast} onclick={() => (shownPast += STEP)} />
				{/if}
			</div>
		{/if}
	</div>
{/if}

<style>
	.chips {
		scrollbar-width: none;
	}
	.chips::-webkit-scrollbar {
		display: none;
	}
</style>
