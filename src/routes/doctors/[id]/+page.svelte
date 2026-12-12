<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import { page } from '$app/stores';
	import ActionRow from '$lib/components/ActionRow.svelte';
	import DeleteSheet from '$lib/components/DeleteSheet.svelte';
	import DoctorShareSheet from '$lib/components/DoctorShareSheet.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import MedLook from '$lib/components/MedLook.svelte';
	import QuietMark from '$lib/components/QuietMark.svelte';
	import Saved from '$lib/components/Saved.svelte';
	import ShowMore, { STEP } from '$lib/components/ShowMore.svelte';
	import { CARD_CLASS, initial, ROW_CLASS } from '$lib/components/ui.ts';
	import {
		CONCERN_STATUS_LABELS,
		currentSeverity,
		isOpen,
		isQuiet,
		severityWord
	} from '$lib/concerns.ts';
	import {
		deleteDoctor,
		doctorCopies,
		normaliseUrl,
		setDoctorArchived,
		syncDoctors,
		writableProfileIds
	} from '$lib/data/doctors.ts';
	import { hasLook } from '$lib/med-look.ts';
	import { restoreDoctor } from '$lib/data/restore.ts';
	import { offerUndo } from '$lib/deletes.ts';
	import {
		formatDate,
		formatDateTime,
		isVisitPassed,
		relativeDays,
		VISIT_STATUS_LABELS
	} from '$lib/dates.ts';
	import { newestFirst } from '$lib/history.ts';
	import { strings } from '$lib/strings.ts';
	import { toast } from '$lib/stores/toast.svelte.ts';
	import { clock } from '$lib/stores/clock.svelte.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { sharedVisits } from '$lib/stores/shared-visits.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import type { Doctor } from '$lib/jazz.generated.ts';
	import { getDb } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	const db = getDb();
	const id = $derived($page.params.id);
	let profileIdAtStart: string | null = appState.activeProfileId;

	const doctors = $derived(profileData.doctors);
	// A shared doctor opens from the main list without switching profile.
	const sharedDoctors = $derived(sharedVisits.usable ? sharedVisits.doctors : []);
	const appointments = $derived(
		sharedVisits.usable
			? [...profileData.appointments, ...sharedVisits.visits]
			: profileData.appointments
	);
	const concernTags = $derived(profileData.concernDoctors);
	const concerns = $derived(profileData.concerns);
	const concernEntries = $derived(profileData.concernEntries);
	const medications = $derived(profileData.medications);

	const doctor = $derived(
		doctors.find((row) => row.id === id) ?? sharedDoctors.find((row) => row.id === id) ?? null
	);
	/** True when this doctor belongs to the profile that is open. */
	const own = $derived(!!doctor && doctor.profile_id === appState.activeProfileId);
	/** Concerns tagged to this doctor: open ones first, then the rest. */
	const taggedConcerns = $derived.by(() => {
		const ids = new Set(
			concernTags
				.filter((tag) => tag.doctor_id === id)
				.map((tag) => tag.concern_id)
		);
		const rows = concerns.filter((concern) => ids.has(concern.id));
		const open = rows.filter((concern) => isOpen(concern));
		const rest = rows.filter((concern) => !isOpen(concern));
		return [...open, ...rest];
	});

	function entriesFor(concernId: string) {
		return concernEntries.filter((entry) => entry.concern_id === concernId);
	}

	function severityText(value: number): string {
		return `${value} · ${severityWord(value)}`;
	}
	const visits = $derived(appointments.filter((v) => v.doctor_id === id));
	const upcoming = $derived(
		visits
			.filter((v) => v.status === 'upcoming' && !isVisitPassed(v.starts_at, clock.now))
			.sort((a, b) => a.starts_at.getTime() - b.starts_at.getTime())
	);
	const past = $derived(
		visits
			.filter((v) => v.status !== 'upcoming')
			.sort(newestFirst((row) => row.starts_at))
	);
	// Five past visits at a time, newest first. The rest stay one tap away.
	let shownPast = $state(STEP);
	const visiblePast = $derived(past.slice(0, shownPast));
	const hiddenPast = $derived(past.length - visiblePast.length);
	const portal = $derived(doctor?.portal_url ? normaliseUrl(doctor.portal_url) : null);
	/** Medicines this doctor prescribes. */
	const prescribed = $derived(
		medications
			.filter((med) => med.prescriber_id === id)
			.slice()
			.sort((a, b) => a.name.localeCompare(b.name))
	);

	let saved = $state<'idle' | 'saving' | 'saved' | 'error'>('idle');
	let confirming = $state(false);
	let sharing = $state(false);
	/** Every copy of this doctor's link that this person can read. */
	let copies = $state<Doctor[]>([]);
	let copiesReady = $state(false);
	/** The profiles this person can write. */
	let writable = $state<Set<string>>(new Set());
	let writableReady = $state(false);
	/** Bumped after a share or link, so the copies load again. */
	let linkVersion = $state(0);

	const sharedCount = $derived(new Set(copies.map((row) => row.profile_id)).size);
	const otherWritable = $derived(
		appState.profiles.filter(
			(profile) => profile.id !== appState.activeProfileId && writable.has(profile.id)
		)
	);
	const shareProfiles = $derived.by(() => {
		const has = new Set(copies.map((row) => row.profile_id));
		return otherWritable.filter((profile) => !has.has(profile.id));
	});
	const shareDisabled = $derived(
		copiesReady && writableReady && shareProfiles.length === 0
	);

	function openEdit() {
		void goto(`/doctors/${id}/edit`, { replaceState: true });
	}

	onMount(() => ui.set({ title: strings.doctors.titleOne, back: '/doctors' }));

	$effect(() => {
		if (!ui.nav) return;
		ui.nav.title = doctor?.name ?? strings.doctors.titleOne;
		const canEdit = appState.canEdit && own;
		ui.nav.actionLabel = canEdit ? strings.doctors.edit : undefined;
		ui.nav.action = canEdit ? openEdit : undefined;
	});

	// An edit made in another account may be newer than this copy: the newest wins.
	$effect(() => {
		const link = doctor?.link_id ?? '';
		const account = appState.accountId;
		const ids = appState.profiles.map((profile) => profile.id);
		if (!link || !account || ids.length === 0) return;
		void syncDoctors(db, account, ids);
	});

	// The other copies of this link, and the profiles this person can write.
	$effect(() => {
		const row = doctor;
		const ids = appState.profiles.map((profile) => profile.id);
		const account = appState.accountId;
		const version = linkVersion;
		let live = true;
		copiesReady = false;
		writableReady = false;
		void doctorCopies(db, row?.link_id ?? '', ids).then((found) => {
			if (!live || version !== linkVersion) return;
			copies = found;
			copiesReady = true;
		});
		if (!account) {
			writable = new Set();
			writableReady = true;
			return () => {
				live = false;
			};
		}
		void writableProfileIds(db, account).then((found) => {
			if (!live) return;
			writable = found;
			writableReady = true;
		});
		return () => {
			live = false;
		};
	});

	// A profile switch leaves this record behind.
	$effect(() => {
		const current = appState.activeProfileId;
		if (!profileIdAtStart) {
			profileIdAtStart = current;
			return;
		}
		if (current && current !== profileIdAtStart) void goto('/doctors');
	});

	function toggleArchive() {
		if (!doctor) return;
		setDoctorArchived(db, doctor.id, !doctor.archived);
		saved = 'saved';
	}

	function removeDoctor() {
		if (!doctor) return;
		const row = { ...doctor };
		try {
			deleteDoctor(db, doctor);
			confirming = false;
			offerUndo(strings.doctors.deleted, () => restoreDoctor(db, row), 'doctor');
			void goto('/doctors');
		} catch (cause) {
			console.error('Could not delete the doctor', cause);
			confirming = false;
			toast.show(strings.doctors.errorSave);
		}
	}
