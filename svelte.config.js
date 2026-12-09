import adapter from '@sveltejs/adapter-node';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	kit: {
		// The app is a browser-only shell. The Jazz and Better Auth routes live on the server.
		adapter: adapter(),
		// Absolute asset URLs. The service worker serves one cached page for every
		// route, so relative paths would resolve under the route and nothing would load.
		paths: { relative: false }
	}
};

export default config;
