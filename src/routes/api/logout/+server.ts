import { json } from '@sveltejs/kit';
import { clearSessionCookie } from '$lib/server/auth';

export function POST({ cookies }) {
	clearSessionCookie(cookies);
	return json({ ok: true });
}
