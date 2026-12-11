/** A row that a history list shows. */
type HistoryRow = {
	id: string;
	/** The moment the row was written. Rows from older versions have none. */
	created_at?: Date | null;
};

/**
 * Newest first: the day on screen, then the time of day the person set, then
 * the moment the row was written, then the row id. Rows are made in order, so
 * older rows with no time and no write time still land where they were added.
 */
export function newestFirst<T extends HistoryRow>(
	dateOf: (row: T) => Date,
	timeOf?: (row: T) => number | null
) {
	return (a: T, b: T): number => {
		const byDay = dateOf(b).getTime() - dateOf(a).getTime();
		if (byDay !== 0) return byDay;
		if (timeOf) {
			const aTime = timeOf(a);
			const bTime = timeOf(b);
			if (aTime !== null && bTime !== null && aTime !== bTime) return bTime - aTime;
			// A row with its own time sits above one without it.
			if (aTime === null && bTime !== null) return 1;
			if (aTime !== null && bTime === null) return -1;
		}
		const byWritten = (b.created_at?.getTime() ?? 0) - (a.created_at?.getTime() ?? 0);
		if (byWritten !== 0) return byWritten;
		if (a.id === b.id) return 0;
		return a.id < b.id ? 1 : -1;
	};
}

/**
 * The write time for a new history row. Every insert takes it from here, so
 * the field is never missed. It is never changed afterwards.
 */
export function writtenAt(then: Date = new Date()): { created_at: Date } {
	return { created_at: then };
}
