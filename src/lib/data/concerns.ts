import type { Db } from 'jazz-tools';
import type {
	Concern,
	ConcernDoctor,
	ConcernEntry,
	ConcernStatus
} from '$lib/jazz.generated.ts';
import { app } from '$lib/jazz.generated.ts';
import { DEFAULT_CATEGORIES } from '$lib/concerns.ts';
import { writtenAt } from '$lib/history.ts';
import { cleanTags } from '$lib/tags.ts';

function clean(value: string): string | null {
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : null;
}

export type ConcernFields = {
	title: string;
	category_id: string;
	severity: number;
	status: ConcernStatus;
	started_on: Date | null;
	notes: string;
};

export function createConcern(db: Db, profileId: string, fields: ConcernFields): Concern {
	const write = db.insert(app.concerns, {
		profile_id: profileId,
		title: fields.title.trim(),
		category_id: fields.category_id,
		severity: fields.severity,
		status: fields.status,
		started_on: fields.started_on,
		notes: clean(fields.notes)
	});
	const concern = write.value;
	// A new concern opens with one entry from the form: today, the severity
	// the user picked. The list then shows that entry as the current severity.
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	db.insert(app.concernEntries, {
		profile_id: profileId,
		concern_id: concern.id,
		occurred_on: today,
		no_date: false,
		severity: fields.severity,
		...writtenAt()
	});
	return concern;
}

export function updateConcern(db: Db, id: string, fields: ConcernFields) {
	db.update(app.concerns, id, {
		title: fields.title.trim(),
		category_id: fields.category_id,
		severity: fields.severity,
		status: fields.status,
		started_on: fields.started_on,
		notes: clean(fields.notes)
	});
}

export function setConcernStatus(db: Db, id: string, status: ConcernStatus) {
	db.update(app.concerns, id, { status });
}

export function deleteConcern(db: Db, id: string) {
	db.delete(app.concerns, id);
}

export function deleteConcernEntry(db: Db, id: string) {
	db.delete(app.concernEntries, id);
}

export type EntryFields = {
	concern_id: string;
	occurred_on: Date | null;
	/** Minutes after local midnight, or null for none. */
	occurred_time: number | null;
	severity: number;
	note: string;
	tags: string[];
};

/** One appended row in the story. Never edited, never deleted. */
export function addConcernEntry(db: Db, profileId: string, fields: EntryFields): ConcernEntry {
	const write = db.insert(app.concernEntries, {
		profile_id: profileId,
		concern_id: fields.concern_id,
		// The column is required, so a cleared date keeps the write time and is marked.
		occurred_on: fields.occurred_on ?? new Date(),
		no_date: !fields.occurred_on,
		occurred_time: fields.occurred_time ?? null,
		severity: fields.severity,
		note: clean(fields.note),
		tags: cleanTags(fields.tags),
		...writtenAt()
	});
	return write.value;
}

export function createCategory(
	db: Db,
	profileId: string,
	fields: { name: string; colour: string; sort_order: number }
) {
	db.insert(app.concernCategories, {
		profile_id: profileId,
		name: fields.name.trim(),
		colour: fields.colour,
		sort_order: fields.sort_order
	});
}

export function updateCategory(
	db: Db,
	id: string,
	fields: { name: string; colour: string }
) {
	db.update(app.concernCategories, id, {
		name: fields.name.trim(),
		colour: fields.colour
	});
}

export function moveCategory(db: Db, id: string, sortOrder: number) {
	db.update(app.concernCategories, id, { sort_order: sortOrder });
}

export function deleteCategory(db: Db, id: string) {
	db.delete(app.concernCategories, id);
}

/**
 * Replace the doctor tags of a concern with the given list. Rows are small and
 * few, so add the new ones and remove the old ones.
 */
export function setConcernDoctors(
	db: Db,
	profileId: string,
	concernId: string,
	doctorIds: string[],
	current: Pick<ConcernDoctor, 'id' | 'doctor_id'>[]
) {
	const wanted = new Set(doctorIds);
	for (const tag of current) {
		if (!wanted.has(tag.doctor_id)) db.delete(app.concernDoctors, tag.id);
	}
	const have = new Set(current.map((tag) => tag.doctor_id));
	for (const doctorId of wanted) {
		if (have.has(doctorId)) continue;
		db.insert(app.concernDoctors, {
			profile_id: profileId,
			concern_id: concernId,
			doctor_id: doctorId
		});
	}
}

/**
 * Give a profile its starting categories, once. Called after the category
 * query for the profile has loaded and came back empty.
 */
const seededProfiles = new Set<string>();

export function ensureDefaultCategories(db: Db, profileId: string) {
	if (seededProfiles.has(profileId)) return;
	seededProfiles.add(profileId);
	DEFAULT_CATEGORIES.forEach((category, index) => {
		createCategory(db, profileId, {
			name: category.name,
			colour: category.colour,
			sort_order: index
		});
	});
}
