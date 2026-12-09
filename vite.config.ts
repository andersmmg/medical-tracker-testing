import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [tailwindcss(), sveltekit()],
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
