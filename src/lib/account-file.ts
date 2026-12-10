import type { Db } from 'jazz-tools';
import type { Profile } from '$lib/jazz.generated.ts';
import {
	buildProfileFile,
	downloadJson,
	importedColour,
	importedName,
	importProfileFile,
	readProfileFileWithSkips,
	type ProfileFile
} from '$lib/profile-file.ts';
import { APP_VERSION } from '$lib/version.ts';

/** The marker that tells an account backup from a single profile file. */
export const ACCOUNT_FILE_FORMAT = 'medical-tracker-account';
/** Bump only when the layout changes in a way older code cannot read. */
export const ACCOUNT_FILE_VERSION = 1;

/**
 * One file for the whole account: each owned profile in the same shape as a
 * profile file, so the same reader and writer serve both.
 */
export type AccountFile = {
	format: typeof ACCOUNT_FILE_FORMAT;
	version: number;
	exported_at: string;
	app_version: string;
	profiles: ProfileFile[];
};

export type AccountFileInfo = {
	profiles: number;
	/** Doctors, medications, changes, concerns, entries and visits. */
	records: number;
	/** Rows the file holds that cannot be read. */
	skipped: number;
	names: string[];
};

export type AccountFileRead =
	| { ok: true; file: AccountFile; info: AccountFileInfo }
	| { ok: false; reason: 'bad' | 'newer' };

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

/** Rows a person would call records: the rest are links between them. */
const RECORD_KEYS = [
	'doctors',
	'medications',
	'medication_changes',
	'concerns',
	'concern_entries',
	'visits'
] as const;

function countRecords(file: ProfileFile): number {
	return RECORD_KEYS.reduce((total, key) => total + file[key].length, 0);
}

/** The same count for an entry that did not pass the check. */
function countEntry(entry: unknown): number {
	if (!isObject(entry)) return 0;
	return RECORD_KEYS.reduce((total, key) => {
		const rows = entry[key];
		return total + (Array.isArray(rows) ? rows.length : 0);
	}, 0);
}

/** Every profile this account owns, each in full. */
export async function buildAccountFile(db: Db, profiles: Profile[]): Promise<AccountFile> {
	const files = await Promise.all(profiles.map((profile) => buildProfileFile(db, profile)));
	return {
		format: ACCOUNT_FILE_FORMAT,
		version: ACCOUNT_FILE_VERSION,
		exported_at: new Date().toISOString(),
		app_version: APP_VERSION,
		profiles: files
	};
}

/** `medical-tracker-account-2026-12-10.json`. */
export function accountFileName(date: Date): string {
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `medical-tracker-account-${date.getFullYear()}-${month}-${day}.json`;
}

export function downloadAccountFile(file: AccountFile): void {
	downloadJson(file, accountFileName(new Date()));
}

/**
 * Check the file before any write. A profile entry that cannot be read is
 * left out and its rows count as skipped; the rest still import.
 */
export function readAccountFile(raw: string): AccountFileRead {
	let data: unknown;
	try {
		data = JSON.parse(raw);
	} catch {
		return { ok: false, reason: 'bad' };
	}
	if (!isObject(data) || data.format !== ACCOUNT_FILE_FORMAT) return { ok: false, reason: 'bad' };
	if (typeof data.version !== 'number' || !Number.isInteger(data.version) || data.version < 1) {
		return { ok: false, reason: 'bad' };
	}
	if (data.version > ACCOUNT_FILE_VERSION) return { ok: false, reason: 'newer' };
	if (!Array.isArray(data.profiles)) return { ok: false, reason: 'bad' };

	const profiles: ProfileFile[] = [];
	const names: string[] = [];
	let records = 0;
	let skipped = 0;
	for (const entry of data.profiles) {
		const result = readProfileFileWithSkips(JSON.stringify(entry));
		if (result.ok) {
			profiles.push(result.file);
			names.push(result.info.name);
			records += countRecords(result.file);
			skipped += result.skipped;
			continue;
		}
		// A profile that cannot be read takes its own rows out, nothing else.
		skipped += countEntry(entry);
	}
	if (profiles.length === 0) return { ok: false, reason: 'bad' };

	return {
		ok: true,
		file: {
			format: ACCOUNT_FILE_FORMAT,
			version: data.version,
			exported_at: typeof data.exported_at === 'string' ? data.exported_at : '',
			app_version: typeof data.app_version === 'string' ? data.app_version : '',
			profiles
		},
		info: { profiles: profiles.length, records, skipped, names }
	};
}

export type AccountImportResult = {
	/** The new profiles, in the order of the file. */
	created: Profile[];
	/** Profiles the file holds that could not be written. */
	failed: number;
};

/**
 * Add every profile in the file as a new one. Nothing existing is touched:
 * a taken name gains " (imported)", and a profile that fails takes only its
 * own new rows out, so the ones before it stay.
 */
export async function importAccountFile(
	db: Db,
	file: AccountFile,
	input: { accountId: string; taken: string[] }
): Promise<AccountImportResult> {
	const taken = [...input.taken];
	const created: Profile[] = [];
	let failed = 0;
	for (const entry of file.profiles) {
		const name = importedName(entry.profile.name, taken);
		try {
			const profile = await importProfileFile(db, entry, {
				name,
				colour: importedColour(entry.profile.colour),
				accountId: input.accountId
			});
			taken.push(name);
			created.push(profile);
		} catch {
			failed += 1;
		}
	}
	return { created, failed };
}
