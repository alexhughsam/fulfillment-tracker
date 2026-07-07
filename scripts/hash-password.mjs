// Usage: node scripts/hash-password.mjs 'your-password'
// Prints the value for the APP_PASSWORD_HASH env var.
import { scryptSync, randomBytes } from 'node:crypto';

const password = process.argv[2];
if (!password) {
	console.error("usage: node scripts/hash-password.mjs 'your-password'");
	process.exit(1);
}
const salt = randomBytes(16);
const hash = scryptSync(password, salt, 32);
console.log(`scrypt:${salt.toString('hex')}:${hash.toString('hex')}`);
