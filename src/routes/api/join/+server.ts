import { json } from '@sveltejs/kit';
import { app } from '$lib/jazz.generated.ts';
import { auth, jazz } from '$lib/server/jazz.ts';

/** Uppercase letters and digits only, so "abcd-2345" and " ABCD 2345 " match. */
function cleanCode(raw: unknown): string {
	return String(raw ?? '')
		.toUpperCase()
		.replace(/[^A-Z0-9]/g, '');
}

export async function POST({ request }) {
	const session = await auth.api.getSession({ headers: request.headers });
	if (!session) return json({ error: 'signed_out' }, { status: 401 });

	const accountId = await jazz.accountFor(request);
	if (!accountId) return json({ error: 'signed_out' }, { status: 401 });

	const body = await request.json().catch(() => ({}));
	const code = cleanCode(body?.code);
	// An empty code means sharing is off, so no profile can match it.
	if (code.length !== 8) return json({ error: 'bad_code' }, { status: 404 });

	// A code is the only way in, so a non-member can look up the profile here
	// and nowhere else.
	const profile = await jazz.db.one(app.profiles.where({ share_code: code }));
	if (!profile) return json({ error: 'bad_code' }, { status: 404 });
	if (profile.owner_account_id === accountId) return json({ error: 'own_profile' }, { status: 409 });

	const memberships = await jazz.db.all(
		app.profileMembers.where({ member_account_id: accountId })
	);
	if (memberships.some((row) => row.profile_id === profile.id)) {
		return json({ profileId: profile.id, name: profile.name });
	}

	await jazz.db
		.insert(app.profileMembers, {
			profile_id: profile.id,
			member_account_id: accountId,
			role: 'viewer',
			member_name: session.user.name ?? undefined,
			member_email: session.user.email ?? undefined
		})
		.wait({ tier: 'global' });

	return json({ profileId: profile.id, name: profile.name });
}
