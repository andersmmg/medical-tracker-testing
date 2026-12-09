import type { Medication, MedicationChangeKind, MedicationForm } from '$lib/jazz.generated.ts';
import { daysFromToday } from '$lib/dates.ts';
import { strings } from '$lib/strings.ts';

export const MED_FORM_LABELS: Record<MedicationForm, string> = {
	tablet: strings.medications.formTablet,
	capsule: strings.medications.formCapsule,
	liquid: strings.medications.formLiquid,
	inhaler: strings.medications.formInhaler,
	patch: strings.medications.formPatch,
	injection: strings.medications.formInjection,
	other: strings.medications.formOther
};

export const MED_STATUS_LABELS = {
	active: strings.medications.statusActive,
	paused: strings.medications.statusPaused,
	stopped: strings.medications.statusStopped
} as const;

export const MED_STATUSES = [
	{ value: 'active', label: MED_STATUS_LABELS.active },
	{ value: 'paused', label: MED_STATUS_LABELS.paused },
	{ value: 'stopped', label: MED_STATUS_LABELS.stopped }
] as const;

export const MED_FORMS = [
	{ value: 'tablet', label: MED_FORM_LABELS.tablet },
	{ value: 'capsule', label: MED_FORM_LABELS.capsule },
	{ value: 'liquid', label: MED_FORM_LABELS.liquid },
	{ value: 'inhaler', label: MED_FORM_LABELS.inhaler },
	{ value: 'patch', label: MED_FORM_LABELS.patch },
	{ value: 'injection', label: MED_FORM_LABELS.injection },
	{ value: 'other', label: MED_FORM_LABELS.other }
] as const;

export const CHANGE_KIND_LABELS: Record<MedicationChangeKind, string> = {
	started: strings.medications.changeStarted,
	stopped: strings.medications.changeStopped,
	dose_changed: strings.medications.changeDoseChanged,
	refilled: strings.medications.changeRefilled,
	discussed: strings.medications.changeDiscussed,
	side_effect: strings.medications.changeSideEffect
};

export const CHANGE_KINDS = [
	{ value: 'started', label: CHANGE_KIND_LABELS.started },
	{ value: 'stopped', label: CHANGE_KIND_LABELS.stopped },
	{ value: 'dose_changed', label: CHANGE_KIND_LABELS.dose_changed },
	{ value: 'refilled', label: CHANGE_KIND_LABELS.refilled },
	{ value: 'discussed', label: CHANGE_KIND_LABELS.discussed },
	{ value: 'side_effect', label: CHANGE_KIND_LABELS.side_effect }
] as const;

export type MedicationView = 'active' | 'paused' | 'stopped' | 'ended';

/**
 * The status shown to people. A past end date ends the medicine without any
 * edit, and it stays in the data. It is listed with the stopped medicines.
 */
export function viewStatus(med: Pick<Medication, 'status' | 'end_date'>): MedicationView {
	if (med.status === 'stopped') return 'stopped';
	if (med.end_date && daysFromToday(med.end_date) < 0) return 'ended';
	return med.status;
}

export function viewLabel(status: MedicationView): string {
	if (status === 'ended') return strings.medications.statusEnded;
	return MED_STATUS_LABELS[status];
}

/** Active and paused medicines stay at the top. Stopped and ended ones are archived below. */
export function isCurrent(med: Pick<Medication, 'status' | 'end_date'>): boolean {
	const view = viewStatus(med);
	return view === 'active' || view === 'paused';
}
