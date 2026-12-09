import type { Db } from 'jazz-tools';
import { app, type VisitConcern, type VisitItem } from '$lib/jazz.generated.ts';

export type VisitItemKind = VisitItem['kind'];

type ItemInput = {
	appointment_id: string;
	kind: VisitItemKind;
	concern_id?: string;
	medication_id?: string;
};

/** One row per item, so two people adding at the same time keep both. */
export function addVisitItem(db: Db, profileId: string, input: ItemInput): VisitItem {
	const write = db.insert(app.visitItems, {
		profile_id: profileId,
		appointment_id: input.appointment_id,
		kind: input.kind,
		concern_id: input.concern_id ?? null,
		medication_id: input.medication_id ?? null
	});
	return write.value;
}

export function removeVisitItem(db: Db, id: string) {
	db.delete(app.visitItems, id);
}

export function addVisitConcern(
	db: Db,
	profileId: string,
	concernId: string,
	appointmentId: string
): VisitConcern {
	const write = db.insert(app.visitConcerns, {
		profile_id: profileId,
		concern_id: concernId,
		appointment_id: appointmentId
	});
	return write.value;
}

export function removeVisitConcern(db: Db, id: string) {
	db.delete(app.visitConcerns, id);
}
