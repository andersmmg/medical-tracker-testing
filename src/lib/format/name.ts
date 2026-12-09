/** "Josh" -> "Josh's", "James" -> "James'". Names never take another s after an s. */
export function possessive(name: string): string {
	const trimmed = name.trim();
	if (!trimmed) return '';
	return /s$/i.test(trimmed) ? `${trimmed}'` : `${trimmed}'s`;
}
