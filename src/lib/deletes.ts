import { tierOf, type DeleteAction } from '$lib/deleteTiers.ts';
import { strings } from '$lib/strings.ts';
import { toast } from '$lib/stores/toast.svelte.ts';

/** A delete line with Undo. The delete stands when the time runs out. */
export function offerUndo(
	message: string,
	restore: () => Promise<void>,
	action: DeleteAction
): void {
	toast.show(message, {
		hold: tierOf(action).undoMs,
		action: {
			label: strings.common.undo,
			run: async () => {
				await restore();
				toast.show(strings.common.restored);
			}
		}
	});
}
