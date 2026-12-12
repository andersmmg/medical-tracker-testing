import type { Db } from 'jazz-tools';
import { app, type Doctor } from '$lib/jazz.generated.ts';

export type DoctorFields = {
	name: string;
	specialty: string;
	organisation: string;
	phone: string;
	email: string;
	address: string;
	portal_url: string;
	notes: string;
};

function clean(value: string): string | null {
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : null;
}

/** The detail columns shared by create, edit and copy. */
function details(fields: DoctorFields) {
	return {
		name: fields.name.trim(),
		specialty: clean(fields.specialty),
		organisation: clean(fields.organisation),
		phone: clean(fields.phone),
		email: clean(fields.email),
		address: clean(fields.address),
		portal_url: clean(fields.portal_url),
		notes: clean(fields.notes)
	};
}

export function doctorDetails(row: Doctor): DoctorFields {
	return {
		name: row.name,
		specialty: row.specialty ?? '',
		organisation: row.organisation ?? '',
		phone: row.phone ?? '',
		email: row.email ?? '',
		address: row.address ?? '',
		portal_url: row.portal_url ?? '',
		notes: row.notes ?? ''
	};
}

const DETAIL_KEYS = [
	'name',
	'specialty',
	'organisation',
	'phone',
	'email',
	'address',
	'portal_url',
	'notes'
] as const;

export function sameDetails(a: Doctor, b: Doctor): boolean {
	const left = doctorDetails(a);
	const right = doctorDetails(b);
	return DETAIL_KEYS.every((key) => left[key] === right[key]);
}

function newLinkId(): string {
	return crypto.randomUUID();
}

/** Prefix a bare domain so the portal link opens. */
export function normaliseUrl(value: string): string | null {
	const trimmed = value.trim();
	if (!trimmed) return null;
	return /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function createDoctor(db: Db, profileId: string, fields: DoctorFields): Doctor {
	// A local write: it shows at once and syncs in the background, even offline.
	const write = db.insert(app.doctors, {
		profile_id: profileId,
		...details(fields),
		updated_at: new Date(),
		archived: false
	});
	return write.value;
}

/** The profiles the signed-in account can write: owner and editor rows, plus its own. */
export async function writableProfileIds(db: Db, accountId: string): Promise<Set<string>> {
	const ids = new Set<string>();
	const members = await db.all(app.profileMembers.where({ member_account_id: accountId }));
	for (const member of members) {
		if (member.role === 'owner' || member.role === 'editor') ids.add(member.profile_id);
	}
	const owned = await db.all(app.profiles.where({ owner_account_id: accountId }));
	for (const profile of owned) ids.add(profile.id);
	return ids;
}

/** Every copy of a link in the profiles given, archived copies included. */
export async function doctorCopies(
	db: Db,
	linkId: string,
	profileIds: Iterable<string>
): Promise<Doctor[]> {
	if (!linkId) return [];
	const lists = await Promise.all(
		[...profileIds].map((profileId) => db.all(app.doctors.where({ profile_id: profileId })))
	);
	return lists.flat().filter((row) => row.link_id === linkId);
}

/**
 * Writes these details to this copy and to every copy of its link in a profile
 * the person can write. Each copy carries its own update time, so a later write
 * wins when two people edit at once.
 */
export async function updateDoctor(
	db: Db,
	row: Doctor,
	fields: DoctorFields,
	writable: Iterable<string>
): Promise<void> {
	const values = { ...details(fields), updated_at: new Date() };
	db.update(app.doctors, row.id, values);
	if (!row.link_id) return;
	for (const copy of await doctorCopies(db, row.link_id, writable)) {
		if (copy.id !== row.id) db.update(app.doctors, copy.id, values);
	}
}

/** Milliseconds of a copy's last detail write. Copies from older versions have none. */
function writtenAt(row: Doctor): number {
	return row.updated_at?.getTime() ?? 0;
}

/**
 * Copies of one link drift apart when each sits in a profile only its own
 * account can write. Read every copy in a readable profile, then put the newest
 * details into the copies this account can write, so the other account sees
 * them the next time it opens the link.
 */
export async function reconcileDoctors(
	db: Db,
	readable: Iterable<string>,
	writable: Iterable<string>
): Promise<void> {
	const readableIds = [...new Set(readable)];
	if (readableIds.length === 0) return;
	const canWrite = new Set(writable);
	const lists = await Promise.all(
		readableIds.map((profileId) => db.all(app.doctors.where({ profile_id: profileId })))
	);
	const byLink = new Map<string, Doctor[]>();
	for (const row of lists.flat()) {
		if (!row.link_id) continue;
		const group = byLink.get(row.link_id);
		if (group) group.push(row);
		else byLink.set(row.link_id, [row]);
	}
	for (const group of byLink.values()) {
		if (group.length < 2) continue;
		const newest = group.reduce((a, b) => (writtenAt(b) > writtenAt(a) ? b : a));
		if (!newest.updated_at) continue;
		const values = { ...doctorDetails(newest), updated_at: newest.updated_at };
		for (const copy of group) {
			if (copy.id === newest.id || !canWrite.has(copy.profile_id)) continue;
			if (writtenAt(copy) >= writtenAt(newest) || sameDetails(copy, newest)) continue;
			db.update(app.doctors, copy.id, values);
		}
	}
}

/** Reconcile every link against the profiles this account can read and write. */
export async function syncDoctors(
	db: Db,
	accountId: string,
	profileIds: Iterable<string>
): Promise<void> {
	await reconcileDoctors(db, profileIds, await writableProfileIds(db, accountId));
}

/** A new copy in another profile, unarchived, with the same details and link. */
export function shareDoctor(db: Db, source: Doctor, profileId: string): Doctor {
	let linkId = source.link_id;
	const stamp = source.updated_at ?? new Date();
	if (!linkId) {
		linkId = newLinkId();
		db.update(app.doctors, source.id, { link_id: linkId, updated_at: stamp });
	}
	const write = db.insert(app.doctors, {
		profile_id: profileId,
		...doctorDetails(source),
		link_id: linkId,
		updated_at: stamp,
		archived: false
	});
	return write.value;
}

/**
 * Ties two rows with one link id. When their details differ, the row being
 * viewed wins and its details go to the other row.
 */
export function linkDoctors(db: Db, source: Doctor, target: Doctor): string {
	const linkId = source.link_id ?? target.link_id ?? newLinkId();
	if (source.link_id !== linkId) db.update(app.doctors, source.id, { link_id: linkId });
	if (target.link_id !== linkId) db.update(app.doctors, target.id, { link_id: linkId });
	if (!sameDetails(source, target)) {
		db.update(app.doctors, target.id, { ...doctorDetails(source), updated_at: new Date() });
	}
	return linkId;
}

export function setDoctorArchived(db: Db, id: string, archived: boolean) {
	db.update(app.doctors, id, { archived });
}

export function deleteDoctor(db: Db, row: Doctor) {
	if (row.link_id) throw new Error('A shared doctor cannot be deleted');
	db.delete(app.doctors, row.id);
}
