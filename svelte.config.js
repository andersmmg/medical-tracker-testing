import adapter from '@sveltejs/adapter-node';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	kit: {
		// The app is a browser-only shell. The Jazz and Better Auth routes live on the server.
		adapter: adapter()
	}
};

export default config;
