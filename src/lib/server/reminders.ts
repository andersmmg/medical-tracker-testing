/**
 * The daily reminder: one push subscription per account, a JSON file next to
 * the Jazz data, the VAPID keys, and the minute timer inside this process.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { env } from '$env/dynamic/private';
import { generateVAPIDKeys, sendNotification, setVapidDetails } from 'web-push';
import { strings } from '$lib/strings.ts';
import { due, localClock, validTimezone, type Schedule } from './reminder-time.ts';

export type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };

type Reminder = Schedule & { subscription: Subscription };

const dataDir = env.JAZZ_DATA_DIR ?? './data/jazz';
const file = join(dataDir, 'reminders.json');
const vapidFile = join(dataDir, 'vapid.json');
const CHECK_EVERY = 60_000;

let reminders: Record<string, Reminder> | null = null;
let keys: { publicKey: string; privateKey: string } | null = null;
let configured = false;
let started = false;

function load(): Record<string, Reminder> {
	if (reminders) return reminders;
	try {
		const parsed = JSON.parse(readFileSync(file, 'utf8')) as { reminders?: Record<string, Reminder> };
		reminders = parsed?.reminders && typeof parsed.reminders === 'object' ? parsed.reminders : {};
	} catch {
		reminders = {};
	}
	return reminders;
}

function save(): void {
	try {
		mkdirSync(dataDir, { recursive: true });
		writeFileSync(file, JSON.stringify({ reminders: load() }, null, 2));
	} catch (error) {
		console.error('reminders: could not write', file, error);
	}
}

/** Keys from the environment, else the data folder, else made on first start. */
function vapid(): { publicKey: string; privateKey: string } {
	if (keys) return keys;
	if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
		keys = { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY };
	} else if (existsSync(vapidFile)) {
		try {
			const stored = JSON.parse(readFileSync(vapidFile, 'utf8'));
			if (stored?.publicKey && stored?.privateKey) keys = stored;
		} catch {
			keys = null;
		}
	}
	if (!keys) {
		keys = generateVAPIDKeys();
		try {
			mkdirSync(dataDir, { recursive: true });
			writeFileSync(vapidFile, JSON.stringify(keys, null, 2));
		} catch (error) {
			console.error('reminders: could not write', vapidFile, error);
		}
	}
	if (!configured) {
		configured = true;
		setVapidDetails(
			env.VAPID_SUBJECT ?? env.BETTER_AUTH_URL ?? 'mailto:push@medical-tracker.app',
			keys.publicKey,
			keys.privateKey
		);
	}
	return keys;
}

/** The browser needs this key before it can subscribe. */
export function publicKey(): string | null {
	try {
		return vapid().publicKey;
	} catch (error) {
		console.error('reminders: no VAPID keys', error);
		return null;
	}
}

export function getReminder(
	accountId: string
): { time: string; timezone: string; endpoint: string } | null {
	const reminder = load()[accountId];
	return reminder
		? {
				time: reminder.time,
				timezone: reminder.timezone,
				// The phone compares this to spot a subscription that went stale.
				endpoint: reminder.subscription.endpoint
			}
		: null;
}

export function saveReminder(accountId: string, reminder: Reminder): void {
	const all = load();
	all[accountId] = {
		subscription: reminder.subscription,
		time: reminder.time,
		timezone: validTimezone(reminder.timezone) ? reminder.timezone : 'UTC',
		// A new subscription for the same day must not send twice.
		lastSent: all[accountId]?.lastSent
	};
	save();
}

export function removeReminder(accountId: string): void {
	const all = load();
	if (!(accountId in all)) return;
	delete all[accountId];
	save();
}

export function hasSubscription(value: unknown): value is Subscription {
	const sub = value as Subscription | null;
	return (
		!!sub &&
		typeof sub.endpoint === 'string' &&
		sub.endpoint.startsWith('https://') &&
		typeof sub.keys?.p256dh === 'string' &&
		typeof sub.keys?.auth === 'string'
	);
}

/**
 * High urgency and a one day life: the push service must not park the message
 * until the phone next wakes on its own. Every send logs its status.
 */
const PUSH_OPTIONS = { TTL: 24 * 60 * 60, urgency: 'high' as const };

/** One push. A subscription the service reports as gone is dropped. */
async function send(accountId: string, subscription: Subscription, payload: object): Promise<boolean> {
	const at = new Date().toISOString();
	try {
		vapid();
		const result = await sendNotification(subscription, JSON.stringify(payload), PUSH_OPTIONS);
		console.log(
			`reminders: push ${at} ${result.statusCode} ${String(result.body ?? '').slice(0, 200)}`
		);
		return true;
	} catch (error) {
		const failure = error as { statusCode?: number; body?: string };
		const status = failure.statusCode;
		console.error(
			`reminders: push ${at} failed ${status ?? 'no status'} ${String(failure.body ?? String(error)).slice(0, 200)}`
		);
		if (status === 404 || status === 410) removeReminder(accountId);
		return false;
	}
}

export async function sendTest(accountId: string): Promise<'sent' | 'none' | 'failed'> {
	const reminder = load()[accountId];
	if (!reminder) return 'none';
	const sent = await send(accountId, reminder.subscription, {
		title: strings.reminders.pushTitle,
		body: strings.reminders.pushBody,
		url: '/'
	});
	return sent ? 'sent' : 'failed';
}

async function tick(): Promise<void> {
	const now = new Date();
	for (const [accountId, reminder] of Object.entries(load())) {
		if (!due(reminder, now)) continue;
		// Record the local day first: a crash or a slow push must not send twice.
		reminder.lastSent = localClock(now, reminder.timezone)?.date;
		save();
		await send(accountId, reminder.subscription, {
			title: strings.reminders.pushTitle,
			body: strings.reminders.pushBody,
			url: '/'
		});
	}
}

/** Start once per process, never per request. */
export function startReminderScheduler(): void {
	if (started) return;
	started = true;
	void tick().catch((error) => console.error('reminders: tick failed', error));
	setInterval(() => {
		void tick().catch((error) => console.error('reminders: tick failed', error));
	}, CHECK_EVERY);
}
