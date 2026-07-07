import { redirect, json, type Handle } from '@sveltejs/kit';
import { SESSION_COOKIE, validateSessionToken, setSessionCookie } from '$lib/server/auth';

const PUBLIC_PATHS = new Set(['/login', '/manifest.webmanifest', '/api/login', '/api/health']);

export const handle: Handle = async ({ event, resolve }) => {
	const authed = validateSessionToken(event.cookies.get(SESSION_COOKIE));
	event.locals.authed = authed;

	const path = event.url.pathname;
	if (!authed && !PUBLIC_PATHS.has(path)) {
		if (path.startsWith('/api/')) return json({ error: 'unauthorized' }, { status: 401 });
		redirect(303, '/login');
	}

	// Sliding expiry: any visit pushes the session out another 400 days.
	if (authed && event.request.method === 'GET' && !path.startsWith('/api/')) {
		setSessionCookie(event.cookies);
	}

	return resolve(event);
};
