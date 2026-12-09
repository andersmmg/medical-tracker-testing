import { json } from '@sveltejs/kit';
import { auth, jazz } from '$lib/server/jazz.ts';
import { getChoice, saveChoice } from '$lib/server/shared-visits.ts';

/** The signed-in account, or null. Same check as /api/join. */
async function accountFor(request: Request): Promise<string | null> {
	const session = await auth.api.getSession({ headers: request.headers });
	if (!session) return null;
	return jazz.accountFor(request);
}

/** This account's choice only. Another account on the same phone has its own. */
export async function GET({ request }) {
	const accountId = await accountFor(request);
	if (!accountId) return json({ error: 'signed_out' }, { status: 401 });
	return json(getChoice(accountId));
}

export async function POST({ request }) {
	const accountId = await accountFor(request);
	if (!accountId) return json({ error: 'signed_out' }, { status: 401 });

	const body = (await request.json().catch(() => null)) as {
		enabled?: unknown;
		profileIds?: unknown;
	} | null;
	const profileIds = Array.isArray(body?.profileIds) ? body.profileIds : [];
	return json(
		saveChoice(accountId, { enabled: body?.enabled === true, profileIds: profileIds as string[] })
	);
}
