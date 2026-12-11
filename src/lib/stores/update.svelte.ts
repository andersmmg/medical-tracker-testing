import { browser } from '$app/environment';
import { strings } from '$lib/strings.ts';
import { APP_VERSION, BUILD_COMMIT } from '$lib/version.ts';

export type CheckResult = 'idle' | 'checking' | 'current' | 'found' | 'offline' | 'error';

const CHECK_EVERY = 30 * 60 * 1000;
/** The build whose update the person pressed Apply for, before the reload. */
const APPLIED_KEY = 'mtAppliedVersion';

type BuildInfo = { version?: string; commit?: string; builtAt?: string };

function appliedVersion(): string | null {
	try {
		return sessionStorage.getItem(APPLIED_KEY);
	} catch {
		return null;
	}
}

function rememberApplied(version: string | null) {
	if (!version) return;
	try {
		sessionStorage.setItem(APPLIED_KEY, version);
	} catch {
		// No storage: the reload still happens, it just cannot be recognised.
	}
}

/**
 * One small check, never blocking the first paint. It reads /version.json with
 * no-store and asks the browser to look for a new worker. A phone with no
 * network keeps the version it has.
 *
 * Every background step is passive. A waiting worker only raises the toast;
 * only the person's press of Update sends SKIP_WAITING and reloads.
 */
class UpdateService {
	latest = $state<string | null>(null);
	latestBuild = $state<string | null>(null);
	result = $state<CheckResult>('idle');
	available = $state(false);
	dismissed = $state(false);
	applying = $state(false);
	/** The user asked to update while a form or sheet was open. */
	pending = $state(false);
	/** The route the app shows now. The shell keeps this current. */
	screenHref: string | null = null;

	registration: ServiceWorkerRegistration | null = null;
	private started = false;
	private timer: ReturnType<typeof setInterval> | undefined;
	/** The version the person dismissed, so the toast returns only for another. */
	private dismissedFor: string | null = null;
	/** One reload request per page, whatever asks for it. */
	private reloading = false;

	/** Call once, after mount. Registration and checks never block anything. */
	start() {
		if (!browser || this.started) return;
		this.started = true;
		const applied = appliedVersion();
		// This page is the build the person just applied: no toast for it, and
		// nothing to promote. Any worker that is waiting here is not his press.
		if (applied && applied === APP_VERSION) {
			this.result = 'current';
			this.latest = APP_VERSION;
			this.available = false;
			this.dismissed = true;
			this.dismissedFor = applied;
		}
		if ('serviceWorker' in navigator && import.meta.env.PROD) {
			void navigator.serviceWorker
				.register('/sw.js')
				.then((registration) => {
					this.registration = registration;
					// A waiting worker means a build is ready, not that the app
					// should reload. The toast says so; the press applies it.
				})
				.catch(() => undefined);
		}
		setTimeout(() => void this.check(), 2500);
		document.addEventListener('visibilitychange', () => {
			if (document.visibilityState === 'visible') void this.check();
		});
		this.timer = setInterval(() => void this.check(), CHECK_EVERY);
	}

	stop() {
		if (this.timer) clearInterval(this.timer);
		this.timer = undefined;
	}

	async check(): Promise<CheckResult> {
		if (!browser) return 'error';
		if (this.result === 'checking') return this.result;
		this.result = 'checking';
		try {
			const response = await fetch('/version.json', { cache: 'no-store' });
			if (!response.ok) throw new Error(`version ${response.status}`);
			const info = (await response.json()) as BuildInfo;
			this.latest = info.version ?? null;
			this.latestBuild = info.commit ?? null;
			const newer =
				!!info.version &&
				(info.version !== APP_VERSION ||
					(!!info.commit && info.commit !== BUILD_COMMIT && info.commit !== 'dev' && BUILD_COMMIT !== 'dev'));
			if (newer) {
				this.result = 'found';
				this.available = true;
				// The toast comes back only for another version, never for the one
				// the person already dismissed.
				this.dismissed = this.dismissedFor === info.version;
			} else {
				this.result = 'current';
			}
			// Ask the browser for a new worker in the background, never awaited by
			// the UI. A new build usually has a new worker too.
			void this.registration?.update().catch(() => undefined);
			return this.result === 'found' ? 'found' : 'current';
		} catch (cause) {
			// Offline or a server hiccup: keep the app as it is. A failed fetch is a
			// network problem even when the phone still claims to be online.
			const offline = !navigator.onLine || cause instanceof TypeError;
			this.result = offline ? 'offline' : 'error';
			return this.result;
		}
	}

