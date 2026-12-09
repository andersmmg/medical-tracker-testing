<script lang="ts">
	import { goto } from '$app/navigation';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { byName, CARD_CLASS, ROW_CLASS } from '$lib/components/ui.ts';
	import { formatTime, relativeDays, VISIT_STATUS_LABELS } from '$lib/dates.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { app } from '$lib/jazz.generated.ts';
	import { QuerySubscription } from 'jazz-tools/svelte';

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

	let doctorFilter = $state<string | null>(null);

	const all = $derived(appointments.current ?? []);
	const doctorRows = $derived(doctors.current ?? []);
	const visible = $derived(
		doctorFilter ? all.filter((visit) => visit.doctor_id === doctorFilter) : all
	);
	const upcoming = $derived(
		visible
			.filter((visit) => visit.status === 'upcoming')
			.sort((a, b) => a.starts_at.getTime() - b.starts_at.getTime())
	);
	const past = $derived(
		visible
			.filter((visit) => visit.status !== 'upcoming')
			.sort((a, b) => b.starts_at.getTime() - a.starts_at.getTime())
	);
	const chips = $derived(
		doctorRows.filter((doctor) => all.some((visit) => visit.doctor_id === doctor.id)).sort(byName)
	);

	function doctorName(id: string): string {
		return doctorRows.find((doctor) => doctor.id === id)?.name ?? 'Doctor';
	}

	function month(date: Date): string {
		return new Intl.DateTimeFormat(undefined, { month: 'short' }).format(date);
	}
</script>

<div class="flex items-center justify-between gap-3 px-4 pb-2">
	<p class="text-[13px] mt-muted">
		{#if appointments.current === undefined}Loading…{:else}{upcoming.length} upcoming
			{upcoming.length === 1 ? 'visit' : 'visits'}{/if}
	</p>
	{#if appState.canEdit}
		<button
			type="button"
			onclick={() => goto(doctorFilter ? `/visits/new?doctor=${doctorFilter}` : '/visits/new')}
			class="inline-flex items-center gap-1 h-11 px-4 rounded-full bg-accent-fill text-white text-[14px] font-medium"
		>
			<Icon name="plus" size={16} /> New visit
		</button>
	{/if}
</div>

{#if chips.length > 0}
	<div class="chips flex gap-2 overflow-x-auto px-4 pb-3">
		<button
			class="shrink-0 h-10 px-3.5 rounded-full text-[13px] font-medium transition-colors {doctorFilter ===
			null
				? 'bg-accent-fill text-white'
				: 'bg-white dark:bg-white/[0.06] text-black/65 dark:text-white/70 border border-black/[0.05] dark:border-white/[0.08]'}"
			onclick={() => (doctorFilter = null)}
		>
			All
		</button>
		{#each chips as doctor (doctor.id)}
			<button
				class="shrink-0 h-10 px-3.5 rounded-full text-[13px] font-medium transition-colors {doctorFilter ===
				doctor.id
					? 'bg-accent-fill text-white'
					: 'bg-white dark:bg-white/[0.06] text-black/65 dark:text-white/70 border border-black/[0.05] dark:border-white/[0.08]'}"
				onclick={() => (doctorFilter = doctorFilter === doctor.id ? null : doctor.id)}
			>
				{doctor.name}
			</button>
		{/each}
	</div>
{:else}
	<div class="pb-1"></div>
{/if}

{#if appointments.current === undefined}
	<div class="space-y-2 px-4" role="status" aria-label="Loading">
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else if all.length === 0}
	<EmptyState
		icon="visits"
		title="Nothing here yet"
		text={appState.canEdit
			? 'Add a visit and link it to a doctor. Past visits stay here too.'
			: 'No visits have been added to this profile.'}
	/>
{:else if visible.length === 0}
	<EmptyState icon="visits" title="No visits with this doctor" text="Pick another doctor or All." />
{:else}
	<div class="px-4 space-y-5">
		{#if upcoming.length > 0}
			<div>
				<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					Upcoming
				</p>
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#each upcoming as visit (visit.id)}
						<button type="button" onclick={() => goto(`/visits/${visit.id}`)} class={ROW_CLASS}>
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
								<span class="block text-[13px] mt-muted truncate">{visit.reason}</span>
							</span>
							<span class="text-right shrink-0">
								<span class="block text-[12px] mt-muted">{formatTime(visit.starts_at)}</span>
								<span class="block text-[11px] text-accent">
									{relativeDays(visit.starts_at)}
								</span>
							</span>
						</button>
					{/each}
				</div>
			</div>
		{/if}

		{#if past.length > 0}
			<div>
				<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					Past
				</p>
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#each past as visit (visit.id)}
						<button type="button" onclick={() => goto(`/visits/${visit.id}`)} class={ROW_CLASS}>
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
								<span class="block text-[13px] mt-muted truncate">{visit.reason}</span>
							</span>
							<span class="text-right shrink-0">
								<span class="block text-[11px] text-black/45 dark:text-white/50">
									{VISIT_STATUS_LABELS[visit.status]}
								</span>
							</span>
						</button>
					{/each}
				</div>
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
