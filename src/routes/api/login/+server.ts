import { json } from '@sveltejs/kit';
import { verifyPassword, setSessionCookie } from '$lib/server/auth';

export async function POST({ request, cookies }) {
	const { password } = await request.json().catch(() => ({}));
	if (typeof password !== 'string' || !verifyPassword(password)) {
		return json({ error: 'wrong password' }, { status: 401 });
	}
	setSessionCookie(cookies);
	return json({ ok: true });
}
