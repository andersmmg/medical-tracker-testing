<script lang="ts">
	import { goto } from '$lib/nav.ts';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { CARD_CLASS } from '$lib/components/ui.ts';
	import { syncDoctors } from '$lib/data/doctors.ts';
	import { strings } from '$lib/strings.ts';
	import { appState } from '$lib/stores/app.svelte.ts';
	import { profileData } from '$lib/stores/profile-data.svelte.ts';
	import { ui } from '$lib/stores/ui.svelte.ts';
	import { getDb } from 'jazz-tools/svelte';
	import { onMount } from 'svelte';

	const db = getDb();

	// Contacts sits off the tab bar, so the list needs its own way back.
	onMount(() => ui.set({ title: strings.contacts.title, back: '/' }));

	// A newer edit made in another account is copied here when the page opens.
	$effect(() => {
		const account = appState.accountId;
		const ids = appState.profiles.map((profile) => profile.id);
		if (!account || ids.length === 0) return;
		void syncDoctors(db, account, ids);
	});

	type Place = {
		id: string;
		name: string;
		second: string;
		href: string;
		phone: string;
		email: string;
	};

	// Doctors first, then pharmacies, each in the order its own page uses.
	const places = $derived.by<Place[]>(() => {
		const doctors = profileData.doctors
			.filter((doctor) => !doctor.archived)
			.slice()
			.sort((a, b) => a.name.localeCompare(b.name))
			.map((doctor) => ({
				id: doctor.id,
				name: doctor.name,
				second: [doctor.specialty, doctor.organisation].filter(Boolean).join(' · '),
				href: `/doctors/${doctor.id}`,
				phone: doctor.phone ?? '',
				email: doctor.email ?? ''
			}));
		const pharmacies = profileData.pharmacies
			.slice()
			.sort((a, b) => a.name.localeCompare(b.name))
			.map((pharmacy) => ({
				id: pharmacy.id,
				name: pharmacy.name,
				second: [pharmacy.address, pharmacy.notes].filter(Boolean).join(' · '),
				href: `/pharmacies/${pharmacy.id}`,
				phone: pharmacy.phone ?? '',
				email: ''
			}));
		return [...doctors, ...pharmacies];
	});
	// A place is reachable when it has a phone or an email. The rest have neither.
	const reachable = $derived(places.filter((place) => place.phone.trim() || place.email.trim()));
	const unreachable = $derived(places.filter((place) => !place.phone.trim() && !place.email.trim()));

	function dial(phone: string): string {
		return `tel:${phone.replace(/[^\d+]/g, '')}`;
	}
</script>

{#snippet placeRow(place: Place)}
	<div class="flex items-stretch">
		<button
			type="button"
			onclick={() => goto(place.href)}
			class="flex min-w-0 flex-1 items-center gap-3 py-3 pl-3.5 pr-3 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
		>
			<span class="min-w-0 flex-1">
				<span class="block truncate text-[14px] font-medium text-black dark:text-white">
					{place.name}
				</span>
				{#if place.second}
					<span class="block truncate text-[12px] mt-muted">{place.second}</span>
				{/if}
			</span>
			<span class="shrink-0 text-icon-disabled" aria-hidden="true">
				<Icon name="chevron-right" size={17} />
			</span>
		</button>
		{#if place.phone}
			<a
				href={dial(place.phone)}
				class="flex min-h-11 w-11 shrink-0 items-center justify-center border-l border-black/[0.05] text-icon-muted active:bg-black/[0.03] dark:border-white/[0.07] dark:active:bg-white/[0.05]"
				aria-label={strings.a11y.call(place.name)}
			>
				<Icon name="phone" size={17} />
			</a>
		{/if}
		{#if place.email}
			<a
				href={`mailto:${place.email}`}
				class="flex min-h-11 w-11 shrink-0 items-center justify-center border-l border-black/[0.05] text-icon-muted active:bg-black/[0.03] dark:border-white/[0.07] dark:active:bg-white/[0.05]"
				aria-label={strings.a11y.email(place.name)}
			>
				<Icon name="mail" size={17} />
			</a>
		{/if}
	</div>
{/snippet}

{#if !profileData.loaded}
	<div class="space-y-2 px-3" role="status" aria-label={strings.doctors.loading}>
		<div class="mt-skel h-16 rounded-2xl"></div>
		<div class="mt-skel h-16 rounded-2xl"></div>
		<div class="mt-skel h-16 rounded-2xl"></div>
	</div>
{:else if places.length === 0}
	<EmptyState icon="phone" />
{:else}
	<div class="space-y-3 px-3">
		{#if reachable.length > 0}
			<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
				{#each reachable as place (place.id)}
					{@render placeRow(place)}
				{/each}
			</div>
		{/if}

		{#if unreachable.length > 0}
			<div>
				<p class="px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.09em] mt-muted">
					{strings.contacts.noContact}
				</p>
				<div class="{CARD_CLASS} divide-y divide-black/[0.05] dark:divide-white/[0.07]">
					{#each unreachable as place (place.id)}
						{@render placeRow(place)}
					{/each}
				</div>
			</div>
		{/if}
	</div>
{/if}
