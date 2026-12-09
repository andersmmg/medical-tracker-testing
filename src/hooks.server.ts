import { building } from '$app/environment';
import { auth } from '$lib/server/jazz.ts';
import { startReminderScheduler } from '$lib/server/reminders.ts';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import type { Handle } from '@sveltejs/kit';

// adapter-node streams precompressed files from disk. A tab still showing the
// last build asks for a chunk the new build removed; that stream error would
// end the process, so log it and keep serving.
process.on('uncaughtException', (error) => {
	const missing = error as NodeJS.ErrnoException;
	if (missing.code === 'ENOENT') {
		console.warn('Missing asset:', missing.path);
		return;
	}
	console.error(error);
	process.exit(1);
});

// One timer for this process, not one per request. Nothing runs at build time.
if (!building) startReminderScheduler();

export const handle: Handle = async ({ event, resolve }) => {
	// Serves /api/auth/* in this same SvelteKit process.
	return svelteKitHandler({ event, resolve, auth, building });
};
