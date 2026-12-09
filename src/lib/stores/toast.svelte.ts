let timer: ReturnType<typeof setTimeout> | undefined;

/** One short line at the bottom of the screen, above the tab bar. */
class Toast {
	message = $state('');

	show(text: string) {
		this.message = text;
		if (timer) clearTimeout(timer);
		timer = setTimeout(() => (this.message = ''), 4500);
	}

	hide() {
		this.message = '';
		if (timer) clearTimeout(timer);
	}
}

export const toast = new Toast();

/** A failed save: say what is wrong, then bring the field into view and focus it. */
export function showFailure(message: string, field?: HTMLElement | null) {
	toast.show(message);
	if (!field) return;
	field.scrollIntoView({ block: 'center', behavior: 'smooth' });
	if (field instanceof HTMLElement) field.focus({ preventScroll: true });
}
