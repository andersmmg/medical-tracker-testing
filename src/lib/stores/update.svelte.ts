import { browser } from '$app/environment';
import { strings } from '$lib/strings.ts';
import { APP_VERSION, BUILD_COMMIT } from '$lib/version.ts';

export type CheckResult = 'idle' | 'checking' | 'current' | 'found' | 'offline' | 'error';

const CHECK_EVERY = 30 * 60 * 1000;

type BuildInfo = { version?: string; commit?: string; builtAt?: string };

/**
 * One small check, never blocking the first paint. It reads /version.json with
 * no-store and asks the browser to look for a new worker. A phone with no
 * network keeps the version it has.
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

	registration: ServiceWorkerRegistration | null = null;
	private started = false;
	private timer: ReturnType<typeof setInterval> | undefined;

	/** Call once, after mount. Registration and checks never block anything. */
	start() {
		if (!browser || this.started) return;
		this.started = true;
		if ('serviceWorker' in navigator && import.meta.env.PROD) {
			void navigator.serviceWorker
				.register('/sw.js')
				.then((registration) => {
					this.registration = registration;
					// A worker already waiting means a build is ready to apply.
					if (registration.waiting) this.promote(registration, 'found');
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
				this.dismissed = false;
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

	get resultLabel(): string {
		switch (this.result) {
			case 'checking':
				return strings.settings.checking;
			case 'current':
				return strings.settings.upToDate;
			case 'found':
				return strings.settings.newVersionFound;
			case 'offline':
				return strings.settings.checkOffline;
			case 'error':
				return strings.settings.checkFailed;
			default:
				return strings.settings.notChecked;
		}
	}

	dismiss() {
		this.dismissed = true;
	}

	/** The toast's Update button. Holds the reload while a form or sheet is open. */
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

	private promote(registration: ServiceWorkerRegistration, result?: CheckResult) {
		const worker = registration.waiting;
		if (!worker) {
			this.applying = false;
			return;
		}
		if (result) this.result = result;
		let reloaded = false;
		const reload = () => {
			if (reloaded) return;
			reloaded = true;
			this.reload();
		};
		navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
		worker.postMessage({ type: 'SKIP_WAITING' });
		// A worker that never takes over must not leave the app stuck or spinning.
		setTimeout(() => {
			if (reloaded) return;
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

	private reload() {
		// The URL stays the same, so the same route opens again.
		location.reload();
	}
}

export const update = new UpdateService();
