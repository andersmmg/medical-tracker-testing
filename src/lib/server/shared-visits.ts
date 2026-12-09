/**
 * Which other profiles an account shows on its primary profile. It belongs to
 * the account, never to a profile, so a shared profile is picked separately by
 * each person who can open it.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { env } from '$env/dynamic/private';

export type Choice = { enabled: boolean; profileIds: string[] };

const dataDir = env.JAZZ_DATA_DIR ?? './data/jazz';
const file = join(dataDir, 'shared-visits.json');
const OFF: Choice = { enabled: false, profileIds: [] };

let choices: Record<string, Choice> | null = null;

function load(): Record<string, Choice> {
	if (choices) return choices;
	try {
		choices = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, Choice>) : {};
	} catch {
		choices = {};
	}
	return choices;
}

function save(): void {
	try {
		mkdirSync(dataDir, { recursive: true });
		writeFileSync(file, JSON.stringify(load(), null, 2));
	} catch (error) {
		console.error('shared visits: could not write', file, error);
	}
}

export function getChoice(accountId: string): Choice {
	const choice = load()[accountId];
	return choice
		? { enabled: !!choice.enabled, profileIds: choice.profileIds.filter((id) => typeof id === 'string') }
		: { ...OFF, profileIds: [] };
}

export function saveChoice(accountId: string, next: Choice): Choice {
	const clean: Choice = {
		enabled: !!next.enabled,
		profileIds: [...new Set(next.profileIds.filter((id) => typeof id === 'string' && id.length > 0))]
	};
	load()[accountId] = clean;
	save();
	return clean;
}
