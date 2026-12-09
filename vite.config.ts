import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// One source of truth for the version: package.json. The short commit and the
// build time are baked in here, and build-sw.mjs writes the same values into
// /version.json and the service worker.
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
	version: string;
};
const commit = (() => {
	try {
		return execFileSync('git', ['rev-parse', '--short', 'HEAD']).toString().trim();
	} catch {
		return 'dev';
	}
})();

export default defineConfig({
	plugins: [tailwindcss(), sveltekit()],
	define: {
		__APP_VERSION__: JSON.stringify(pkg.version),
		__BUILD_COMMIT__: JSON.stringify(commit),
		__BUILD_TIME__: JSON.stringify(new Date().toISOString())
	},
	optimizeDeps: {
		// Jazz loads its Wasm engine and worker as real modules.
		exclude: ['jazz-wasm']
	},
	ssr: {
		// SvelteKit runs Jazz on the server too. Never bundle Jazz's native module.
		external: ['jazz-napi']
	},
	server: {
		host: '0.0.0.0'
	}
});
