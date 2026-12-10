import type { Db } from 'jazz-tools';
import type {
	Medication,
	MedicationChange,
	MedicationChangeKind,
	MedicationForm as MedicationFormKind,
	MedicationStatus
} from '$lib/jazz.generated.ts';
import { app } from '$lib/jazz.generated.ts';

export type MedicationFields = {
	name: string;
	strength: string;
	form: MedicationFormKind;
	dosage: string;
	frequency: string;
	start_date: Date | null;
	end_date: Date | null;
	prescriber_id: string;
	pharmacy: string;
	refills_left: number | null;
	status: MedicationStatus;
	stop_reason: string;
};

function clean(value: string): string | null {
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : null;
}

/** A local write: it shows at once and syncs in the background, even offline. */
export function createMedication(db: Db, profileId: string, fields: MedicationFields): Medication {
	const write = db.insert(app.medications, {
		profile_id: profileId,
		name: fields.name.trim(),
		strength: clean(fields.strength),
		form: fields.form,
		dosage: fields.dosage.trim(),
		frequency: fields.frequency.trim(),
		start_date: fields.start_date,
		end_date: fields.end_date,
		prescriber_id: clean(fields.prescriber_id),
		pharmacy: clean(fields.pharmacy),
		refills_left: fields.refills_left,
		status: fields.status,
		stop_reason: clean(fields.stop_reason)
	});
	return write.value;
}

export function updateMedication(db: Db, id: string, fields: MedicationFields) {
	db.update(app.medications, id, {
		name: fields.name.trim(),
		strength: clean(fields.strength),
		form: fields.form,
		dosage: fields.dosage.trim(),
		frequency: fields.frequency.trim(),
		start_date: fields.start_date,
		end_date: fields.end_date,
		prescriber_id: clean(fields.prescriber_id),
		pharmacy: clean(fields.pharmacy),
		refills_left: fields.refills_left,
		status: fields.status,
		stop_reason: clean(fields.stop_reason)
	});
}

export function stopMedication(db: Db, id: string, reason: string) {
	db.update(app.medications, id, { status: 'stopped', stop_reason: clean(reason) });
}

export function deleteMedication(db: Db, id: string) {
	db.delete(app.medications, id);
}

export function deleteMedicationChange(db: Db, id: string) {
	db.delete(app.medicationChanges, id);
}

export type ChangeFields = {
	medication_id: string;
	appointment_id: string;
	kind: MedicationChangeKind;
	change_text: string;
	note: string;
	occurred_on: Date | null;
};

/** One appended row. Changes are never edited in place. */
export function addMedicationChange(
	db: Db,
	profileId: string,
	fields: ChangeFields
): MedicationChange {
	const write = db.insert(app.medicationChanges, {
		profile_id: profileId,
		medication_id: fields.medication_id,
		appointment_id: clean(fields.appointment_id),
		kind: fields.kind,
		change_text: clean(fields.change_text),
		note: clean(fields.note),
		// The column is required, so a cleared date keeps the write time and is marked.
		occurred_on: fields.occurred_on ?? new Date(),
		no_date: !fields.occurred_on
	});
	return write.value;
}
