import type { Db } from 'jazz-tools';
import type {
	Appointment,
	Concern,
	ConcernCategory,
	ConcernDoctor,
	ConcernEntry,
	Doctor,
	Medication,
	MedicationChange,
	Profile,
	VisitConcern,
	VisitItem
} from '$lib/jazz.generated.ts';
import { app } from '$lib/jazz.generated.ts';
import { createProfile, deleteProfileRecords, PROFILE_COLOURS } from '$lib/profiles.ts';
import { cleanTags } from '$lib/tags.ts';
import { writtenAt } from '$lib/history.ts';
import { APP_VERSION } from '$lib/version.ts';

/** The marker that tells a Medical Tracker file from any other JSON file. */
export const PROFILE_FILE_FORMAT = 'medical-tracker-profile';
/** Bump only when the file layout changes in a way older code cannot read. */
export const PROFILE_FILE_VERSION = 1;

type Iso<T> = T extends Date ? string : T;
type FileRow<T> = { [K in keyof Omit<T, 'profile_id'>]: Iso<Omit<T, 'profile_id'>[K]> };

/**
 * One profile and everything linked to it. Local record ids stay in the file
 * only so the links can be rebuilt; the importer gives every row a new id.
 */
export type ProfileFile = {
	format: typeof PROFILE_FILE_FORMAT;
	version: number;
	exported_at: string;
	app_version: string;
	profile: { name: string; colour: string; is_self: boolean };
	doctors: FileRow<Doctor>[];
	concern_categories: FileRow<ConcernCategory>[];
	concerns: FileRow<Concern>[];
	concern_doctors: FileRow<ConcernDoctor>[];
	concern_entries: FileRow<ConcernEntry>[];
	medications: FileRow<Medication>[];
	medication_changes: FileRow<MedicationChange>[];
	visits: FileRow<Appointment>[];
	visit_items: FileRow<VisitItem>[];
	visit_concerns: FileRow<VisitConcern>[];
};

export type ProfileFileInfo = {
	name: string;
	doctors: number;
	visits: number;
	medications: number;
	concerns: number;
};

export type ProfileFileRead =
	| { ok: true; file: ProfileFile; info: ProfileFileInfo }
	| { ok: false; reason: 'bad' | 'newer' };

/** The same read, keeping the rows that pass and counting the rest. */
export type ProfileFileSkipped =
	| { ok: true; file: ProfileFile; info: ProfileFileInfo; skipped: number }
	| { ok: false; reason: 'bad' | 'newer' };

const stamp = (value: Date): string => value.toISOString();
const stampOrNull = (value: Date | null): string | null => (value ? stamp(value) : null);

/** Every row of the profile, with dates as ISO strings. */
export async function buildProfileFile(db: Db, profile: Profile): Promise<ProfileFile> {
	const id = profile.id;
	const [doctors, categories, concerns, concernDoctors, entries, medications, changes, visits, items, discussed] =
		await Promise.all([
			db.all(app.doctors.where({ profile_id: id })),
			db.all(app.concernCategories.where({ profile_id: id })),
			db.all(app.concerns.where({ profile_id: id })),
			db.all(app.concernDoctors.where({ profile_id: id })),
			db.all(app.concernEntries.where({ profile_id: id })),
			db.all(app.medications.where({ profile_id: id })),
			db.all(app.medicationChanges.where({ profile_id: id })),
			db.all(app.appointments.where({ profile_id: id })),
			db.all(app.visitItems.where({ profile_id: id })),
			db.all(app.visitConcerns.where({ profile_id: id }))
		]);

	return {
		format: PROFILE_FILE_FORMAT,
		version: PROFILE_FILE_VERSION,
		exported_at: new Date().toISOString(),
		app_version: APP_VERSION,
		profile: {
			name: profile.name,
			colour: profile.colour,
			is_self: profile.is_self
		},
		doctors: doctors.map(({ profile_id: _profile, ...row }) => ({
			...row,
			updated_at: stampOrNull(row.updated_at)
		})),
		concern_categories: categories.map(({ profile_id: _profile, ...row }) => row),
		concerns: concerns.map(({ profile_id: _profile, ...row }) => ({
			...row,
			started_on: stampOrNull(row.started_on)
		})),
		concern_doctors: concernDoctors.map(({ profile_id: _profile, ...row }) => row),
		concern_entries: entries.map(({ profile_id: _profile, ...row }) => ({
			...row,
			occurred_on: stamp(row.occurred_on),
			created_at: stampOrNull(row.created_at)
		})),
		medications: medications.map(({ profile_id: _profile, ...row }) => ({
			...row,
			start_date: stampOrNull(row.start_date),
			end_date: stampOrNull(row.end_date)
		})),
		medication_changes: changes.map(({ profile_id: _profile, ...row }) => ({
			...row,
			occurred_on: stamp(row.occurred_on),
			created_at: stampOrNull(row.created_at)
		})),
		visits: visits.map(({ profile_id: _profile, ...row }) => ({
			...row,
			starts_at: stamp(row.starts_at),
			follow_up_on: stampOrNull(row.follow_up_on)
		})),
		visit_items: items.map(({ profile_id: _profile, ...row }) => row),
		visit_concerns: discussed.map(({ profile_id: _profile, ...row }) => row)
	};
}

