import { json } from '@sveltejs/kit';
import { auth, jazz } from '$lib/server/jazz.ts';
import {
	getReminder,
	hasSubscription,
	publicKey,
	removeReminder,
	saveReminder,
	sendTest
} from '$lib/server/reminders.ts';

/** The signed-in account, or null. Same check as /api/join. */
async function accountFor(request: Request): Promise<string | null> {
	const session = await auth.api.getSession({ headers: request.headers });
	if (!session) return null;
	return jazz.accountFor(request);
}

/** The VAPID key for the browser, and this account's saved reminder. */
export async function GET({ request }) {
	const accountId = await accountFor(request);
	if (!accountId) return json({ error: 'signed_out' }, { status: 401 });
	const reminder = getReminder(accountId);
	return json({ publicKey: publicKey(), reminder });
}

export async function POST({ request, url }) {
	const accountId = await accountFor(request);
	if (!accountId) return json({ error: 'signed_out' }, { status: 401 });

	// ?test=1 sends one push now, so the phone can be checked at once.
	if (url.searchParams.get('test') === '1') {
		const result = await sendTest(accountId);
		if (result === 'sent') return json({ sent: true });
		return json({ error: result }, { status: result === 'none' ? 404 : 502 });
	}

	const body = (await request.json().catch(() => null)) as {
		subscription?: unknown;
		time?: unknown;
		timezone?: unknown;
	} | null;
	if (!hasSubscription(body?.subscription)) {
		return json({ error: 'bad_subscription' }, { status: 400 });
	}

	const time = typeof body?.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(body.time) ? body.time : '20:00';
	const timezone = typeof body?.timezone === 'string' && body.timezone ? body.timezone : 'UTC';

	saveReminder(accountId, { subscription: body.subscription, time, timezone });
	return json({ saved: true, time, timezone });
}

export async function DELETE({ request }) {
	const accountId = await accountFor(request);
	if (!accountId) return json({ error: 'signed_out' }, { status: 401 });
	removeReminder(accountId);
	return json({ saved: false });
}
