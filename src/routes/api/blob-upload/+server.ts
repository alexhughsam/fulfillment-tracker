import { json } from '@sveltejs/kit';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { env } from '$env/dynamic/private';

// Issues short-lived tokens so the browser uploads audio straight to Vercel
// Blob — serverless request-body limits never touch the audio path.
// Auth is enforced by hooks.server.ts before this runs.
export async function POST({ request }) {
	const body = (await request.json()) as HandleUploadBody;
	try {
		const result = await handleUpload({
			body,
			request,
			token: env.BLOB_READ_WRITE_TOKEN,
			onBeforeGenerateToken: async (pathname) => {
				if (!/^memos\/\d{4}-\d{2}-\d{2}\//.test(pathname)) {
					throw new Error('unexpected upload path');
				}
				return {
					allowedContentTypes: ['audio/mp4', 'audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/wav'],
					maximumSizeInBytes: 200 * 1024 * 1024,
					addRandomSuffix: true
				};
			},
			// The client registers the memo itself; nothing to do here.
			onUploadCompleted: async () => {}
		});
		return json(result);
	} catch (err) {
		return json({ error: err instanceof Error ? err.message : 'upload error' }, { status: 400 });
	}
}
