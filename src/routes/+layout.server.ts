import { storageDriver } from '$lib/server/storage';

export function load({ locals }) {
	return { authed: locals.authed, storage: storageDriver() };
}
