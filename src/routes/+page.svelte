<script lang="ts">
	import { goto } from '$app/navigation';
	import Card from '$lib/components/Card.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Row from '$lib/components/Row.svelte';
	import { formatDate, formatTime, relativeDays } from '$lib/dates.ts';
	import { currentSeverity, isOpen, lastActivity, severityWord } from '$lib/concerns.ts';
	import { viewStatus } from '$lib/medications.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { app } from '$lib/jazz.generated.ts';
	import { strings } from '$lib/strings.ts';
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
	const visitItems = new QuerySubscription(() =>
		appState.activeProfileId
			? app.visitItems.where({ profile_id: appState.activeProfileId })
			: undefined
	);

	const upcoming = $derived(
		(appointments.current ?? [])
			.filter((visit) => visit.status === 'upcoming')
			.slice()
			.sort((a, b) => a.starts_at.getTime() - b.starts_at.getTime())
	);
	const next = $derived(upcoming[0] ?? null);
	const nextDoctor = $derived(
		next ? ((doctors.current ?? []).find((row) => row.id === next.doctor_id)?.name ?? '') : ''
	);
	const nextBringUps = $derived(
		next ? (visitItems.current ?? []).filter((item) => item.appointment_id === next.id).length : 0
	);
	const activeDoctors = $derived(
		(doctors.current ?? [])
			.filter((row) => !row.archived)
			.slice()
			.sort((a, b) => a.name.localeCompare(b.name))
	);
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
	// Open concerns (active or watching), active first, at most three. Within a
	// group the newest activity comes first.
	const openConcerns = $derived(
		(concerns.current ?? [])
			.filter((concern) => isOpen(concern))
			.slice()
			.sort((a, b) => {
				const rank = statusRank(a) - statusRank(b);
				const at = lastActivity(a, entriesFor(a.id))?.getTime() ?? 0;
				const bt = lastActivity(b, entriesFor(b.id))?.getTime() ?? 0;
				return rank || bt - at || a.title.localeCompare(b.title);
			})
			.slice(0, 3)
	);

	/** Active concerns sit above watching ones; the list keeps their own order. */
	function statusRank(concern: { status: string }) {
		return concern.status === 'active' ? 0 : 1;
	}

	function entriesFor(concernId: string) {
		return (concernEntries.current ?? []).filter((entry) => entry.concern_id === concernId);
	}

	function severityText(value: number): string {
		return strings.home.severityText(value, severityWord(value));
	}
</script>

