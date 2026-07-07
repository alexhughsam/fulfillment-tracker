import { error } from '@sveltejs/kit';
import { readLocal, storageDriver } from '$lib/server/storage';

// Serves audio files in local-driver mode (dev/verification).
export async function GET({ params }) {
	if (storageDriver() !== 'local') error(404, 'not available');
	try {
		const data = await readLocal(params.key);
		const mime = params.key.endsWith('.webm')
			? 'audio/webm'
			: params.key.endsWith('.ogg')
				? 'audio/ogg'
				: 'audio/mp4';
		return new Response(new Uint8Array(data), {
			headers: { 'content-type': mime, 'cache-control': 'private, max-age=31536000' }
		});
	} catch {
		error(404, 'not found');
	}
}
