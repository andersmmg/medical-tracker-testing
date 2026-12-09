/**
 * Drag a bottom sheet down to close it.
 *
 * A drag from the part that does not scroll (the handle and the header row)
 * closes the sheet at any position. A drag from the body first scrolls the
 * content, and only turns into a drag once the body is at its top, so the two
 * never fight. A short drag or a slow release springs back.
 */

type Params = { onClose: () => void };

/** A tap is not a drag: the finger must travel this far first. */
const SLOP = 6;
/** A fast flick closes even when the distance is short. px per ms. */
const FLICK = 0.55;
/** The furthest a drag must travel before a slow release closes. */
const MAX_DISTANCE = 150;
/** Part of the sheet height that a slow release must pass. */
const DISTANCE_SHARE = 0.22;

function prefersReducedMotion(): boolean {
	return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Marks a field: a drag that starts in one must not move the sheet. */
function isField(target: EventTarget | null): boolean {
	return (
		target instanceof Element &&
		!!target.closest('input, textarea, select, [contenteditable="true"]')
	);
}

/** The nearest part of the sheet that scrolls, when it has one. */
function scrollerFor(target: EventTarget | null, limit: HTMLElement): HTMLElement | null {
	if (!(target instanceof Element)) return null;
	let node: Element | null = target;
	while (node && node !== limit) {
		if (node instanceof HTMLElement) {
			const style = getComputedStyle(node);
			if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1) {
				return node;
			}
		}
		node = node.parentElement;
	}
	return null;
}

