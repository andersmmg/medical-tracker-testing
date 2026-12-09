import { betterAuth } from 'better-auth';
import { jazzAdapter } from 'jazz-tools/better-auth-adapter';

/**
 * Configuration used only by the Better Auth CLI to generate its table
 * definitions (`npm run auth:generate`). It never opens a database.
 */
export const auth = betterAuth({
	baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3000',
	secret: process.env.BETTER_AUTH_SECRET ?? 'generation-only-secret-value-0000000000',
	emailAndPassword: { enabled: true },
	database: jazzAdapter({
		// eslint-disable-next-line @typescript-eslint/require-await
		db: async () => {
			throw new Error('The generation config cannot query the database');
		},
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		schema: {} as any
	})
});
