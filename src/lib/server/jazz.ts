import { env } from '$env/dynamic/private';
import { betterAuth } from 'better-auth';
import { createJazz, files, sqlite } from 'jazz-tools/backend';
import { jazzAdapter } from 'jazz-tools/better-auth-adapter';
import { app } from '$lib/jazz.generated.ts';
import permissions from '$lib/jazz.permissions.json' with { type: 'json' };

const dataDir = env.JAZZ_DATA_DIR ?? './data/jazz';
/** Public origin, when the app runs behind a proxy or on a fixed domain. */
const publicUrl = env.BETTER_AUTH_URL;

export const jazz = createJazz({
	app,
	permissions,
	// One SQLite directory holds all rows; blobs live in <dir>/blobs.
	store: sqlite({ path: dataDir, blobs: files() }),
	// Behind TLS termination the raw request is http:// and the proxy may
	// forward its own Host, so accept the public origin by name.
	...(publicUrl ? { publicUrl, allowedOrigins: [publicUrl] } : {}),
	// The Better Auth session cookie says who is signed in.
	authenticate: async (request) => {
		const session = await auth.api.getSession({ headers: request.headers });
		if (!session) return null;
		return {
			userId: session.user.id,
			expiresAt: Math.floor(session.session.expiresAt.getTime() / 1000)
		};
	}
});

export const auth = betterAuth({
	// In dev, leave it unset so Better Auth follows the request origin.
	...(publicUrl ? { baseURL: publicUrl } : {}),
	secret: env.BETTER_AUTH_SECRET ?? 'dev-only-insecure-secret-change-me-000000',
	emailAndPassword: { enabled: true },
	trustedOrigins: (env.BETTER_AUTH_TRUSTED_ORIGINS ?? '')
		.split(',')
		.map((origin) => origin.trim())
		.filter(Boolean),
	// Better Auth keeps its users, accounts and sessions in Jazz.
	database: jazzAdapter({ db: async () => jazz.db, schema: app })
});
