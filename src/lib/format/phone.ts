/**
 * Groups a phone number by digit count as it is typed: 7 digits give
 * 123-4567, 10 give (123) 456-7890, and 11 that start with 1 give
 * +1 (123) 456-7890. Any other +country keeps the text the person typed.
 */

function area(digits: string): string {
	const a = digits.slice(0, 3);
	const b = digits.slice(3, 6);
	const c = digits.slice(6, 10);
	const rest = digits.slice(10);
	let out = `(${a}`;
	if (digits.length > 3) out += ')';
	if (b) out += ` ${b}`;
	if (c) out += `-${c}`;
	if (rest) out += ` ${rest}`;
	return out;
}

function group(digits: string): string {
	if (digits.length === 0) return '';
	if (digits.length <= 3) return digits;
	if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
	if (digits.length <= 10) return area(digits);
	if (digits.startsWith('1')) {
		const rest = digits.slice(11);
		return `+1 ${area(digits.slice(1, 11))}${rest ? ` ${rest}` : ''}`;
	}
	return area(digits);
}

export function countDigits(value: string): number {
	return value.replace(/\D/g, '').length;
}

/** The character index just after the nth digit of a formatted value. */
function caretAfter(value: string, digits: number): number {
	if (digits <= 0) return 0;
	let seen = 0;
	for (let index = 0; index < value.length; index++) {
		if (/\d/.test(value[index])) {
			seen++;
			if (seen === digits) return index + 1;
		}
	}
	return value.length;
}

/**
 * @param raw what the field holds now
 * @param caretDigits how many digits sat before the caret after the edit
 * @param digitsOverride the digits to format, when a separator was deleted
 */
export function formatPhone(
	raw: string,
	caretDigits?: number,
	digitsOverride?: string
): { value: string; caret: number; digits: string } {
	const digits = digitsOverride ?? raw.replace(/\D/g, '');
	const international = raw.trimStart().startsWith('+') && !digits.startsWith('1');
	if (international && digitsOverride === undefined) {
		const wanted = caretDigits ?? raw.length;
		return { value: raw, caret: Math.min(wanted, raw.length), digits };
	}
	const value = group(digits);
	const wanted = Math.min(caretDigits ?? countDigits(value), countDigits(value));
	return { value, caret: caretAfter(value, wanted), digits };
}

/** The value to store: digits only, with a leading + when one was typed. */
export function cleanPhone(raw: string): string {
	const digits = raw.replace(/\D/g, '');
	if (!digits) return '';
	if (raw.trimStart().startsWith('+')) return `+${digits}`;
	if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
	return digits;
}