</script>

{#if !profileData.loaded}
	<div class="space-y-2 px-3" role="status" aria-label={strings.doctors.loading}>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
	<div class="mt-skel h-16 rounded-2xl"></div>
</div>
{:else if !doctor}
	<EmptyState
		icon="doctors"
		title={strings.doctors.emptyNotFound}
		text={strings.doctors.emptyNotFoundText}
	/>
{:else}
	<div class="px-3 space-y-3">
		<section class={CARD_CLASS}>
			<div class="p-4">
				<div class="flex items-start gap-3">
					<span
						class="w-11 h-11 rounded-full shrink-0 bg-accent/10 dark:bg-accent/[0.14] text-accent flex items-center justify-center text-[18px] font-semibold"
					>
						{initial(doctor.name)}
					</span>
					<div class="min-w-0 flex-1">
						<h1
							class="text-[20px] leading-tight font-semibold tracking-tight text-black dark:text-white"
						>
							{doctor.name}
						</h1>
						{#if doctor.specialty}
							<p class="text-[13px] mt-muted">{doctor.specialty}</p>
						{/if}
						{#if doctor.organisation}
							<p class="text-[13px] mt-muted">{doctor.organisation}</p>
						{/if}
						{#if doctor.link_id}
							<span
								class="mt-2 inline-flex items-center gap-1.5 rounded-full bg-black/[0.05] px-2.5 py-1 text-[12px] font-medium text-black/55 dark:bg-white/[0.08] dark:text-white/60"
							>
								<Icon name="users" size={13} class="text-icon-muted" />
								{strings.doctors.sharedBadge(sharedCount)}
							</span>
						{/if}
					</div>
					<Saved state={saved} />
				</div>

				{#if doctor.archived}
					<p
						class="mt-3 inline-flex items-center gap-1.5 text-[12px] font-medium text-black/55 dark:text-white/60 bg-black/[0.05] dark:bg-white/[0.08] rounded-full px-2.5 py-1"
					>
						<Icon name="archive" size={13} class="text-icon-muted" /> {strings.doctors.archived}
					</p>
				{/if}

				{#if doctor.phone || doctor.email || portal}
					<div class="mt-4 flex gap-2">
						{#if doctor.phone}
							<a
								href="tel:{doctor.phone}"
								class="flex-1 h-11 rounded-xl bg-black/[0.04] dark:bg-white/[0.08] flex items-center justify-center gap-1.5 text-[13px] font-medium text-black dark:text-white active:brightness-95"
							>
								<Icon name="phone" size={16} /> {strings.doctors.call}
							</a>
						{/if}
						{#if doctor.email}
							<a
								href="mailto:{doctor.email}"
								class="flex-1 h-11 rounded-xl bg-black/[0.04] dark:bg-white/[0.08] flex items-center justify-center gap-1.5 text-[13px] font-medium text-black dark:text-white active:brightness-95"
							>
								<Icon name="mail" size={16} /> {strings.doctors.email}
							</a>
						{/if}
						{#if portal}
							<a
								href={portal}
								target="_blank"
								rel="noreferrer"
								class="flex-1 h-11 rounded-xl bg-black/[0.04] dark:bg-white/[0.08] flex items-center justify-center gap-1.5 text-[13px] font-medium text-black dark:text-white active:brightness-95"
							>
								<Icon name="globe" size={16} /> {strings.doctors.portal}
							</a>
						{/if}
					</div>
				{/if}

				{#if doctor.address}
					<p class="mt-3 flex gap-2 text-[13px] mt-muted">
						<span class="shrink-0 mt-[1px]"><Icon name="pin" size={15} /></span>
						<span class="whitespace-pre-line">{doctor.address}</span>
					</p>
				{/if}
			</div>
		</section>

		{#if doctor.link_id}
			<p class="px-1 text-[12px] mt-muted">{strings.doctors.sharedNote}</p>
		{/if}

		{#if own || upcoming.length > 0}
			{#if upcoming.length > 0}
				{@const next = upcoming[0]}
				<div>
				<div class="flex items-center justify-between px-1 pb-2">
					<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">{strings.doctors.nextVisit}</p>
					{#if appState.canEdit && own && !doctor.archived}
						<button type="button" onclick={() => goto(`/visits/new?doctor=${doctor.id}`)} class="text-[13px] text-accent active:bg-black/[0.03] dark:active:bg-white/[0.05]">
							{strings.doctors.newVisit}
						</button>
					{/if}
				</div>
				<button type="button"
					onclick={() => goto(`/visits/${next.id}`)}
					class="{CARD_CLASS} block w-full text-left p-3.5 active:bg-black/[0.03] dark:active:bg-white/[0.05]"
				>
					<div class="flex items-center justify-between gap-3">
						<div class="min-w-0">
							<p class="text-[15px] font-medium text-black dark:text-white">
								{formatDate(next.starts_at)}
							</p>
							<p class="text-[13px] mt-muted truncate">{next.reason}</p>
						</div>
						<p class="text-[12px] text-accent shrink-0">
							{relativeDays(next.starts_at)}
						</p>
					</div>
				</button>
			</div>
			{:else}
				<div class="flex items-center justify-between px-1">
					<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">{strings.doctors.nextVisit}</p>
					{#if appState.canEdit && own && !doctor.archived}
						<button type="button" onclick={() => goto(`/visits/new?doctor=${doctor.id}`)} class="text-[13px] text-accent active:bg-black/[0.03] dark:active:bg-white/[0.05]">
							{strings.doctors.newVisit}
						</button>
					{/if}
				</div>
			{/if}
		{/if}

		{#if own || past.length > 0}
			<div>
				<div class="flex items-center justify-between px-1 pb-2">
					<p class="text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
						{strings.doctors.pastVisits}
				</p>
				{#if hiddenPast > 0}
					<button
						type="button"
						onclick={() => goto(`/visits?doctor=${doctor.id}`, { keepBack: true })}
						class="text-[13px] text-accent active:bg-black/[0.03] dark:active:bg-white/[0.05]">{strings.home.seeAll}</button>
				{/if}
			</div>
			{#if past.length === 0}
				<p class="px-1 py-2 text-[13px] mt-muted">{strings.doctors.emptyNoPastVisits}</p>
			{:else}
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#each visiblePast as visit (visit.id)}
						<button type="button" onclick={() => goto(`/visits/${visit.id}`)} class={ROW_CLASS}>
							<span class="min-w-0 flex-1">
								<span class="block text-[14px] font-medium text-black dark:text-white truncate">
									{strings.common.visitLine(formatDate(visit.starts_at), visit.reason)}
								</span>
								<span class="block text-[12px] mt-muted">
									{VISIT_STATUS_LABELS[visit.status]}
								</span>
							</span>
							<span class="text-icon-disabled shrink-0">
								<Icon name="chevron-right" size={18} />
							</span>
						</button>
					{/each}
				</div>
				{#if hiddenPast > 0}
					<ShowMore hidden={hiddenPast} onclick={() => (shownPast += STEP)} />
				{/if}
			{/if}
			</div>
		{/if}

		{#if taggedConcerns.length > 0}
			<div>
				<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.doctors.concerns}
				</p>
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#each taggedConcerns as concern (concern.id)}
						<button type="button" onclick={() => goto(`/concerns/${concern.id}`)} class={ROW_CLASS}>
							<span class="min-w-0 flex-1">
								<span class="flex min-w-0 items-center gap-1.5">
									<span class="truncate text-[14px] font-medium text-black dark:text-white">
										{concern.title}
									</span>
									{#if isQuiet(concern, entriesFor(concern.id))}<QuietMark />{/if}
								</span>
								<span class="block text-[12px] mt-muted">
									{CONCERN_STATUS_LABELS[concern.status]}
								</span>
							</span>
							<span class="shrink-0 text-[13px] font-medium text-black/60 dark:text-white/65">
								{severityText(currentSeverity(concern, entriesFor(concern.id)))}
							</span>
							<span class="text-icon-disabled shrink-0">
								<Icon name="chevron-right" size={18} />
							</span>
						</button>
					{/each}
				</div>
			</div>
		{/if}

		{#if prescribed.length > 0}
			<div>
				<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.doctors.prescribes}
				</p>
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#each prescribed as med (med.id)}
						<button type="button" onclick={() => goto(`/meds/${med.id}`)} class={ROW_CLASS}>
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
						</button>
					{/each}
				</div>
			</div>
		{/if}

		{#if doctor.notes}
			<div>
				<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.doctors.notesSection}
				</p>
				<div class="{CARD_CLASS} p-3.5">
					<p class="text-[14px] leading-relaxed text-black dark:text-white whitespace-pre-line">
						{doctor.notes}
					</p>
				</div>
			</div>
		{/if}

		{#if appState.canEdit && own}
			<div class="pt-2">
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					<ActionRow
						icon="users"
						label={strings.doctors.share}
						disabled={shareDisabled}
						onclick={() => (sharing = true)}
					/>
					{#if shareDisabled}
						<div class="px-3.5 pb-2.5">
							<p class="text-[12px] mt-muted">{strings.doctors.shareDisabled}</p>
						</div>
					{/if}
					<ActionRow
						icon="archive"
						label={doctor.archived ? strings.doctors.restore : strings.doctors.archive}
						onclick={toggleArchive}
					/>
					{#if !doctor.link_id}
						<ActionRow
							icon="trash"
							tone="danger"
							label={strings.doctors.deleteDoctor}
							onclick={() => (confirming = true)}
						/>
					{/if}
				</div>
				<p class="mt-2 text-[11px] mt-muted text-center">
					{strings.doctors.archivedHint}
				</p>
			</div>
		{/if}
	</div>

	{#if !doctor.link_id}
		<DeleteSheet
			bind:open={confirming}
			title={strings.doctors.deleteTitle}
			name={doctor.name}
			body={strings.doctors.deleteBody}
			confirmLabel={strings.nav.delete}
			tier="doctor"
			onConfirm={removeDoctor}
		/>
	{/if}

	<DoctorShareSheet
		bind:open={sharing}
		{doctor}
		profiles={shareProfiles}
		onDone={() => (linkVersion += 1)}
	/>
{/if}
