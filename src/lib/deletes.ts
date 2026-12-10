import { strings } from '$lib/strings.ts';
import { toast } from '$lib/stores/toast.svelte.ts';

/** A delete line with Undo. The delete stands when the six seconds run out. */
export function offerUndo(message: string, restore: () => Promise<void>): void {
	toast.show(message, {
		hold: 6000,
		action: {
			label: strings.common.undo,
			run: async () => {
				await restore();
				toast.show(strings.common.restored);
			}
		}
	});
}
