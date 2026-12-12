import type { ConcernEntry } from '$lib/jazz.generated.ts';

export type ChartRange = 'week' | '30' | '90' | 'year' | 'all';

/** One bar group on the chart: a day, a week or a month. End is exclusive. */
export type Bucket = { start: Date; end: Date };

const MAX_MONTHS = 24;

function startOfDay(date: Date): Date {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function monthBuckets(now: Date, count: number): Bucket[] {
	const month = new Date(now.getFullYear(), now.getMonth(), 1);
	return Array.from({ length: count }, (_, index) => {
		const start = new Date(month.getFullYear(), month.getMonth() - (count - 1 - index), 1);
		return { start, end: new Date(start.getFullYear(), start.getMonth() + 1, 1) };
	});
}

function dayBuckets(start: Date, days: number, step: number): Bucket[] {
	const list: Bucket[] = [];
	for (let index = 0; index < days; index += step) {
		list.push({
			start: addDays(start, index),
			end: addDays(start, Math.min(index + step, days))
		});
	}
	return list;
}

/** A month per bucket for a year and for All, a week or a day for the rest. */
export function isMonthly(range: ChartRange): boolean {
	return range === 'year' || range === 'all';
}

/**
 * Buckets that end today. The last one can be short: 30 days makes five week
 * buckets, and the fifth holds the last two days.
 */
export function bucketsFor(
	range: ChartRange,
	entries: ConcernEntry[],
	now = new Date()
): Bucket[] {
	if (range === 'week') return dayBuckets(addDays(startOfDay(now), -6), 7, 1);
	if (range === '30') return dayBuckets(addDays(startOfDay(now), -29), 30, 7);
	if (range === '90') return dayBuckets(addDays(startOfDay(now), -89), 90, 7);
	if (range === 'year') return monthBuckets(now, 12);
	let earliest = startOfDay(now);
	for (const entry of entries) {
		if (entry.no_date) continue;
		if (entry.occurred_on < earliest) earliest = startOfDay(entry.occurred_on);
	}
	const months =
		(now.getFullYear() - earliest.getFullYear()) * 12 + now.getMonth() - earliest.getMonth() + 1;
	return monthBuckets(now, Math.min(MAX_MONTHS, Math.max(1, months)));
}

function bucketIndex(date: Date, buckets: Bucket[]): number {
	for (let index = 0; index < buckets.length; index += 1) {
		if (date >= buckets[index].start && date < buckets[index].end) return index;
	}
	return -1;
}

/** One bar: the average severity of that concern in the bucket, or nothing. */
export type SeriesBar = { severity: number; colour: string } | null;

export function severitySeries(
	entries: ConcernEntry[],
	concerns: { id: string; colour: string }[],
	buckets: Bucket[]
): SeriesBar[][] {
	const totals = buckets.map(() => concerns.map(() => ({ total: 0, count: 0 })));
	for (const entry of entries) {
		if (entry.no_date) continue;
		const column = concerns.findIndex((concern) => concern.id === entry.concern_id);
		if (column < 0) continue;
		const row = bucketIndex(entry.occurred_on, buckets);
		if (row < 0) continue;
		const cell = totals[row][column];
		cell.total += entry.severity;
		cell.count += 1;
	}
	return totals.map((row) =>
		row.map((cell, column) =>
			cell.count === 0
				? null
				: { severity: cell.total / cell.count, colour: concerns[column].colour }
		)
	);
}

export type TagCompare = {
	name: string;
	withAvg: number;
	withoutAvg: number;
	withCount: number;
	withoutCount: number;
	/** Average with the tag minus average without it. */
	diff: number;
};

/**
 * Tags that have at least three entries with them and three without, for one
 * concern in the range. Tags with too few entries are counted, not shown.
 */
export function tagComparisons(
	entries: ConcernEntry[],
	concernId: string,
	buckets: Bucket[]
): { shown: TagCompare[]; hidden: number } {
	const from = buckets[0]?.start;
	const to = buckets[buckets.length - 1]?.end;
	if (!from || !to) return { shown: [], hidden: 0 };
	const rows = entries.filter(
		(entry) =>
			entry.concern_id === concernId &&
			!entry.no_date &&
			entry.occurred_on >= from &&
			entry.occurred_on < to
	);
	const withIt = new Map<string, { total: number; count: number }>();
	for (const entry of rows) {
		for (const tag of new Set(entry.tags ?? [])) {
			const cell = withIt.get(tag) ?? { total: 0, count: 0 };
			cell.total += entry.severity;
			cell.count += 1;
			withIt.set(tag, cell);
		}
	}
	const shown: TagCompare[] = [];
	let hidden = 0;
	for (const [name, cell] of withIt) {
		const withoutCount = rows.length - cell.count;
		if (cell.count < 3 || withoutCount < 3) {
			hidden += 1;
			continue;
		}
		const withoutTotal = rows.reduce(
			(sum, entry) => (entry.tags?.includes(name) ? sum : sum + entry.severity),
			0
		);
		const withAvg = cell.total / cell.count;
		const withoutAvg = withoutTotal / withoutCount;
		shown.push({
			name,
			withAvg,
			withoutAvg,
			withCount: cell.count,
			withoutCount,
			diff: withAvg - withoutAvg
		});
	}
	shown.sort(
		(a, b) =>
			Math.abs(b.diff) - Math.abs(a.diff) || b.withCount - a.withCount || a.name.localeCompare(b.name)
	);
	return { shown, hidden };
}

const DAY_LABEL = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const MONTH_LABEL = new Intl.DateTimeFormat(undefined, { month: 'short' });

export function bucketLabel(bucket: Bucket, monthly: boolean): string {
	return monthly ? MONTH_LABEL.format(bucket.start) : DAY_LABEL.format(bucket.start);
}

/** Up to four buckets spread across the plot, for the labels under it. */
export function axisIndexes(count: number): number[] {
	if (count <= 0) return [];
	const last = count - 1;
	return [...new Set([0, Math.round(last / 3), Math.round((last * 2) / 3), last])];
}
