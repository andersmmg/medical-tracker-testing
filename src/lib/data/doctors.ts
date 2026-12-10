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
		name: fields.name.trim(),
		specialty: clean(fields.specialty),
		organisation: clean(fields.organisation),
		phone: clean(fields.phone),
		email: clean(fields.email),
		address: clean(fields.address),
		portal_url: clean(fields.portal_url),
		notes: clean(fields.notes),
		archived: false
	});
	return write.value;
}

export function updateDoctor(db: Db, id: string, fields: DoctorFields) {
	db.update(app.doctors, id, {
		name: fields.name.trim(),
		specialty: clean(fields.specialty),
		organisation: clean(fields.organisation),
		phone: clean(fields.phone),
		email: clean(fields.email),
		address: clean(fields.address),
		portal_url: clean(fields.portal_url),
		notes: clean(fields.notes)
	});
}

export function setDoctorArchived(db: Db, id: string, archived: boolean) {
	db.update(app.doctors, id, { archived });
}

export function deleteDoctor(db: Db, id: string) {
	db.delete(app.doctors, id);
}