/** `medical-tracker-josh-2026-12-09.json`, from the profile name and today. */
export function profileFileName(name: string, date: Date): string {
	const slug =
		name
			.normalize('NFKD')
			.replace(/[\u0300-\u036f]/g, '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '') || 'profile';
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `medical-tracker-${slug}-${date.getFullYear()}-${month}-${day}.json`;
}

/** Hand a JSON file to the browser, so the phone or laptop saves it. */
export function downloadJson(value: unknown, fileName: string): void {
	const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = fileName;
	document.body.append(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Hand the file to the browser, so the phone or laptop saves it. */
export function downloadProfileFile(file: ProfileFile): void {
	downloadJson(file, profileFileName(file.profile.name, new Date()));
}

/** Files from 0.6.32 put tags on the concern row itself. */
const legacyTags = (row: object): string[] =>
	cleanTags((row as { tags?: string[] }).tags ?? []);

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const isFilled = (value: unknown): value is string =>
	typeof value === 'string' && value.trim().length > 0;

const isOptionalString = (value: unknown) =>
	value === null || value === undefined || typeof value === 'string';

const isOptionalInt = (value: unknown) =>
	value === null || value === undefined || (typeof value === 'number' && Number.isInteger(value));

const isDate = (value: unknown): value is string =>
	typeof value === 'string' && value.length > 0 && !Number.isNaN(new Date(value).getTime());

const isEnum = (values: readonly string[]) => (value: unknown) =>
	typeof value === 'string' && values.includes(value);

const isOptionalEnum = (values: readonly string[]) => (value: unknown) =>
	value === null || value === undefined || isEnum(values)(value);

const CHANGE_KINDS = ['started', 'stopped', 'dose_changed', 'refilled', 'discussed', 'side_effect'];
const MEDICATION_FORMS = ['tablet', 'capsule', 'liquid', 'inhaler', 'patch', 'injection', 'other'];
const MEDICATION_STATUSES = ['active', 'paused', 'stopped'];
const CONCERN_STATUSES = ['active', 'watching', 'resolved'];
const VISIT_KINDS = ['in_person', 'video', 'phone'];
const VISIT_STATUSES = ['upcoming', 'done', 'cancelled', 'no_show'];
const ITEM_KINDS = ['concern', 'medication'];

function hasFields(row: unknown, fields: Record<string, (value: unknown) => boolean>): boolean {
	if (!isObject(row)) return false;
	return Object.entries(fields).every(([key, check]) => check(row[key]));
}

const ROW_TABLES = [
	'doctors',
	'concern_categories',
	'concerns',
	'concern_doctors',
	'concern_entries',
	'medications',
	'medication_changes',
	'visits',
	'visit_items',
	'visit_concerns'
] as const;

type RowTable = (typeof ROW_TABLES)[number];
type Tables = Record<RowTable, Record<string, unknown>[]>;

const links = (ids: Set<string>) => (value: unknown) =>
	typeof value === 'string' && ids.has(value);
const optionalLink = (ids: Set<string>) => (value: unknown) =>
	value === null || value === undefined || (typeof value === 'string' && ids.has(value));

/** Parents before children, so a row is checked against the rows already kept. */
const TABLE_ORDER: RowTable[] = [
	'doctors',
	'concern_categories',
	'concerns',
	'medications',
	'visits',
	'concern_doctors',
	'concern_entries',
	'medication_changes',
	'visit_items',
	'visit_concerns'
];

function rowChecks(
	ids: Record<RowTable, Set<string>>
): Record<RowTable, (row: unknown) => boolean> {
	return {
		doctors: (row) =>
			hasFields(row, {
				name: isFilled,
				specialty: isOptionalString,
				organisation: isOptionalString,
				phone: isOptionalString,
				email: isOptionalString,
				address: isOptionalString,
				portal_url: isOptionalString,
				notes: isOptionalString,
				archived: (value) => typeof value === 'boolean'
			}),
		concern_categories: (row) =>
			hasFields(row, {
				name: isFilled,
				colour: isFilled,
				sort_order: (value) => typeof value === 'number' && Number.isInteger(value)
			}),
		concerns: (row) =>
			hasFields(row, {
				title: isFilled,
				category_id: links(ids.concern_categories),
				severity: (value) => typeof value === 'number' && Number.isInteger(value),
				status: isEnum(CONCERN_STATUSES),
				started_on: (value) => value === null || isDate(value),
				notes: isOptionalString,
				// 0.6.32 files carry tags here; the importer moves them to the newest entry.
				tags: (value) => value === undefined || (Array.isArray(value) && value.every(isFilled))
			}),
		concern_doctors: (row) =>
			hasFields(row, {
				concern_id: links(ids.concerns),
				doctor_id: links(ids.doctors)
			}),
		concern_entries: (row) =>
			hasFields(row, {
				concern_id: links(ids.concerns),
				occurred_on: isDate,
				no_date: (value) => typeof value === 'boolean',
				occurred_time: (value) =>
					value === undefined ||
					value === null ||
					(typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 1440),
				severity: (value) => typeof value === 'number' && Number.isInteger(value),
				note: isOptionalString,
				tags: (value) => value === undefined || (Array.isArray(value) && value.every(isFilled))
			}),
		medications: (row) =>
			hasFields(row, {
				name: isFilled,
				strength: isOptionalString,
				form: isEnum(MEDICATION_FORMS),
				dosage: isFilled,
				frequency: isFilled,
				start_date: (value) => value === null || isDate(value),
				end_date: (value) => value === null || isDate(value),
				prescriber_id: optionalLink(ids.doctors),
				pharmacy: isOptionalString,
				refills_left: isOptionalInt,
				status: isEnum(MEDICATION_STATUSES),
				stop_reason: isOptionalString
			}),
		medication_changes: (row) =>
			hasFields(row, {
				medication_id: links(ids.medications),
				appointment_id: optionalLink(ids.visits),
				kind: isEnum(CHANGE_KINDS),
				change_text: isOptionalString,
				note: isOptionalString,
				occurred_on: isDate,
				no_date: (value) => typeof value === 'boolean'
			}),
		visits: (row) =>
			hasFields(row, {
				doctor_id: links(ids.doctors),
				starts_at: isDate,
				duration_minutes: isOptionalInt,
				kind: isEnum(VISIT_KINDS),
				reason: isFilled,
				status: isEnum(VISIT_STATUSES),
				notes: isOptionalString,
				follow_up_on: (value) => value === null || isDate(value)
			}),
		visit_items: (row) =>
			hasFields(row, {
				appointment_id: links(ids.visits),
				kind: isEnum(ITEM_KINDS),
				concern_id: optionalLink(ids.concerns),
				medication_id: optionalLink(ids.medications)
			}),
		visit_concerns: (row) =>
			hasFields(row, {
				concern_id: links(ids.concerns),
				appointment_id: links(ids.visits)
			})
	};
}

/**
 * Every table must be a list of rows with their own ids. A row that fails its
 * own check, or that points at a row dropped here, is left out of the result.
 */
function filterTables(data: Record<string, unknown>): { tables: Tables; skipped: number } | null {
	const raw = {} as Tables;
	for (const table of ROW_TABLES) {
		const rows = data[table];
		if (!Array.isArray(rows)) return null;
		if (!rows.every((row) => isObject(row) && isFilled(row.id))) return null;
		const ids = new Set(rows.map((row) => row.id));
		if (ids.size !== rows.length) return null;
		raw[table] = rows as Record<string, unknown>[];
	}

	const ids = Object.fromEntries(ROW_TABLES.map((table) => [table, new Set<string>()])) as Record<
		RowTable,
		Set<string>
	>;
	const checks = rowChecks(ids);
	const tables = {} as Tables;
	let skipped = 0;
	for (const table of TABLE_ORDER) {
		const keep = raw[table].filter((row) => checks[table](row));
		skipped += raw[table].length - keep.length;
		tables[table] = keep;
		for (const row of keep) ids[table].add(row.id as string);
	}
	return { tables, skipped };
}

type ParsedProfile =
	| { ok: true; file: ProfileFile; info: ProfileFileInfo; skipped: number }
	| { ok: false; reason: 'bad' | 'newer' };

function parseProfileFile(raw: string, keepGoodRows: boolean): ParsedProfile {
	let data: unknown;
	try {
		data = JSON.parse(raw);
	} catch {
		return { ok: false, reason: 'bad' };
	}
	if (!isObject(data) || data.format !== PROFILE_FILE_FORMAT) return { ok: false, reason: 'bad' };
	if (typeof data.version !== 'number' || !Number.isInteger(data.version) || data.version < 1) {
		return { ok: false, reason: 'bad' };
	}
	if (data.version > PROFILE_FILE_VERSION) return { ok: false, reason: 'newer' };
	const profile = data.profile;
	if (!isObject(profile) || !isFilled(profile.name)) return { ok: false, reason: 'bad' };

	const filtered = filterTables(data);
	if (!filtered) return { ok: false, reason: 'bad' };
	if (!keepGoodRows && filtered.skipped > 0) return { ok: false, reason: 'bad' };

	const file = { ...data, profile, ...filtered.tables } as unknown as ProfileFile;
	return {
		ok: true,
		file,
		info: {
			name: profile.name.trim(),
			doctors: filtered.tables.doctors.length,
			visits: filtered.tables.visits.length,
			medications: filtered.tables.medications.length,
			concerns: filtered.tables.concerns.length
		},
		skipped: filtered.skipped
	};
}

/**
 * Check a whole file before any write, so a bad or newer file changes nothing.
 * The reference checks matter: one dangling doctor id would break a visit.
 */
export function readProfileFile(raw: string): ProfileFileRead {
	const result = parseProfileFile(raw, false);
	if (!result.ok) return result;
	return { ok: true, file: result.file, info: result.info };
}

/** The same check, but the rows that pass are kept and the rest are counted. */
export function readProfileFileWithSkips(raw: string): ProfileFileSkipped {
	return parseProfileFile(raw, true);
}


/**
 * A name that does not hide an existing profile. A second copy of the same
 * file lands as "… (imported 2)" and stays separate.
 */
export function importedName(name: string, taken: string[]): string {
	const used = new Set(taken.map((value) => value.trim().toLowerCase()));
	const base = name.trim() || 'Profile';
	if (!used.has(base.toLowerCase())) return base;
	let candidate = `${base} (imported)`;
	let count = 2;
	while (used.has(candidate.toLowerCase())) {
		candidate = `${base} (imported ${count})`;
		count += 1;
	}
	return candidate;
}

export function importedColour(colour: string): string {
	return /^#[0-9a-f]{6}$/i.test(colour) ? colour : PROFILE_COLOURS[0];
}

/**
 * Write the file as a new profile owned by this account. Every row takes the id
 * Jazz gives it, and the links are rebuilt from a map of old ids to new ones.
 */
export async function importProfileFile(
	db: Db,
	file: ProfileFile,
	input: { name: string; colour: string; accountId: string }
): Promise<Profile> {
	const profile = await createProfile(db, {
		name: input.name,
		colour: input.colour,
		isSelf: false,
		accountId: input.accountId
	});

	try {
		const doctors = new Map<string, string>();
		for (const row of file.doctors) {
			const write = db.insert(app.doctors, {
				profile_id: profile.id,
				name: row.name,
				specialty: row.specialty ?? null,
				organisation: row.organisation ?? null,
				phone: row.phone ?? null,
				email: row.email ?? null,
				address: row.address ?? null,
				portal_url: row.portal_url ?? null,
				notes: row.notes ?? null,
				archived: row.archived
			});
			doctors.set(row.id, write.value.id);
		}

		const categories = new Map<string, string>();
		for (const row of file.concern_categories) {
			const write = db.insert(app.concernCategories, {
				profile_id: profile.id,
				name: row.name,
				colour: row.colour,
				sort_order: row.sort_order
			});
			categories.set(row.id, write.value.id);
		}

		const concerns = new Map<string, string>();
		const legacyTagsByConcern = new Map<string, string[]>();
		for (const row of file.concerns) {
			const categoryId = categories.get(row.category_id);
			if (!categoryId) continue;
			const write = db.insert(app.concerns, {
				profile_id: profile.id,
				title: row.title,
				category_id: categoryId,
				severity: row.severity,
				status: row.status,
				started_on: row.started_on ? new Date(row.started_on) : null,
				notes: row.notes ?? null
			});
			concerns.set(row.id, write.value.id);
			// 0.6.32 kept tags on the concern. They belong to the newest entry now.
			const legacy = legacyTags(row);
			if (legacy.length > 0) legacyTagsByConcern.set(row.id, legacy);
		}

		for (const row of file.concern_doctors) {
			const concernId = concerns.get(row.concern_id);
			const doctorId = doctors.get(row.doctor_id);
			if (!concernId || !doctorId) continue;
			db.insert(app.concernDoctors, {
				profile_id: profile.id,
				concern_id: concernId,
				doctor_id: doctorId
			});
		}

		/** The newest entry of each concern, to take any concern-level tags. */
		const newest = new Map<string, { id: string; at: number; tags: string[] }>();
		for (const row of file.concern_entries) {
			const concernId = concerns.get(row.concern_id);
			if (!concernId) continue;
			const tags = cleanTags(row.tags ?? []);
			const write = db.insert(app.concernEntries, {
				profile_id: profile.id,
				concern_id: concernId,
				occurred_on: new Date(row.occurred_on),
				no_date: row.no_date,
				// Files from before 0.6.51 have no time; the row keeps the write time.
				occurred_time: typeof row.occurred_time === 'number' ? row.occurred_time : null,
				severity: row.severity,
				note: row.note ?? null,
				tags,
				...writtenAt(isDate(row.created_at) ? new Date(row.created_at) : new Date())
			});
			const at = new Date(row.occurred_on).getTime();
			const seen = newest.get(row.concern_id);
			if (!seen || at >= seen.at) newest.set(row.concern_id, { id: write.value.id, at, tags });
		}

		for (const [oldId, legacy] of legacyTagsByConcern) {
			const target = newest.get(oldId);
			if (!target) continue;
			db.update(app.concernEntries, target.id, { tags: cleanTags([...target.tags, ...legacy]) });
		}

		const medications = new Map<string, string>();
		for (const row of file.medications) {
			const prescriberId = row.prescriber_id ? doctors.get(row.prescriber_id) : null;
			const write = db.insert(app.medications, {
				profile_id: profile.id,
				name: row.name,
				strength: row.strength ?? null,
				form: row.form,
				dosage: row.dosage,
				frequency: row.frequency,
				start_date: row.start_date ? new Date(row.start_date) : null,
				end_date: row.end_date ? new Date(row.end_date) : null,
				prescriber_id: prescriberId ?? null,
				pharmacy: row.pharmacy ?? null,
				refills_left: row.refills_left ?? null,
				status: row.status,
				stop_reason: row.stop_reason ?? null
			});
			medications.set(row.id, write.value.id);
		}

		const visits = new Map<string, string>();
		for (const row of file.visits) {
			const doctorId = doctors.get(row.doctor_id);
			if (!doctorId) continue;
			const write = db.insert(app.appointments, {
				profile_id: profile.id,
				doctor_id: doctorId,
				starts_at: new Date(row.starts_at),
				duration_minutes: row.duration_minutes ?? null,
				kind: row.kind,
				reason: row.reason,
				status: row.status,
				notes: row.notes ?? null,
				follow_up_on: row.follow_up_on ? new Date(row.follow_up_on) : null
			});
			visits.set(row.id, write.value.id);
		}

		for (const row of file.visit_items) {
			const appointmentId = visits.get(row.appointment_id);
			const concernId = row.concern_id ? concerns.get(row.concern_id) : null;
			const medicationId = row.medication_id ? medications.get(row.medication_id) : null;
			if (!appointmentId) continue;
			if (row.kind === 'concern' && !concernId) continue;
			if (row.kind === 'medication' && !medicationId) continue;
			db.insert(app.visitItems, {
				profile_id: profile.id,
				appointment_id: appointmentId,
				kind: row.kind,
				concern_id: row.kind === 'concern' ? (concernId ?? null) : null,
				medication_id: row.kind === 'medication' ? (medicationId ?? null) : null
			});
		}

		for (const row of file.visit_concerns) {
			const concernId = concerns.get(row.concern_id);
			const appointmentId = visits.get(row.appointment_id);
			if (!concernId || !appointmentId) continue;
			db.insert(app.visitConcerns, {
				profile_id: profile.id,
				concern_id: concernId,
				appointment_id: appointmentId
			});
		}

		for (const row of file.medication_changes) {
			const medicationId = medications.get(row.medication_id);
			if (!medicationId) continue;
			const appointmentId = row.appointment_id ? visits.get(row.appointment_id) : null;
			db.insert(app.medicationChanges, {
				profile_id: profile.id,
				medication_id: medicationId,
				appointment_id: appointmentId ?? null,
				kind: row.kind,
				change_text: row.change_text ?? null,
				note: row.note ?? null,
				occurred_on: new Date(row.occurred_on),
				no_date: row.no_date,
				...writtenAt(isDate(row.created_at) ? new Date(row.created_at) : new Date())
			});
		}

		return profile;
	} catch (error) {
		// A half-written profile is worse than no import: take it back out.
		await deleteProfileRecords(db, profile.id).catch(() => undefined);
		throw error;
	}
}
