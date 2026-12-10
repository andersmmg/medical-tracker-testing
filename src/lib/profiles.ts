import type { Db } from 'jazz-tools';
import { app, type Profile } from '$lib/jazz.generated.ts';

/** Every record of a profile, then the memberships, then the profile itself. */
export async function deleteProfileRecords(db: Db, profileId: string): Promise<void> {
	const global = { tier: 'global' as const };
	for (const row of await db.all(app.visitItems.where({ profile_id: profileId }))) {
		await db.delete(app.visitItems, row.id).wait(global);
	}
	for (const row of await db.all(app.visitConcerns.where({ profile_id: profileId }))) {
		await db.delete(app.visitConcerns, row.id).wait(global);
	}
	for (const row of await db.all(app.medicationChanges.where({ profile_id: profileId }))) {
		await db.delete(app.medicationChanges, row.id).wait(global);
	}
	for (const row of await db.all(app.appointments.where({ profile_id: profileId }))) {
		await db.delete(app.appointments, row.id).wait(global);
	}
	for (const row of await db.all(app.medications.where({ profile_id: profileId }))) {
		await db.delete(app.medications, row.id).wait(global);
	}
	for (const row of await db.all(app.concernEntries.where({ profile_id: profileId }))) {
		await db.delete(app.concernEntries, row.id).wait(global);
	}
	for (const row of await db.all(app.concernDoctors.where({ profile_id: profileId }))) {
		await db.delete(app.concernDoctors, row.id).wait(global);
	}
	for (const row of await db.all(app.concerns.where({ profile_id: profileId }))) {
		await db.delete(app.concerns, row.id).wait(global);
	}
	for (const row of await db.all(app.concernCategories.where({ profile_id: profileId }))) {
		await db.delete(app.concernCategories, row.id).wait(global);
	}
	for (const row of await db.all(app.doctors.where({ profile_id: profileId }))) {
		await db.delete(app.doctors, row.id).wait(global);
	}
	for (const row of await db.all(app.profileMembers.where({ profile_id: profileId }))) {
		await db.delete(app.profileMembers, row.id).wait(global);
	}
	await db.delete(app.profiles, profileId).wait(global);
}

/** The profiles one account owns, oldest first. Ids are ULIDs, so they sort by age. */
export function ownedCharts(rows: Profile[], accountId: string): Profile[] {
	return rows
		.filter((row) => row.owner_account_id === accountId)
		.sort((a, b) => a.id.localeCompare(b.id));
}

/** One create per account per app run: a second effect pass joins the first. */
const creating = new Map<string, Promise<Profile | null>>();

/**
 * The account's own profile, made once and only when it has none. Two app starts
 * can both find none and both write one; the older profile is then kept and the
 * empty one this function just made is removed.
 */
export function ensureSelfProfile(
	db: Db,
	input: { name: string; colour: string; accountId: string }
): Promise<Profile | null> {
	const running = creating.get(input.accountId);
	if (running) return running;
	const task = (async () => {
		const rows = () => db.all(app.profiles.where({ owner_account_id: input.accountId }));
		const before = ownedCharts(await rows(), input.accountId);
		if (before.length > 0) return before[0];
		const created = await createProfile(db, { ...input, isSelf: true });
		// Give a second start's profile a moment to arrive, then keep the older one.
		let after = ownedCharts(await rows(), input.accountId);
		for (let attempt = 0; attempt < 3 && after.length < 2; attempt += 1) {
			await new Promise((resolve) => setTimeout(resolve, 250));
			after = ownedCharts(await rows(), input.accountId);
		}
		if (after.length > 0 && after[0].id !== created.id) {
			// Another start got there first: reuse its profile, drop the empty one.
			await deleteProfileRecords(db, created.id);
			return after[0];
		}
		return created;
	})().finally(() => creating.delete(input.accountId));
	creating.set(input.accountId, task);
	return task;
}

/** A calm, readable palette. Each profile picks one. */
export const PROFILE_COLOURS = [
	'#2f7d75',
	'#4a6fa5',
	'#a2674c',
	'#7a6a9c',
	'#8a7a2f',
	'#5c7a52'
] as const;

/** No 0/O or 1/I: easy to read out loud. */
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_LENGTH = 8;

export function newShareCode(): string {
	const bytes = new Uint8Array(CODE_LENGTH);
	crypto.getRandomValues(bytes);
	let code = '';
	for (const byte of bytes) code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
	return code;
}

export function formatShareCode(code: string): string {
	return `${code.slice(0, 4)} ${code.slice(4)}`;
}

/**
 * Insert a profile and its owner membership row.
 * The membership write waits for the profile to reach the server, because the
 * membership policy checks that the profile belongs to this account.
 */
export async function createProfile(
	db: Db,
	input: { name: string; colour: string; isSelf: boolean; accountId: string }
): Promise<Profile> {
	const profileWrite = db.insert(app.profiles, {
		name: input.name.trim(),
		colour: input.colour,
		share_code: newShareCode(),
		is_self: input.isSelf,
		owner_account_id: input.accountId
	});

	await profileWrite.wait({ tier: 'global' });

	const profile = profileWrite.value;
	db.insert(app.profileMembers, {
		profile_id: profile.id,
		member_account_id: input.accountId,
		role: 'owner'
	});

	return profile;
}
