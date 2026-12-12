<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import Card from '$lib/components/Card.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import MedLook from '$lib/components/MedLook.svelte';
	import QuietMark from '$lib/components/QuietMark.svelte';
	import Row from '$lib/components/Row.svelte';
	import { formatDate, formatTime, isVisitPassed, relativeDays } from '$lib/dates.ts';
	import {
		currentSeverity,
		isOpen,
		isQuiet,
		lastEntryAt,
		lastEntryWhen,
		severityWord
	} from '$lib/concerns.ts';
	import { hasLook } from '$lib/med-look.ts';
	import { viewStatus } from '$lib/medications.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { sharedVisits } from '$lib/stores/shared-visits.svelte.ts';
	import { toast } from '$lib/stores/toast.svelte.ts';
	import { strings } from '$lib/strings.ts';
	import type { Appointment } from '$lib/jazz.generated.ts';
	import { clock } from '$lib/stores/clock.svelte.ts';

	// Visits may also come from picked profiles, on the primary profile only.
	const appointments = $derived(
		sharedVisits.usable ? [...profileData.appointments, ...sharedVisits.visits] : profileData.appointments
	);
	// Only the next visit may name another profile's doctor; the list stays ours.
	const doctors = $derived(profileData.doctors);
	const visitDoctors = $derived(
		sharedVisits.usable ? [...profileData.doctors, ...sharedVisits.doctors] : profileData.doctors
	);
	const ready = $derived(profileData.loaded && (sharedVisits.usable ? sharedVisits.ready : true));
	const medications = $derived(profileData.medications);
	const concerns = $derived(profileData.concerns);
	const concernEntries = $derived(profileData.concernEntries);
	const visitItems = $derived(profileData.visitItems);

	const upcoming = $derived(
		appointments
			.filter((visit) => visit.status === 'upcoming' && !isVisitPassed(visit.starts_at, clock.now))
			.slice()
			.sort((a, b) => a.starts_at.getTime() - b.starts_at.getTime())
	);
	const next = $derived(upcoming[0] ?? null);
	// Still marked upcoming but already started. They sit under the next visit,
	// newest first, so the one most likely to need a note comes first.
	const passed = $derived(
		appointments
			.filter((visit) => visit.status === 'upcoming' && isVisitPassed(visit.starts_at, clock.now))
			.slice()
			.sort((a, b) => b.starts_at.getTime() - a.starts_at.getTime())
	);
	const sectionTitle = $derived(
		next || passed.length === 0 ? strings.home.sectionNextVisit : strings.home.passedHeading
	);
	/** The doctor a visit names, including one from a picked profile. */
	function visitDoctor(visit: Appointment): string {
		return visitDoctors.find((row) => row.id === visit.doctor_id)?.name ?? '';
	}
	const nextDoctor = $derived(next ? visitDoctor(next) : '');
	/** The profile a visit comes from, when it is not the active one. */
	const nextFrom = $derived(
		next && next.profile_id !== appState.activeProfileId
			? (appState.profiles.find((row) => row.id === next.profile_id) ?? null)
			: null
	);
	const nextBringUps = $derived(
		next ? visitItems.filter((item) => item.appointment_id === next.id).length : 0
	);
	const activeDoctors = $derived(
		doctors
			.filter((row) => !row.archived)
			.slice()
			.sort((a, b) => a.name.localeCompare(b.name))
	);
	// The three most recently started active medicines, one short list.
	const activeMeds = $derived(
		medications
			.filter((med) => viewStatus(med) === 'active')
			.slice()
			.sort((a, b) => {
				const at = a.start_date?.getTime() ?? Number.NEGATIVE_INFINITY;
				const bt = b.start_date?.getTime() ?? Number.NEGATIVE_INFINITY;
				return bt - at || a.name.localeCompare(b.name);
			})
			.slice(0, 3)
	);
	// Open concerns (active or watching together), oldest last entry first, at
	// most three: the ones that need an entry soonest sit at the top. A concern
	// with no entry counts as the oldest.
	const openConcerns = $derived(
		concerns
			.filter((concern) => isOpen(concern))
			.slice()
			.sort(
				(a, b) =>
					lastEntryAt(entriesFor(a.id)) - lastEntryAt(entriesFor(b.id)) ||
					a.title.localeCompare(b.title)
			)
			.slice(0, 3)
	);

	function entriesFor(concernId: string) {
		return concernEntries.filter((entry) => entry.concern_id === concernId);
	}

	function addEntry(concernId: string) {
		void goto(`/concerns/${concernId}/entries/new?from=home`);
	}

	function openNext(visit: { id: string; profile_id: string }) {
		if (visit.profile_id !== appState.activeProfileId) {
			// The app switched profiles for this tap, so say which one it opened.
			const name = appState.profiles.find((row) => row.id === visit.profile_id)?.name;
			appState.setActive(visit.profile_id);
			if (name) toast.show(strings.profile.switchedTo(name));
		}
		void goto(`/visits/${visit.id}`);
	}

	function severityText(value: number): string {
		return strings.concerns.severityText(value, severityWord(value));
	}

	// A new profile has nothing in it yet. The card waits for every table to
	// answer, so it never shows on a profile that has rows, and the viewer of
	// someone else's empty profile is not offered forms it cannot use.
	const startHere = $derived(
		profileData.loaded &&
			appState.canEdit &&
			doctors.length === 0 &&
			medications.length === 0 &&
			concerns.length === 0 &&
			profileData.appointments.length === 0
	);

	const startHereSteps = [
		{ href: '/doctors/new', label: strings.home.startHereDoctor },
		{ href: '/meds/new', label: strings.home.startHereMedication },
		{ href: '/concerns/new', label: strings.home.startHereConcern }
	];