	get latestLabel(): string {
		if (!this.latest) return strings.settings.notChecked;
		return this.latestBuild && this.latestBuild !== 'dev'
			? `${this.latest} · ${this.latestBuild}`
			: this.latest;
	}

	dismiss() {
		this.dismissed = true;
		this.dismissedFor = this.latest;
	}

	/** The Update button. Holds the reload while a form, sheet or field is in the way. */
	async apply(isBlocked: () => boolean) {
		if (this.applying) return;
		if (isBlocked()) {
			this.pending = true;
			return;
		}
		this.pending = false;
		this.applying = true;
		try {
			const registration =
				this.registration ??
				(('serviceWorker' in navigator && (await navigator.serviceWorker.getRegistration())) || null);
			if (!registration) {
				this.reload();
				return;
			}
			this.registration = registration;
			if (!registration.waiting) {
				// A check found a new version but its worker has not settled yet.
				await registration.update().catch(() => undefined);
				await this.waitForWorker(registration);
			}
			if (!registration.waiting) {
				// No worker to promote. Reload only if this build is what the network serves.
				const fresh = await this.remoteBuild();
				if (fresh && (fresh.version !== APP_VERSION || fresh.commit !== BUILD_COMMIT)) {
					this.latest = fresh.version ?? this.latest;
					this.reload();
				} else {
					this.applying = false;
					this.result = 'current';
				}
				return;
			}
			this.promote(registration);
		} catch {
			this.applying = false;
			this.result = 'error';
		}
	}

	/** Called by the shell once the open form or sheet is gone. */
	async flush(isBlocked: () => boolean) {
		if (!this.pending || this.applying) return;
		await this.apply(isBlocked);
	}

	private async waitForWorker(registration: ServiceWorkerRegistration) {
		const installing = registration.installing;
		if (!installing) return;
		await new Promise<void>((resolve) => {
			const done = () => {
				if (installing.state === 'installed' || installing.state === 'redundant') {
					installing.removeEventListener('statechange', done);
					resolve();
				}
			};
			installing.addEventListener('statechange', done);
			done();
			setTimeout(resolve, 8000);
		});
	}

	/** Only the person's press reaches here. It applies one build, once. */
	private promote(registration: ServiceWorkerRegistration) {
		const worker = registration.waiting;
		if (!worker) {
			this.applying = false;
			return;
		}
		if (this.reloading) return;
		rememberApplied(this.latest);
		const reload = () => {
			// A control change after the wait below is not this press: never reload.
			navigator.serviceWorker.removeEventListener('controllerchange', reload);
			if (this.reloading) return;
			this.reload();
		};
		navigator.serviceWorker.addEventListener('controllerchange', reload);
		worker.postMessage({ type: 'SKIP_WAITING' });
		// A worker that never takes over must not leave the app stuck or spinning.
		setTimeout(() => {
			navigator.serviceWorker.removeEventListener('controllerchange', reload);
			if (this.reloading) return;
			this.applying = false;
			this.result = 'error';
		}, 8000);
	}

	private async remoteBuild(): Promise<BuildInfo | null> {
		try {
			const response = await fetch('/version.json', { cache: 'no-store' });
			if (!response.ok) return null;
			return (await response.json()) as BuildInfo;
		} catch {
			return null;
		}
	}

	/**
	 * Reopen the screen the person is looking at. The address bar is put right
	 * first when it and the screen disagree, so the reload never lands on Home.
	 */
	private reload() {
		if (this.reloading) return;
		this.reloading = true;
		const shown = this.screenHref;
		if (shown) {
			try {
				const next = new URL(shown);
				const at = new URL(location.href);
				if (next.pathname + next.search + next.hash !== at.pathname + at.search + at.hash) {
					history.replaceState(history.state, '', next.pathname + next.search + next.hash);
				}
			} catch {
				// A bad URL keeps the address bar as it is.
			}
		}
		location.reload();
	}
}

export const update = new UpdateService();
