/**
 * How much friction each delete gets, in one place.
 *
 * 5s (real work to put back): profile, member, visit, doctor, medication,
 * sign out of all devices.
 * 3s (a normal record): concern, medication change, category, item on a visit.
 * none (one or two taps to rebuild): a single entry in an existing concern.
 *
 * When in doubt, pick a countdown.
 */
export const DELETE_TIERS = {
	profile: 'major',
	member: 'major',
	visit: 'major',
	doctor: 'major',
	pharmacy: 'major',
	medication: 'major',
	signOutAll: 'major',
	concern: 'normal',
	medicationChange: 'normal',
	category: 'normal',
	visitItem: 'normal',
	concernEntry: 'minor'
} as const;

export type DeleteAction = keyof typeof DELETE_TIERS;
export type DeleteTier = (typeof DELETE_TIERS)[DeleteAction];

/** Seconds Delete stays held, and how long Undo stays on screen after it. */
export const TIER_SETTINGS: Record<DeleteTier, { seconds: number; undoMs: number }> = {
	major: { seconds: 5, undoMs: 8000 },
	normal: { seconds: 3, undoMs: 6000 },
	minor: { seconds: 0, undoMs: 6000 }
};

export function tierOf(action: DeleteAction): { seconds: number; undoMs: number } {
	return TIER_SETTINGS[DELETE_TIERS[action]];
}
