// See https://svelte.dev/docs/kit/types#app

// The medication look shapes are plain files, read as text and drawn as they are.
declare module '*.svg?raw' {
	const content: string;
	export default content;
}

declare global {
	// Baked in by vite.config.ts from package.json, the git commit and the build time.
	const __APP_VERSION__: string;
	const __BUILD_COMMIT__: string;
	const __BUILD_TIME__: string;
	namespace App {
		// interface Error {}
		interface Locals {
			user: { id: string; email: string; name: string } | null;
			session: { id: string; expiresAt: Date } | null;
		}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
