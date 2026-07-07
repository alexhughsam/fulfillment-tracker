import { json, error } from '@sveltejs/kit';
import { storeLocal, storageDriver } from '$lib/server/storage';

// Dev/verification upload path (STORAGE_DRIVER=local): audio lands on disk.
export async function POST({ request, url }) {
	if (storageDriver() !== 'local') error(404, 'not available');
	const key = url.searchParams.get('key');
	if (!key || !/^memos\/\d{4}-\d{2}-\d{2}\/[\w.-]+$/.test(key)) error(400, 'bad key');
	const data = Buffer.from(await request.arrayBuffer());
	if (!data.length) error(400, 'empty body');
	const { url: audioUrl } = await storeLocal(key, data);
	return json({ url: audioUrl, storageKey: key });
}