<div class="space-y-4 px-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0">
	<div>
	<div class="flex items-center justify-between px-1 pb-2">
		<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">{strings.home.sectionNextVisit}</p>
		<button type="button" onclick={() => goto('/visits')} class="text-[13px] text-accent">{strings.home.seeAll}</button>
	</div>
	{#if appointments.current === undefined}
		<Card class="min-h-[148px] p-4" role="status" aria-label={strings.home.loadingNextVisit}>
			<div class="mt-skel h-3 w-20"></div>
			<div class="mt-skel mt-4 h-[22px] w-48"></div>
			<div class="mt-skel mt-3 h-3.5 w-28"></div>
			<div class="mt-skel mt-2 h-3 w-24"></div>
		</Card>
	{:else if next}
		<Card class="p-4">
			<button
				type="button"
				onclick={() => goto(`/visits/${next.id}`)}
				class="-m-4 flex w-[calc(100%+2rem)] items-center gap-3 p-4 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
			>
				<span class="min-w-0 flex-1">
					<span class="flex items-center gap-3">
						<span
							class="min-w-0 flex-1 truncate text-[19px] leading-tight font-semibold text-black dark:text-white"
						>
							{nextDoctor || next.reason}
						</span>
						<span
							class="shrink-0 text-[12px] font-medium text-accent bg-accent/10 dark:bg-accent/[0.14] rounded-full px-2.5 py-1"
						>
							{relativeDays(next.starts_at)}
						</span>
					</span>
					<span class="mt-2 block truncate text-[14px] text-black/70 dark:text-white/75">
						{formatDate(next.starts_at)} · {formatTime(next.starts_at)}{nextDoctor
							? ` · ${next.reason}`
							: ''}
					</span>
					<span class="mt-2 block text-[12px] mt-muted">
						{#if nextBringUps > 0}
							{strings.home.toBringUp(nextBringUps)}
						{:else}
							{strings.home.nextVisitNothingToBring}
						{/if}
					</span>
				</span>
				<span class="shrink-0 text-icon-disabled" aria-hidden="true">
					<Icon name="chevron-right" size={17} />
				</span>
			</button>
		</Card>
	{:else}
		<Card class="min-h-[148px] p-4">
			<p class="text-[15px] font-medium mt-muted">{strings.home.visitsEmpty}</p>
			<p class="text-[13px] mt-muted">{strings.home.visitsEmptyHint}</p>
		</Card>
	{/if}
	</div>

	<div>
		<div class="flex items-center justify-between px-1 pb-2">
			<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">{strings.home.sectionMedications}</p>
			<button type="button" onclick={() => goto('/meds')} class="text-[13px] text-accent">{strings.home.seeAll}</button>
		</div>
		{#if medications.current === undefined}
			<Card class="px-4 py-3.5" role="status" aria-label={strings.home.loadingMedications}>
				<div class="mt-skel h-3.5 w-40"></div>
				<div class="mt-skel mt-2 h-3 w-24"></div>
			</Card>
		{:else if activeMeds.length === 0}
			<Card>
				<Row onclick={() => goto('/meds')}>
					<span class="min-w-0 flex-1">
						<span class="block text-[14px] font-medium mt-muted">{strings.home.medicationsEmpty}</span>
						<span class="block text-[12px] mt-muted">{strings.home.medicationsEmptyHint}</span>
					</span>
					<span class="text-icon-disabled shrink-0">
						<Icon name="chevron-right" size={17} />
					</span>
				</Row>
			</Card>
		{:else}
			<Card class="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
				{#each activeMeds as med (med.id)}
					<Row onclick={() => goto(`/meds/${med.id}`)}>
						<span class="min-w-0 flex-1">
							<span class="block text-[14px] font-medium text-black dark:text-white truncate">
								{med.name}{med.strength ? ` ${med.strength}` : ''}
							</span>
							<span class="block text-[12px] mt-muted truncate">
								{med.dosage} · {med.frequency}
							</span>
						</span>
						<span class="text-icon-disabled shrink-0">
							<Icon name="chevron-right" size={17} />
						</span>
					</Row>
				{/each}
			</Card>
		{/if}
	</div>

	<div>
		<div class="flex items-center justify-between px-1 pb-2">
			<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">{strings.home.sectionConcerns}</p>
			<button type="button" onclick={() => goto('/concerns')} class="text-[13px] text-accent">{strings.home.seeAll}</button>
		</div>
		{#if concerns.current === undefined}
			<Card class="px-4 py-3.5" role="status" aria-label={strings.home.loadingConcerns}>
				<div class="mt-skel h-3.5 w-36"></div>
				<div class="mt-skel mt-2 h-3 w-20"></div>
			</Card>
		{:else if openConcerns.length === 0}
			<Card>
				<Row onclick={() => goto('/concerns')}>
					<span class="min-w-0 flex-1">
						<span class="block text-[14px] font-medium mt-muted">{strings.home.concernsEmpty}</span>
						<span class="block text-[12px] mt-muted">{strings.home.concernsEmptyHint}</span>
					</span>
					<span class="text-icon-disabled shrink-0">
						<Icon name="chevron-right" size={17} />
					</span>
				</Row>
			</Card>
		{:else}
			<Card class="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
				{#each openConcerns as concern (concern.id)}
					<Row onclick={() => goto(`/concerns/${concern.id}`)}>
						<span class="min-w-0 flex-1">
							<span class="block text-[14px] font-medium text-black dark:text-white truncate">
								{concern.title}
							</span>
							<span class="block text-[12px] mt-muted truncate">
								{concern.status === 'watching' ? strings.home.statusWatching : strings.home.statusActive}
							</span>
						</span>
						<span class="shrink-0 text-[13px] font-medium text-black/60 dark:text-white/65">
							{severityText(currentSeverity(concern, entriesFor(concern.id)))}
						</span>
						<span class="text-icon-disabled shrink-0">
							<Icon name="chevron-right" size={17} />
						</span>
					</Row>
				{/each}
			</Card>
		{/if}
	</div>

	<div>
		<div class="flex items-center justify-between px-1 pb-2">
			<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">{strings.home.sectionDoctors}</p>
			<button type="button" onclick={() => goto('/doctors')} class="text-[13px] text-accent">{strings.home.seeAll}</button>
		</div>
		{#if doctors.current === undefined}
			<Card class="px-4 py-3.5" role="status" aria-label={strings.home.loadingDoctors}>
				<div class="mt-skel h-3.5 w-32"></div>
				<div class="mt-skel mt-2 h-3 w-20"></div>
			</Card>
		{:else if activeDoctors.length === 0}
			<Card>
				<Row onclick={() => goto('/doctors')}>
					<span class="min-w-0 flex-1">
						<span class="block text-[14px] font-medium mt-muted">{strings.home.doctorsEmpty}</span>
						<span class="block text-[12px] mt-muted">{strings.home.doctorsEmptyHint}</span>
					</span>
					<span class="text-icon-disabled shrink-0">
						<Icon name="chevron-right" size={17} />
					</span>
				</Row>
			</Card>
		{:else}
			<Card class="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
				{#each activeDoctors.slice(0, 3) as doctor (doctor.id)}
					<Row onclick={() => goto(`/doctors/${doctor.id}`)}>
						<span class="min-w-0 flex-1">
							<span class="block text-[14px] font-medium text-black dark:text-white truncate">
								{doctor.name}
							</span>
							{#if doctor.specialty || doctor.organisation}
								<span class="block text-[12px] mt-muted truncate">
									{[doctor.specialty, doctor.organisation].filter(Boolean).join(' · ')}
								</span>
							{/if}
						</span>
						<span class="text-icon-disabled shrink-0">
							<Icon name="chevron-right" size={17} />
						</span>
					</Row>
				{/each}
			</Card>
		{/if}
	</div>

	{#if appState.profiles.length === 1}
		<Card>
			<Row onclick={() => ui.openJoin()}>
				<span
					class="w-9 h-9 rounded-full shrink-0 bg-accent/10 dark:bg-accent/[0.14] text-accent flex items-center justify-center"
				>
					<Icon name="users" size={18} />
				</span>
				<span class="min-w-0 flex-1">
					<span class="block text-[14px] font-medium text-black dark:text-white">{strings.home.joinTitle}</span>
					<span class="block text-[12px] mt-muted">{strings.home.joinHint}</span>
				</span>
				<span class="text-icon-disabled shrink-0">
					<Icon name="chevron-right" size={17} />
				</span>
			</Row>
		</Card>
	{/if}

	{#if !appState.canEdit && appointments.current && (appointments.current.length > 0 || activeDoctors.length > 0)}
		<p class="px-4 text-center text-[12px] mt-muted lg:col-span-2">
			{strings.errors.readOnlyChart}
		</p>
	{/if}
</div>