export function sheetDrag(node: HTMLElement, params: Params) {
	let onClose = params.onClose;
	const sheet = node.closest<HTMLElement>('.k-sheet');
	/** Konsta puts the sheet's own backdrop right before it. */
	const backdrop = sheet?.previousElementSibling as HTMLElement | null;

	let startX = 0;
	let startY = 0;
	let dragY = 0;
	let dy = 0;
	let armed = false;
	let dragging = false;
	let waitedForScroll = false;
	let scroller: HTMLElement | null = null;
	let lastY = 0;
	let lastAt = 0;
	let speed = 0;

	function height(): number {
		return sheet?.getBoundingClientRect().height || window.innerHeight;
	}

	function apply(distance: number) {
		if (!sheet) return;
		sheet.style.translate = `0 calc(-100% + ${distance}px)`;
		if (backdrop) backdrop.style.opacity = String(Math.max(0, 1 - distance / height()));
	}

	function start(y: number, fromScroll: boolean) {
		dragging = true;
		dragY = fromScroll ? y : startY;
		dy = 0;
		lastY = y;
		lastAt = performance.now();
		speed = 0;
		if (!sheet) return;
		sheet.style.transition = 'none';
		if (backdrop) backdrop.style.transition = 'none';
	}

	function settle(close: boolean) {
		const reduced = prefersReducedMotion();
		const ms = reduced ? 0 : 200;
		if (sheet) {
			sheet.style.transition = reduced
				? 'none'
				: 'translate 200ms cubic-bezier(0.2, 0.7, 0.2, 1)';
			sheet.style.translate = close ? '0 0px' : '0 -100%';
		}
		if (backdrop) {
			backdrop.style.transition = reduced ? 'none' : 'opacity 200ms linear';
			backdrop.style.opacity = close ? '0' : '1';
		}
		setTimeout(() => {
			if (sheet) {
				sheet.style.transition = '';
				sheet.style.translate = '';
			}
			if (backdrop) {
				backdrop.style.transition = '';
				backdrop.style.opacity = '';
			}
			if (close) onClose();
		}, ms + 10);
	}

	function down(x: number, y: number, target: EventTarget | null) {
		if (isField(target)) return;
		armed = true;
		dragging = false;
		waitedForScroll = false;
		startX = x;
		startY = y;
		scroller = sheet ? scrollerFor(target, sheet) : null;
	}

	/** Returns true when the move belongs to the sheet and the page must not scroll. */
	function move(x: number, y: number): boolean {
		if (!armed) return false;
		const delta = y - startY;
		if (!dragging) {
			const across = Math.abs(x - startX);
			if (Math.abs(delta) < SLOP && across < SLOP) return false;
			// Upward, or mostly sideways: the list scrolls, the sheet stays put.
			if (delta <= 0 || across > Math.abs(delta)) {
				armed = false;
				return false;
			}
			// The body has more to scroll: let it scroll first.
			if (scroller && scroller.scrollTop > 0) {
				waitedForScroll = true;
				return false;
			}
			start(y, waitedForScroll);
		}
		const now = performance.now();
		if (now - lastAt > 0) speed = (y - lastY) / (now - lastAt);
		lastY = y;
		lastAt = now;
		dy = Math.max(0, y - dragY);
		apply(dy);
		return true;
	}

	function releaseMouse() {
		window.removeEventListener('pointermove', onPointerMove);
		window.removeEventListener('pointerup', onPointerUp);
		window.removeEventListener('pointercancel', onPointerUp);
	}

	function up() {
		releaseMouse();
		if (!armed) return;
		armed = false;
		if (!dragging) return;
		dragging = false;
		const close = dy > Math.min(MAX_DISTANCE, height() * DISTANCE_SHARE) || speed > FLICK;
		settle(close);
		// The release must not also press the control under the finger.
		const swallow = (event: Event) => {
			event.stopPropagation();
			event.preventDefault();
			window.removeEventListener('click', swallow, true);
		};
		window.addEventListener('click', swallow, true);
		setTimeout(() => window.removeEventListener('click', swallow, true), 60);
	}

	function onTouchStart(event: TouchEvent) {
		if (event.touches.length !== 1) return;
		const touch = event.touches[0];
		down(touch.clientX, touch.clientY, event.target);
	}

	function onTouchMove(event: TouchEvent) {
		if (!armed || event.touches.length !== 1) return;
		const touch = event.touches[0];
		const handled = move(touch.clientX, touch.clientY);
		if (handled && event.cancelable) event.preventDefault();
	}

	function onTouchEnd() {
		up();
	}

	function onPointerDown(event: PointerEvent) {
		if (event.pointerType !== 'mouse' || event.button !== 0) return;
		down(event.clientX, event.clientY, event.target);
		// The sheet moves under the pointer, so the rest of the gesture is read
		// from the window and not from the element under the finger.
		if (!armed) return;
		window.addEventListener('pointermove', onPointerMove);
		window.addEventListener('pointerup', onPointerUp);
		window.addEventListener('pointercancel', onPointerUp);
	}

	function onPointerMove(event: PointerEvent) {
		if (event.pointerType !== 'mouse' || !armed) return;
		if (move(event.clientX, event.clientY)) event.preventDefault();
	}

	function onPointerUp(event: PointerEvent) {
		if (event.pointerType !== 'mouse') return;
		up();
	}

	node.addEventListener('touchstart', onTouchStart, { passive: true });
	node.addEventListener('touchmove', onTouchMove, { passive: false });
	node.addEventListener('touchend', onTouchEnd);
	node.addEventListener('touchcancel', onTouchEnd);
	node.addEventListener('pointerdown', onPointerDown);

	return {
		update(next: Params) {
			onClose = next.onClose;
		},
		destroy() {
			node.removeEventListener('touchstart', onTouchStart);
			node.removeEventListener('touchmove', onTouchMove);
			node.removeEventListener('touchend', onTouchEnd);
			node.removeEventListener('touchcancel', onTouchEnd);
			node.removeEventListener('pointerdown', onPointerDown);
			releaseMouse();
			if (sheet) {
				sheet.style.transition = '';
				sheet.style.translate = '';
			}
			if (backdrop) {
				backdrop.style.transition = '';
				backdrop.style.opacity = '';
			}
		}
	};
}
