/**
 * A sheet that opens another sheet has to leave at the same moment. Making it
 * leave in one frame keeps a single sheet moving, so the change never stutters.
 */
export function handOffSheet(node: HTMLElement | undefined) {
	const panel = node?.closest<HTMLElement>('.k-sheet');
	if (!panel) return;
	panel.style.transition = 'none';
	setTimeout(() => {
		panel.style.transition = '';
	}, 60);
}
