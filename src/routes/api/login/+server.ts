import { json } from '@sveltejs/kit';
import { verifyPassword, setSessionCookie } from '$lib/server/auth';

// Best-effort brute-force throttle: 10 failures per 5 minutes per instance.
// In-memory, so serverless instances each get their own window — scrypt is
// the real cost for an attacker; this just removes the free lunch.
const failures: number[] = [];
const WINDOW_MS = 5 * 60_000;
const MAX_FAILURES = 10;

export async function POST({ request, cookies }) {
	const cutoff = Date.now() - WINDOW_MS;
	while (failures.length && failures[0] < cutoff) failures.shift();
	if (failures.length >= MAX_FAILURES) {
		return json({ error: 'too many attempts — wait a few minutes' }, { status: 429 });
	}

	const { password } = await request.json().catch(() => ({}));
	if (typeof password !== 'string' || !verifyPassword(password)) {
		failures.push(Date.now());
		return json({ error: 'wrong password' }, { status: 401 });
	}
	setSessionCookie(cookies);
	return json({ ok: true });
}
