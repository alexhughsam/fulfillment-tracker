import { createHmac, scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '$env/dynamic/private';
import type { Cookies } from '@sveltejs/kit';

export const SESSION_COOKIE = 'ft_session';
// iOS/Chrome cap cookie lifetime at 400 days; refreshed on every visit.
const SESSION_DAYS = 400;

function sessionSecret(): string {
	const s = env.SESSION_SECRET;
	if (!s) throw new Error('SESSION_SECRET is not set');
	return s;
}

/** Format: scrypt:<salt hex>:<hash hex> — produced by scripts/hash-password.mjs */
export function hashPassword(password: string): string {
	const salt = randomBytes(16);
	const hash = scryptSync(password, salt, 32);
	return `scrypt:${salt.toString('hex')}:${hash.toString('hex')}`;
}

export function verifyPassword(password: string): boolean {
	// APP_PASSWORD_HASH (preferred) or APP_PASSWORD (plain, convenient) — either works.
	const stored = env.APP_PASSWORD_HASH;
	if (stored) {
		const [scheme, saltHex, hashHex] = stored.split(':');
		if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
		const expected = Buffer.from(hashHex, 'hex');
		const actual = scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
		return expected.length === actual.length && timingSafeEqual(expected, actual);
	}
	const plain = env.APP_PASSWORD;
	if (plain) {
		const a = Buffer.from(password);
		const b = Buffer.from(plain);
		return a.length === b.length && timingSafeEqual(a, b);
	}
	return false;
}

function sign(payload: string): string {
	return createHmac('sha256', sessionSecret()).update(payload).digest('base64url');
}

export function createSessionToken(): string {
	const payload = JSON.stringify({ exp: Date.now() + SESSION_DAYS * 86400_000 });
	const body = Buffer.from(payload).toString('base64url');
	return `${body}.${sign(body)}`;
}

export function validateSessionToken(token: string | undefined): boolean {
	if (!token) return false;
	const [body, sig] = token.split('.');
	if (!body || !sig) return false;
	const expected = sign(body);
	const a = Buffer.from(sig);
	const b = Buffer.from(expected);
	if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
	try {
		const { exp } = JSON.parse(Buffer.from(body, 'base64url').toString());
		return typeof exp === 'number' && exp > Date.now();
	} catch {
		return false;
	}
}

export function setSessionCookie(cookies: Cookies): void {
	cookies.set(SESSION_COOKIE, createSessionToken(), {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: env.NODE_ENV !== 'development' && !env.INSECURE_COOKIES,
		maxAge: SESSION_DAYS * 86400
	});
}

export function clearSessionCookie(cookies: Cookies): void {
	cookies.delete(SESSION_COOKIE, { path: '/' });
}