</script>

{#snippet passedRow(visit: Appointment)}
	<button
		type="button"
		onclick={() => openNext(visit)}
		class="flex min-h-11 w-full items-center gap-3 px-3.5 py-2.5 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
	>
		<span class="min-w-0 flex-1">
			<span class="flex min-w-0 items-center gap-2">
				<span class="truncate text-[14px] font-medium text-black dark:text-white">
					{visitDoctor(visit) || visit.reason || strings.visits.title}
				</span>
				<span
					class="shrink-0 whitespace-nowrap rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-medium text-accent dark:bg-accent/[0.14]"
				>
					{strings.common.needsUpdate}
				</span>
			</span>
			<span class="mt-0.5 block truncate text-[12px] mt-muted">
				{[formatDate(visit.starts_at), formatTime(visit.starts_at), visitDoctor(visit) ? visit.reason : '']
					.filter(Boolean)
					.join(' · ')}
			</span>
		</span>
		<span class="shrink-0 text-icon-disabled" aria-hidden="true">
			<Icon name="chevron-right" size={15} />
		</span>
	</button>
{/snippet}

<div class="space-y-3 px-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0">
	{#if startHere}
		<div class="lg:col-span-2">
			<Card class="p-3.5">
				<p class="text-[14px] font-semibold text-black dark:text-white">
					{strings.home.startHereTitle}
				</p>
				<div class="mt-1.5 space-y-0.5">
					{#each startHereSteps as step, index (step.href)}
						<button
							type="button"
							class="flex min-h-11 w-full items-center gap-3 rounded-lg px-1 text-left active:bg-black/[0.04] dark:active:bg-white/[0.06]"
							onclick={() => goto(step.href)}
						>
							<span
								class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/10 text-[12px] font-semibold text-accent dark:bg-accent/[0.14]"
								aria-hidden="true"
							>
								{index + 1}
							</span>
							<span class="min-w-0 flex-1 truncate text-[14px] text-black dark:text-white">
								{step.label}
							</span>
							<span class="shrink-0 text-icon-disabled" aria-hidden="true">
								<Icon name="chevron-right" size={17} />
							</span>
						</button>
					{/each}
				</div>
			</Card>
		</div>
	{/if}

	<div>
	<div class="flex items-center justify-between px-1 pb-2">
		<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">{sectionTitle}</p>
		<button type="button" onclick={() => goto('/visits')} class="text-[13px] text-accent active:bg-black/[0.03] dark:active:bg-white/[0.05]">{strings.home.seeAll}</button>
	</div>
	{#if !ready}
		<Card class="min-h-[148px] p-3.5" role="status" aria-label={strings.home.loadingNextVisit}>
			<div class="mt-skel h-3 w-20"></div>
			<div class="mt-skel mt-4 h-[22px] w-48"></div>
			<div class="mt-skel mt-3 h-3.5 w-28"></div>
			<div class="mt-skel mt-2 h-3 w-24"></div>
		</Card>
	{:else if next}
		<Card class="p-0">
			<button
				type="button"
				onclick={() => openNext(next)}
				class="flex w-full items-center gap-3 p-3.5 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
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
						{[`${formatDate(next.starts_at)} · ${formatTime(next.starts_at)}`, nextDoctor ? next.reason : '']
							.filter(Boolean)
							.join(' · ')}
					</span>
					{#if nextFrom}
						<span class="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full bg-black/[0.04] dark:bg-white/[0.08] px-2 py-0.5">
							<span class="h-1.5 w-1.5 shrink-0 rounded-full" style="background-color: {nextFrom.colour}"></span>
							<span class="truncate text-[11px] font-medium text-black/60 dark:text-white/65">{nextFrom.name}</span>
						</span>
					{/if}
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
			{#if passed.length > 0}
				<div
					class="divide-y divide-black/[0.05] border-t border-black/[0.05] dark:divide-white/[0.07] dark:border-white/[0.07]"
				>
					{#each passed as visit (visit.id)}
						{@render passedRow(visit)}
					{/each}
				</div>
			{/if}
		</Card>
	{:else if passed.length > 0}
		<Card class="p-0">
			<div class="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
				{#each passed as visit (visit.id)}
					{@render passedRow(visit)}
				{/each}
			</div>
		</Card>
	{:else}
		<Card class="min-h-[148px] p-3.5">
			<p class="text-[15px] font-medium mt-muted">{strings.home.visitsEmpty}</p>
			<p class="text-[13px] mt-muted">{strings.home.visitsEmptyHint}</p>
		</Card>
	{/if}
	</div>

	<div>
		<div class="flex items-center justify-between px-1 pb-2">
			<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">{strings.home.sectionMedications}</p>
			<button type="button" onclick={() => goto('/meds')} class="text-[13px] text-accent active:bg-black/[0.03] dark:active:bg-white/[0.05]">{strings.home.seeAll}</button>
		</div>
		{#if !ready}
			<Card class="px-3.5 py-3" role="status" aria-label={strings.home.loadingMedications}>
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
							<span class="flex min-w-0 items-center gap-1.5 text-[14px] font-medium text-black dark:text-white">
								{#if hasLook(med)}<MedLook shape={med.look_shape} colour={med.look_color} size={13} />{/if}
								<span class="truncate">{med.name}{med.strength ? ` ${med.strength}` : ''}</span>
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
			<button type="button" onclick={() => goto('/concerns')} class="text-[13px] text-accent active:bg-black/[0.03] dark:active:bg-white/[0.05]">{strings.home.seeAll}</button>
		</div>
		{#if !ready}
			<Card class="px-3.5 py-3" role="status" aria-label={strings.home.loadingConcerns}>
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
					<div class="flex items-stretch">
						<button
							type="button"
							onclick={() => goto(`/concerns/${concern.id}`)}
							class="flex min-w-0 flex-1 items-center gap-3 py-3 pl-3.5 pr-3 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
						>
							<span class="min-w-0 flex-1">
								<span class="flex min-w-0 items-center gap-1.5">
									<span class="truncate text-[14px] font-medium text-black dark:text-white">
										{concern.title}
									</span>
									{#if isQuiet(concern, entriesFor(concern.id))}<QuietMark />{/if}
								</span>
								<span class="block text-[12px] mt-muted truncate">
									{lastEntryWhen(entriesFor(concern.id))}
								</span>
							</span>
							<span class="shrink-0 text-[13px] font-medium text-black/60 dark:text-white/65">
								{severityText(currentSeverity(concern, entriesFor(concern.id)))}
							</span>
							<span class="shrink-0 text-icon-disabled" aria-hidden="true">
								<Icon name="chevron-right" size={17} />
							</span>
						</button>
						{#if appState.canEdit}
							<button
								type="button"
								class="flex min-h-11 w-11 shrink-0 items-center justify-center border-l border-black/[0.05] text-icon-muted active:bg-black/[0.03] dark:border-white/[0.07] dark:active:bg-white/[0.05]"
								aria-label={strings.a11y.addEntryFor(concern.title)}
								onclick={() => addEntry(concern.id)}
							>
								<Icon name="plus" size={17} />
							</button>
						{/if}
					</div>
				{/each}
			</Card>
		{/if}
	</div>

	<div>
		<div class="flex items-center justify-between px-1 pb-2">
			<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">{strings.home.sectionDoctors}</p>
			<button type="button" onclick={() => goto('/doctors')} class="text-[13px] text-accent active:bg-black/[0.03] dark:active:bg-white/[0.05]">{strings.home.seeAll}</button>
		</div>
		{#if !ready}
			<Card class="px-3.5 py-3" role="status" aria-label={strings.home.loadingDoctors}>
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

	<div class="lg:col-span-2">
		<Card class="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
			<Row onclick={() => goto('/contacts')}>
				<span
					class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/[0.04] text-icon-muted dark:bg-white/[0.08]"
				>
					<Icon name="phone" size={17} />
				</span>
				<span class="min-w-0 flex-1 text-[14px] font-medium text-black dark:text-white">
					{strings.contacts.title}
				</span>
				<span class="text-icon-disabled shrink-0">
					<Icon name="chevron-right" size={17} />
				</span>
			</Row>
			{#if appState.canEdit}
				<Row onclick={() => goto('/pharmacies')}>
					<span
						class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/[0.04] text-icon-muted dark:bg-white/[0.08]"
					>
						<Icon name="pin" size={17} />
					</span>
					<span class="min-w-0 flex-1 text-[14px] font-medium text-black dark:text-white">
						{strings.pharmacies.manage}
					</span>
					<span class="text-icon-disabled shrink-0">
						<Icon name="chevron-right" size={17} />
					</span>
				</Row>
			{/if}
			<Row onclick={() => goto('/charts')}>
				<span
					class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/[0.04] text-icon-muted dark:bg-white/[0.08]"
				>
					<Icon name="chart" size={17} />
				</span>
				<span class="min-w-0 flex-1 text-[14px] font-medium text-black dark:text-white">
					{strings.charts.title}
				</span>
				<span class="text-icon-disabled shrink-0">
					<Icon name="chevron-right" size={17} />
				</span>
			</Row>
		</Card>
	</div>

	{#if !appState.canEdit && profileData.loaded && (appointments.length > 0 || activeDoctors.length > 0)}
		<p class="px-3 text-center text-[12px] mt-muted lg:col-span-2">
			{strings.errors.readOnlyProfile}
		</p>
	{/if}
</div>
