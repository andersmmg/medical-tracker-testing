import type { Doctor } from '$lib/jazz.generated.ts';

export const CARD_CLASS =
	'rounded-2xl bg-white dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.07] overflow-hidden';

export const ROW_CLASS =
	'w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]';

export function byName(a: Doctor, b: Doctor): number {
	return a.name.localeCompare(b.name);
}

export function initial(name: string): string {
	return name.trim().charAt(0).toUpperCase() || '?';
}
