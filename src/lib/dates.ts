import { strings } from '$lib/strings.ts';

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, {
	weekday: 'short',
	day: 'numeric',
	month: 'short'
});

const DATE_FORMAT_LONG = new Intl.DateTimeFormat(undefined, {
	weekday: 'long',
	day: 'numeric',
	month: 'long',
	year: 'numeric'
});

const TIME_FORMAT = new Intl.DateTimeFormat(undefined, {
	hour: '2-digit',
	minute: '2-digit'
});

/** YYYY-MM-DD in local time, for <input type="date">. */
export function dateInputValue(date: Date): string {
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Minutes after local midnight, from a local time. */
export function minutesOf(date: Date): number {
	return date.getHours() * 60 + date.getMinutes();
}

/** Minutes after local midnight from a time input, or null when it is empty. */
export function minutesOfInput(value: string): number | null {
	const [hour, minute] = value.split(':').map(Number);
	if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
	return Math.min(1439, Math.max(0, Math.floor(hour) * 60 + Math.floor(minute)));
}

/** The phone's own time for minutes after local midnight. */
export function formatMinutes(minutes: number): string {
	return TIME_FORMAT.format(new Date(2000, 0, 1, Math.floor(minutes / 60) % 24, minutes % 60));
}

/** HH:mm in local time, for <input type="time">. */
export function timeInputValue(date: Date): string {
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Build a local Date from a date input and a time input. */
export function combineDateTime(date: string, time: string): Date | null {
	if (!date) return null;
	const [year, month, day] = date.split('-').map(Number);
	const [hour, minute] = (time || '00:00').split(':').map(Number);
	if (!year || !month || !day) return null;
	const value = new Date(year, month - 1, day, hour || 0, minute || 0, 0, 0);
	return Number.isNaN(value.getTime()) ? null : value;
}

/** A date input value as local midnight, for date-only columns. */
export function dateOnly(date: string): Date | null {
	return combineDateTime(date, '00:00');
}

export function formatDate(date: Date): string {
	return DATE_FORMAT.format(date);
}

/** A stored date that may be empty, as text for a row. */
export function formatDateMaybe(
	date: Date | null | undefined,
	fallback = strings.common.noDate
): string {
	return date ? formatDate(date) : fallback;
}

export function formatDateLong(date: Date): string {
	return DATE_FORMAT_LONG.format(date);
}

export function formatTime(date: Date): string {
	return TIME_FORMAT.format(date);
}

export function formatDateTime(date: Date): string {
	return `${formatDate(date)} · ${formatTime(date)}`;
}

/**
 * True once a visit has started. A visit at local midnight has no time of day,
 * so it counts as passed only when the next day starts.
 */
export function isVisitPassed(startsAt: Date, now = new Date()): boolean {
	const noTime = startsAt.getHours() === 0 && startsAt.getMinutes() === 0;
	const end = noTime
		? new Date(startsAt.getFullYear(), startsAt.getMonth(), startsAt.getDate() + 1)
		: startsAt;
	return now.getTime() >= end.getTime();
}

/** Whole calendar days from today to the given date. Negative means past. */
export function daysFromToday(date: Date): number {
	const today = new Date();
	const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
	const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
	return Math.round((target.getTime() - start.getTime()) / 86_400_000);
}

export function relativeDays(date: Date): string {
	const days = daysFromToday(date);
	if (days === 0) return strings.common.today;
	if (days === 1) return strings.common.tomorrow;
	if (days === -1) return strings.common.yesterday;
	if (days > 1) return strings.common.inDays(days);
	return strings.common.daysAgo(Math.abs(days));
}

export const VISIT_KIND_LABELS: Record<string, string> = {
	in_person: strings.visits.kindInPerson,
	video: strings.visits.kindVideo,
	phone: strings.visits.kindPhone
};

export const VISIT_STATUS_LABELS: Record<string, string> = {
	upcoming: strings.visits.statusUpcoming,
	done: strings.visits.statusDone,
	cancelled: strings.visits.statusCancelled,
	no_show: strings.visits.statusNoShow
};
