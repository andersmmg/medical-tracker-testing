import type { Db } from 'jazz-tools';
import type {
	Medication,
	MedicationChange,
	MedicationChangeKind,
	MedicationForm as MedicationFormKind,
	MedicationStatus
} from '$lib/jazz.generated.ts';
import { app } from '$lib/jazz.generated.ts';
import { writtenAt } from '$lib/history.ts';

export type MedicationFields = {
	name: string;
	strength: string;
	form: MedicationFormKind;
	dosage: string;
	frequency: string;
	start_date: Date | null;
	end_date: Date | null;
	prescriber_id: string;
	/** Old free text, kept until a pharmacy is picked. */
	pharmacy: string;
	pharmacy_id: string;
	refills_left: number | null;
	status: MedicationStatus;
	look_shape: string;
	look_color: string;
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
		pharmacy_id: clean(fields.pharmacy_id),
		refills_left: fields.refills_left,
		status: fields.status,
		look_shape: clean(fields.look_shape),
		look_color: clean(fields.look_color)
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
		pharmacy_id: clean(fields.pharmacy_id),
		refills_left: fields.refills_left,
		status: fields.status,
		look_shape: clean(fields.look_shape),
		look_color: clean(fields.look_color)
	});
}

/** The row keeps no reason of its own: the Stopped change holds the note. */
export function stopMedication(db: Db, id: string) {
	db.update(app.medications, id, { status: 'stopped', stop_reason: null });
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
	/** The dose a "new dose" change writes to the medication. */
	new_dosage: string;
	new_frequency: string;
	note: string;
	occurred_on: Date | null;
};

/**
 * The medication follows its newest change: a refill takes one away, a new dose
 * replaces the old one, and a stop uses the same state as the Stop action.
 * A deleted change leaves the medication as it is, because the columns hold
 * the current state and the old values are not stored.
 */
function applyChange(db: Db, med: Medication, fields: ChangeFields) {
	if (fields.kind === 'refilled') {
		if (med.refills_left === null) return;
		db.update(app.medications, med.id, { refills_left: Math.max(0, med.refills_left - 1) });
		return;
	}
	if (fields.kind === 'dose_changed') {
		const dosage = fields.new_dosage.trim();
		const frequency = fields.new_frequency.trim();
		if (!dosage && !frequency) return;
		db.update(app.medications, med.id, {
			dosage: dosage || med.dosage,
			frequency: frequency || med.frequency
		});
		return;
	}
	if (fields.kind === 'stopped') {
		stopMedication(db, med.id);
		return;
	}
	if (fields.kind === 'started') {
		if (med.status === 'active' && med.start_date) return;
		db.update(app.medications, med.id, {
			status: 'active',
			start_date: med.start_date ?? fields.occurred_on ?? new Date()
		});
	}
}

/**
 * Stop a medication and write the Stopped change in one go, so the note lands
 * in the history and the status moves with it. An empty note is still a change.
 */
export function stopMedicationWithNote(
	db: Db,
	profileId: string,
	med: Medication,
	note: string
): MedicationChange {
	return addMedicationChange(
		db,
		profileId,
		{
			medication_id: med.id,
			appointment_id: '',
			kind: 'stopped',
			change_text: '',
			new_dosage: '',
			new_frequency: '',
			note,
			occurred_on: new Date()
		},
		med
	);
}

/** One appended row. Changes are never edited in place. */
export function addMedicationChange(
	db: Db,
	profileId: string,
	fields: ChangeFields,
	med: Medication | null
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
		no_date: !fields.occurred_on,
		...writtenAt()
	});
	if (med) applyChange(db, med, fields);
	return write.value;
}
