/**
 * Tags are short words for one concern entry. No commas, no syntax: the field
 * adds one tag at a time, and a tag is trimmed and repeats are dropped.
 */
export function cleanTags(tags: string[]): string[] {
	const out: string[] = [];
	const seen = new Set<string>();
	for (const raw of tags) {
		const tag = raw.trim().replace(/\s+/g, ' ');
		const key = tag.toLowerCase();
		if (!tag || seen.has(key)) continue;
		seen.add(key);
		out.push(tag);
	}
	return out;
}

/** The list with one tag more, unless it is empty or already there. */
export function addTag(tags: string[], raw: string): string[] {
	return cleanTags([...tags, raw]);
}

/**
 * Tags already used on entries in the profile that start with the typed text,
 * most used first, then by name. A tag the entry already has is not offered.
 */
export function suggestTags(
	used: string[],
	query: string,
	chosen: string[],
	limit = 6
): string[] {
	const typed = query.trim().toLowerCase();
	if (!typed) return [];
	const mine = new Set(chosen.map((tag) => tag.toLowerCase()));
	const counts = new Map<string, { name: string; count: number }>();
	for (const raw of used) {
		const name = raw.trim();
		if (!name) continue;
		const key = name.toLowerCase();
		const row = counts.get(key);
		if (row) row.count += 1;
		else counts.set(key, { name, count: 1 });
	}
	return [...counts.entries()]
		.filter(([key]) => key.startsWith(typed) && !mine.has(key))
		.sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
		.slice(0, limit)
		.map(([, row]) => row.name);
}
