import type {
	Appointment,
	Concern,
	ConcernEntry,
	Doctor,
	Medication,
	Pharmacy
} from '$lib/jazz.generated.ts';

export type SearchKind = 'doctors' | 'pharmacies' | 'visits' | 'medications' | 'concerns' | 'entries';

export type SearchDoc = {
	kind: SearchKind;
	id: string;
	/** Shown as the row title. */
	title: string;
	/** One short line under the title. */
	meta: string;
	href: string;
	/** The whole record as searchable text, already lowercased. */
	haystack: string;
	/** The text a match is quoted from. */
	body: string;
};

export type SearchHit = SearchDoc & { snippet: string };
export type SearchGroup = { kind: SearchKind; label: string; hits: SearchHit[] };

const GROUP_LABELS: Record<SearchKind, string> = {
	doctors: 'Doctors',
	pharmacies: 'Pharmacies',
	visits: 'Visits',
	medications: 'Medications',
	concerns: 'Concerns',
	entries: 'Entries'
};

const GROUP_ORDER: SearchKind[] = [
	'doctors',
	'pharmacies',
	'visits',
	'medications',
	'concerns',
	'entries'
];

const MAX_PER_GROUP = 6;

/** Lowercase and strip accents, so "cafe" finds "Café". */
export function fold(value: string | null | undefined): string {
	if (!value) return '';
	return value
		.toLowerCase()
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '');
}

function join(parts: (string | null | undefined)[]): string {
	return parts.filter((part) => !!part && part.trim().length > 0).join(' ');
}

type Input = {
	doctors: Doctor[];
	pharmacies: Pharmacy[];
	visits: Appointment[];
	medications: Medication[];
	concerns: Concern[];
	entries: ConcernEntry[];
	/** Date text for a visit row, made by the caller so this file stays free of display rules. */
	visitTitle: (visit: Appointment) => string;
	entryTitle: (entry: ConcernEntry) => string;
};

/** One searchable list for the whole profile. Built from rows already in the local store. */
export function buildIndex(input: Input): SearchDoc[] {
	const doctorName = new Map(input.doctors.map((doctor) => [doctor.id, doctor.name]));
	const concernTitle = new Map(input.concerns.map((concern) => [concern.id, concern.title]));
	const docs: SearchDoc[] = [];

	for (const doctor of input.doctors) {
		docs.push({
			kind: 'doctors',
			id: doctor.id,
			title: doctor.name,
			meta: join([doctor.specialty, doctor.organisation]) || 'Doctor',
			href: `/doctors/${doctor.id}`,
			haystack: fold(
				join([doctor.name, doctor.specialty, doctor.organisation, doctor.notes, doctor.address])
			),
			body: doctor.notes ?? doctor.organisation ?? doctor.specialty ?? ''
		});
	}

	for (const pharmacy of input.pharmacies) {
		docs.push({
			kind: 'pharmacies',
			id: pharmacy.id,
			title: pharmacy.name,
			meta: join([pharmacy.address, pharmacy.notes]) || 'Pharmacy',
			href: `/pharmacies/${pharmacy.id}`,
			haystack: fold(join([pharmacy.name, pharmacy.address, pharmacy.phone, pharmacy.notes])),
			body: pharmacy.notes ?? pharmacy.address ?? pharmacy.phone ?? ''
		});
	}

	for (const visit of input.visits) {
		const doctor = doctorName.get(visit.doctor_id) ?? '';
		docs.push({
			kind: 'visits',
			id: visit.id,
			title: input.visitTitle(visit),
			meta: join([doctor, visit.reason]),
			href: `/visits/${visit.id}`,
			haystack: fold(join([visit.reason, visit.notes, doctor])),
			body: visit.notes ?? visit.reason
		});
	}

	for (const med of input.medications) {
		docs.push({
			kind: 'medications',
			id: med.id,
			title: join([med.name, med.strength]),
			meta: join([med.dosage, med.frequency]),
			href: `/meds/${med.id}`,
			haystack: fold(
				join([
					med.name,
					med.strength,
					med.dosage,
					med.frequency,
					med.pharmacy,
					med.stop_reason
				])
			),
			body: join([med.dosage, med.frequency])
		});
	}

	for (const concern of input.concerns) {
		docs.push({
			kind: 'concerns',
			id: concern.id,
			title: concern.title,
			meta: concern.status === 'resolved' ? 'Resolved' : concern.status === 'watching' ? 'Watching' : 'Active',
			href: `/concerns/${concern.id}`,
			haystack: fold(join([concern.title, concern.notes])),
			body: concern.notes ?? ''
		});
	}

	for (const entry of input.entries) {
		docs.push({
			kind: 'entries',
			id: entry.id,
			title: input.entryTitle(entry),
			meta: concernTitle.get(entry.concern_id) ?? 'Concern',
			href: `/concerns/${entry.concern_id}`,
			haystack: fold(join([entry.note, concernTitle.get(entry.concern_id)])),
			body: entry.note ?? ''
		});
	}

	return docs;
}

/** A short piece of the match, so the row shows why it is there. */
function snippet(body: string, query: string): string {
	const text = body.replace(/\s+/g, ' ').trim();
	if (!text) return '';
	const at = fold(text).indexOf(fold(query));
	if (at <= 0) return text.length > 70 ? `${text.slice(0, 70)}…` : text;
	const start = Math.max(0, at - 24);
	const end = Math.min(text.length, at + query.length + 40);
	return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
}

/** Every token must appear somewhere in the record. Case and accents are ignored. */
export function searchChart(index: SearchDoc[], raw: string): SearchGroup[] {
	const tokens = fold(raw).split(/\s+/).filter(Boolean);
	if (tokens.length === 0) return [];

	const groups = new Map<SearchKind, SearchHit[]>();
	for (const doc of index) {
		if (!tokens.every((token) => doc.haystack.includes(token))) continue;
		const hit: SearchHit = {
			...doc,
			snippet: snippet(doc.body, tokens[0]) || doc.meta
		};
		const list = groups.get(doc.kind) ?? [];
		if (list.length < MAX_PER_GROUP) list.push(hit);
		groups.set(doc.kind, list);
	}

	return GROUP_ORDER.filter((kind) => groups.has(kind)).map((kind) => ({
		kind,
		label: GROUP_LABELS[kind],
		hits: groups.get(kind) ?? []
	}));
}
