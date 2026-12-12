import type { Concern, ConcernEntry, ConcernStatus } from '$lib/jazz.generated.ts';
import { daysFromToday, formatDate, minutesOf } from '$lib/dates.ts';
import { strings } from '$lib/strings.ts';

export const CONCERN_STATUS_LABELS: Record<ConcernStatus, string> = {
	active: strings.concerns.statusActive,
	watching: strings.concerns.statusWatching,
	resolved: strings.concerns.statusResolved
};

export const CONCERN_STATUSES = [
	{ value: 'active', label: CONCERN_STATUS_LABELS.active },
	{ value: 'watching', label: CONCERN_STATUS_LABELS.watching },
	{ value: 'resolved', label: CONCERN_STATUS_LABELS.resolved }
] as const;

/** Five steps, from the lightest to the heaviest. Each one carries its word. */
export const SEVERITY_STEPS = [
	{ value: 1, word: strings.concerns.severityMinimal },
	{ value: 2, word: strings.concerns.severityMild },
	{ value: 3, word: strings.concerns.severityModerate },
	{ value: 4, word: strings.concerns.severityIntense },
	{ value: 5, word: strings.concerns.severitySevere }
] as const;

export function severityWord(severity: number): string {
	return SEVERITY_STEPS.find((step) => step.value === severity)?.word ?? '';
}

/** The number and its word, as a list row shows it. */
export function severityText(severity: number): string {
	return strings.concerns.severityText(severity, severityWord(severity));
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
	{ name: strings.concerns.defaultCategoryPain, colour: '#a2674c' },
	{ name: strings.concerns.defaultCategorySleep, colour: '#4a6fa5' },
	{ name: strings.concerns.defaultCategoryMood, colour: '#7a6a9c' },
	{ name: strings.concerns.defaultCategoryStomach, colour: '#8a7a2f' },
	{ name: strings.concerns.defaultCategorySkin, colour: '#a2506a' },
	{ name: strings.concerns.defaultCategoryOther, colour: '#6b7271' }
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

/**
 * The time of day an entry shows, in minutes after midnight: its own time, or
 * the local time it was written. Null when it has neither.
 */
export function entryMinutes(
	entry: Pick<ConcernEntry, 'occurred_time' | 'created_at'>
): number | null {
	if (entry.occurred_time != null) return entry.occurred_time;
	return entry.created_at ? minutesOf(entry.created_at) : null;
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

/** The newest entry by its day and its own time, or null when none has a date. */
function newestMoment(
	entries: Pick<ConcernEntry, 'occurred_on' | 'occurred_time' | 'created_at' | 'no_date'>[]
): { day: Date; at: number } | null {
	let best: { day: Date; at: number } | null = null;
	for (const entry of entries) {
		const day = entryDate(entry);
		if (!day) continue;
		const at = day.getTime() + (entryMinutes(entry) ?? 0) * 60_000;
		if (!best || at > best.at) best = { day, at };
	}
	return best;
}

/** The newest entry as a moment, or 0 when there is none. Oldest sorts first. */
export function lastEntryAt(
	entries: Pick<ConcernEntry, 'occurred_on' | 'occurred_time' | 'created_at' | 'no_date'>[]
): number {
	return newestMoment(entries)?.at ?? 0;
}

/**
 * When the newest entry was, in the short voice Home uses: today, yesterday,
 * a few days ago, then the date once that reads better.
 */
export function lastEntryWhen(
	entries: Pick<ConcernEntry, 'occurred_on' | 'occurred_time' | 'created_at' | 'no_date'>[]
): string {
	const newest = newestMoment(entries);
	if (!newest) return strings.concerns.noEntries;
	const days = -daysFromToday(newest.day);
	if (days <= 0) return strings.common.today;
	if (days === 1) return strings.common.yesterday;
	if (days < 7) return strings.common.daysAgo(days);
	return formatDate(newest.day);
}

/** Days since the newest entry, or a plain mark when that entry has no date. */
export function lastEntryText(
	entries: Pick<ConcernEntry, 'occurred_on' | 'severity' | 'no_date'>[]
): string {
	const latest = latestEntry(entries);
	if (!latest) return strings.concerns.noEntriesYet;
	const day = entryDate(latest);
	if (!day) return strings.concerns.entryAdded;
	const days = -daysFromToday(day);
	if (days <= 0) return strings.concerns.entryToday;
	return strings.concerns.entryDays(days);
}

export function isOpen(concern: Pick<Concern, 'status'>): boolean {
	return concern.status === 'active' || concern.status === 'watching';
}

/** An active concern with no entry for this many days gets a nudge. */
export const QUIET_DAYS = 14;

/**
 * True when an active concern has no entry for QUIET_DAYS days or more.
 * With no entries at all, the count starts at the concern's own date.
 */
export function isQuiet(
	concern: Pick<Concern, 'status' | 'started_on'>,
	entries: Pick<ConcernEntry, 'occurred_on' | 'severity' | 'no_date'>[]
): boolean {
	if (concern.status !== 'active') return false;
	const latest = lastActivity(concern, entries);
	if (!latest) return false;
	return -daysFromToday(latest) >= QUIET_DAYS;
}
