import { jazz } from '$lib/server/jazz.ts';
import type { RequestHandler } from './$types';

// Jazz sync and sign-in live under /jazz in this same process.
// SvelteKit route handlers cannot upgrade WebSockets, so the client uses
// Jazz's HTTP stream fallback.
const handle: RequestHandler = ({ request }) => jazz.handle(request);

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
