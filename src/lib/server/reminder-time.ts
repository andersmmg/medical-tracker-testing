/** The clock of a reminder's timezone, and whether the reminder is due now. */

export type Local = { time: string; date: string };

export type Schedule = { time: string; timezone: string; lastSent?: string };

/** 'HH:MM' and 'YYYY-MM-DD' there, or null for a timezone the phone invented. */
export function localClock(now: Date, timezone: string): Local | null {
	let parts: Intl.DateTimeFormatPart[];
	try {
		parts = new Intl.DateTimeFormat('en-CA', {
			timeZone: timezone,
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			hour12: false
		}).formatToParts(now);
	} catch {
		return null;
	}
	const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
	const hour = get('hour') === '24' ? '00' : get('hour');
	const time = `${hour}:${get('minute')}`;
	const date = `${get('year')}-${get('month')}-${get('day')}`;
	return /^\d{2}:\d{2}$/.test(time) && /^\d{4}-\d{2}-\d{2}$/.test(date) ? { time, date } : null;
}

export function validTimezone(timezone: string): boolean {
	return localClock(new Date(), timezone) !== null;
}

/** True once a day, in the reminder's own timezone, at its own time. */
export function due(schedule: Schedule, now: Date): boolean {
	const local = localClock(now, schedule.timezone);
	if (!local) return false;
	return local.time === schedule.time && schedule.lastSent !== local.date;
}
