import { browser } from '$app/environment';

/** One tick a minute, so a screen left open notices a visit start going by. */
export const clock = $state({ now: new Date() });

if (browser) {
	setInterval(() => {
		clock.now = new Date();
	}, 60_000);
}
