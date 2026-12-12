/** A text field as it is stored: trimmed, and empty as null. */
export function clean(value: string): string | null {
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : null;
}
