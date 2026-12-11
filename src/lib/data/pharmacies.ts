import type { Db } from 'jazz-tools';
import { app, type Medication, type Pharmacy } from '$lib/jazz.generated.ts';

export type PharmacyFields = {
	name: string;
	phone: string;
	address: string;
	notes: string;
};

function clean(value: string): string | null {
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : null;
}

function details(fields: PharmacyFields) {
	return {
		name: fields.name.trim(),
		phone: clean(fields.phone),
		address: clean(fields.address),
		notes: clean(fields.notes)
	};
}

export function pharmacyDetails(row: Pharmacy): PharmacyFields {
	return {
		name: row.name,
		phone: row.phone ?? '',
		address: row.address ?? '',
		notes: row.notes ?? ''
	};
}

export function createPharmacy(db: Db, profileId: string, fields: PharmacyFields): Pharmacy {
	const write = db.insert(app.pharmacies, {
		profile_id: profileId,
		...details(fields)
	});
	return write.value;
}

export function updatePharmacy(db: Db, id: string, fields: PharmacyFields) {
	db.update(app.pharmacies, id, details(fields));
}

export function deletePharmacy(db: Db, row: Pharmacy) {
	db.delete(app.pharmacies, row.id);
}

/** True while a medication still points at this pharmacy. */
export function pharmacyInUse(medications: Medication[], id: string): boolean {
	return medications.some((med) => med.pharmacy_id === id);
}
