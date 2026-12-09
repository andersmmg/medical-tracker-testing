import type { Db } from 'jazz-tools';
import type { Appointment, AppointmentStatus } from '$lib/jazz.generated.ts';
import { app } from '$lib/jazz.generated.ts';

export type AppointmentFields = {
	doctor_id: string;
	starts_at: Date;
	duration_minutes: number | null;
	kind: Appointment['kind'];
	reason: string;
	status: AppointmentStatus;
	notes: string;
	follow_up_on: Date | null;
};

function clean(value: string): string | null {
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : null;
}

/** A local write: it shows at once and syncs in the background, even offline. */
export function createAppointment(
	db: Db,
	profileId: string,
	fields: AppointmentFields
): Appointment {
	const write = db.insert(app.appointments, {
		profile_id: profileId,
		doctor_id: fields.doctor_id,
		starts_at: fields.starts_at,
		duration_minutes: fields.duration_minutes,
		kind: fields.kind,
		reason: fields.reason.trim(),
		status: fields.status,
		notes: clean(fields.notes),
		follow_up_on: fields.follow_up_on
	});
	return write.value;
}

export function updateAppointment(db: Db, id: string, fields: AppointmentFields) {
	db.update(app.appointments, id, {
		doctor_id: fields.doctor_id,
		starts_at: fields.starts_at,
		duration_minutes: fields.duration_minutes,
		kind: fields.kind,
		reason: fields.reason.trim(),
		status: fields.status,
		notes: clean(fields.notes),
		follow_up_on: fields.follow_up_on
	});
}

export function setAppointmentStatus(db: Db, id: string, status: AppointmentStatus) {
	db.update(app.appointments, id, { status });
}

export function deleteAppointment(db: Db, id: string) {
	db.delete(app.appointments, id);
}
