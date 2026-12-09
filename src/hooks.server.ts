import { building } from '$app/environment';
import { auth } from '$lib/server/jazz.ts';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import type { Handle } from '@sveltejs/kit';

export const handle: Handle = async ({ event, resolve }) => {
	// Serves /api/auth/* in this same SvelteKit process.
	return svelteKitHandler({ event, resolve, auth, building });
};
