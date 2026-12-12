import type { Doctor } from '$lib/jazz.generated.ts';

/** The card surface. app.css owns its radius, border and shade, per mode. */
export const CARD_CLASS = 'mt-card overflow-hidden';

const ROW_BASE =
	'w-full flex items-center gap-3 min-h-12 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]';

/** One line of a grouped list: 48 px tall, above the 44 px tap minimum. */
export const ROW_CLASS = `${ROW_BASE} px-3.5 py-3`;

/** A grouped row led by a 32 px circle, at the same 48 px height. */
export const ROW_CIRCLE_CLASS = `${ROW_BASE} px-4 py-2`;

/** The hairline between the rows of a grouped list. */
export const LIST_CLASS = 'divide-y divide-black/[0.05] dark:divide-white/[0.07]';

/** The shared tray behind a row of choices. */
export const SEGMENT_GROUP_CLASS = 'grid gap-1 p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06]';

/** One choice in a segment group: the marked one sits on a white pill. */
export function segmentClass(active: boolean, layout = 'h-9'): string {
	return `${layout} rounded-lg text-[13px] font-medium transition-colors ${
		active
			? 'bg-white dark:bg-white/[0.16] text-black dark:text-white shadow-sm active:bg-black/[0.06] dark:active:bg-white/[0.22]'
			: 'text-black/55 dark:text-white/60 active:bg-black/[0.04] dark:active:bg-white/[0.08]'
	}`;
}

export function byName(a: Doctor, b: Doctor): number {
	return a.name.localeCompare(b.name);
}

/** One word: its first letter. Two or more: the first and the last word's. */
export function initial(name: string): string {
	const words = name.trim().split(/\s+/).filter(Boolean);
	if (words.length === 0) return '?';
	if (words.length === 1) return words[0].charAt(0).toUpperCase();
	return (words[0].charAt(0) + words[words.length - 1].charAt(0)).toUpperCase();
}
