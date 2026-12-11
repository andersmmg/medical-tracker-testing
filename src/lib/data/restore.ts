import type { Db } from 'jazz-tools';
import {
	app,
	type Appointment,
	type Concern,
	type ConcernCategory,
	type ConcernEntry,
	type Doctor,
	type Medication,
	type MedicationChange,
	type Pharmacy,
	type VisitItem
} from '$lib/jazz.generated.ts';

/**
 * Wait for the server to take a restore. A timeout is a pass: offline, the
 * write stays queued and the row is already back on this device.
 */
export async function settle(
	write: { wait(options: { tier: 'global'; timeoutMs: number }): Promise<unknown> }
): Promise<void> {
	try {
		await write.wait({ tier: 'global', timeoutMs: 4000 });
	} catch (error) {
		if ((error as { code?: string }).code !== 'timeout') throw error;
	}
}

/** Put a deleted row back with the id it had, so every link still points at it. */
export async function restoreDoctor(db: Db, row: Doctor): Promise<void> {
	const { id, ...data } = row;
	await settle(db.restore(app.doctors, id, data));
}

export async function restorePharmacy(db: Db, row: Pharmacy): Promise<void> {
	const { id, ...data } = row;
	await settle(db.restore(app.pharmacies, id, data));
}

export async function restoreMedication(db: Db, row: Medication): Promise<void> {
	const { id, ...data } = row;
	await settle(db.restore(app.medications, id, data));
}

export async function restoreMedicationChange(db: Db, row: MedicationChange): Promise<void> {
	const { id, ...data } = row;
	await settle(db.restore(app.medicationChanges, id, data));
}

export async function restoreConcern(db: Db, row: Concern): Promise<void> {
	const { id, ...data } = row;
	await settle(db.restore(app.concerns, id, data));
}

export async function restoreConcernEntry(db: Db, row: ConcernEntry): Promise<void> {
	const { id, ...data } = row;
	await settle(db.restore(app.concernEntries, id, data));
}

export async function restoreCategory(db: Db, row: ConcernCategory): Promise<void> {
	const { id, ...data } = row;
	await settle(db.restore(app.concernCategories, id, data));
}

export async function restoreAppointment(db: Db, row: Appointment): Promise<void> {
	const { id, ...data } = row;
	await settle(db.restore(app.appointments, id, data));
}

export async function restoreVisitItem(db: Db, row: VisitItem): Promise<void> {
	const { id, ...data } = row;
	await settle(db.restore(app.visitItems, id, data));
}
