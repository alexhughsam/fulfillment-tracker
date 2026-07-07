import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { env } from '$env/dynamic/private';
import * as schema from './schema';

// Lazy singleton: SvelteKit's post-build analysis imports server chunks with no
// env, so connecting (or throwing) at import time would break `vite build`.
let _db: PostgresJsDatabase<typeof schema> | null = null;

function getDb(): PostgresJsDatabase<typeof schema> {
	if (!_db) {
		const url = env.DATABASE_URL;
		if (!url) throw new Error('DATABASE_URL is not set');
		// Neon and other serverless Postgres sit behind a pooler; keep the
		// client-side pool small — this is a single-user app.
		const client = postgres(url, { max: 4, prepare: false });
		_db = drizzle(client, { schema });
	}
	return _db;
}

export const db = new Proxy({} as PostgresJsDatabase<typeof schema>, {
	get(_t, prop) {
		return Reflect.get(getDb(), prop);
	}
});

export * as tables from './schema';
