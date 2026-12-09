import type { Doctor } from '$lib/jazz.generated.ts';

export const CARD_CLASS =
	'rounded-2xl bg-white dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.07] overflow-hidden';

export const ROW_CLASS =
	'w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]';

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
