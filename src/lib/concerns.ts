import type { Concern, ConcernEntry, ConcernStatus } from '$lib/jazz.generated.ts';
import { daysFromToday } from '$lib/dates.ts';

export const CONCERN_STATUS_LABELS: Record<ConcernStatus, string> = {
	active: 'Active',
	watching: 'Watching',
	resolved: 'Resolved'
};

export const CONCERN_STATUSES = [
	{ value: 'active', label: CONCERN_STATUS_LABELS.active },
	{ value: 'watching', label: CONCERN_STATUS_LABELS.watching },
	{ value: 'resolved', label: CONCERN_STATUS_LABELS.resolved }
] as const;

/** Five steps. Only 1, 3 and 5 carry a word; 2 and 4 are just numbers. */
export const SEVERITY_STEPS = [
	{ value: 1, word: 'Mild' },
	{ value: 2, word: '' },
	{ value: 3, word: 'Moderate' },
	{ value: 4, word: '' },
	{ value: 5, word: 'Severe' }
] as const;

export function severityWord(severity: number): string {
	return SEVERITY_STEPS.find((step) => step.value === severity)?.word ?? '';
}

export function clampSeverity(value: number): number {
	return Math.min(5, Math.max(1, Math.round(value)));
}

/** Colours for the seeded list, and for new categories. */
export const CONCERN_COLOURS = [
	'#2f7d75',
	'#4a6fa5',
	'#a2674c',
	'#7a6a9c',
	'#8a7a2f',
	'#5c7a52',
	'#a2506a',
	'#6b7271'
] as const;

/** The list each profile starts with. Names are plain and short. */
export const DEFAULT_CATEGORIES = [
	{ name: 'Pain', colour: '#a2674c' },
	{ name: 'Sleep', colour: '#4a6fa5' },
	{ name: 'Mood', colour: '#7a6a9c' },
	{ name: 'Stomach', colour: '#8a7a2f' },
	{ name: 'Skin', colour: '#a2506a' },
	{ name: 'Other', colour: '#6b7271' }
] as const;

/** The newest entry, or null when the story is empty. An entry without a date counts as newest. */
export function latestEntry<T extends Pick<ConcernEntry, 'occurred_on' | 'severity'>>(
	entries: T[]
): T | null {
	let latest: T | null = null;
	for (const entry of entries) {
		if (!latest || entry.occurred_on.getTime() > latest.occurred_on.getTime()) latest = entry;
	}
	return latest;
}

/** The date to show for an entry, or null when the owner left it empty. */
export function entryDate(
	entry: Pick<ConcernEntry, 'occurred_on' | 'no_date'>
): Date | null {
	return entry.no_date ? null : entry.occurred_on;
}

/** The severity to show now: the newest entry, else the value saved on the concern. */
export function currentSeverity(
	concern: Pick<Concern, 'severity'>,
	entries: Pick<ConcernEntry, 'occurred_on' | 'severity'>[]
): number {
	return latestEntry(entries)?.severity ?? concern.severity;
}

/** When the concern last moved, for the list order and the "days since" text. */
export function lastActivity(
	concern: Pick<Concern, 'started_on'>,
	entries: Pick<ConcernEntry, 'occurred_on'>[]
): Date | null {
	const latest = latestEntry(
		entries as Pick<ConcernEntry, 'occurred_on' | 'severity' | 'no_date'>[]
	);
	return (latest && entryDate(latest)) ?? concern.started_on ?? null;
}

/** Days since the newest entry, or a plain mark when that entry has no date. */
export function lastEntryText(
	entries: Pick<ConcernEntry, 'occurred_on' | 'severity' | 'no_date'>[]
): string {
	const latest = latestEntry(entries);
	if (!latest) return 'No entries yet';
	const day = entryDate(latest);
	if (!day) return 'Entry added';
	const days = -daysFromToday(day);
	if (days <= 0) return 'Entry today';
	if (days === 1) return '1 day since the last entry';
	return `${days} days since the last entry`;
}

export function isOpen(concern: Pick<Concern, 'status'>): boolean {
	return concern.status === 'active' || concern.status === 'watching';
}
