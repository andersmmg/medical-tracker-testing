/** The version and stamp this build was compiled with. Set by vite.config.ts. */
export const APP_VERSION: string = __APP_VERSION__;
export const BUILD_COMMIT: string = __BUILD_COMMIT__;
export const BUILD_TIME: string = __BUILD_TIME__;

/** Compact form for the settings screen and the update toast. */
export const BUILD_LABEL = `${APP_VERSION} · ${BUILD_COMMIT}`;

export function formatBuildTime(iso: string): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return iso;
	return date.toLocaleString(undefined, {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit'
	});
}
