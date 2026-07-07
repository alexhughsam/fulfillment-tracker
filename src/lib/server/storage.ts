import { env } from '$env/dynamic/private';
import { put, del } from '@vercel/blob';
import { mkdir, writeFile, readFile, unlink } from 'node:fs/promises';
import { join, normalize } from 'node:path';

// Two drivers, one interface:
//  - 'blob'  — Vercel Blob. Audio uploads go browser -> Blob directly (client upload),
//              so serverless body limits never touch the audio path.
//  - 'local' — filesystem under DATA_DIR, used for dev and the verification suite,
//              where audio is POSTed to /api/upload-local instead.
export type StorageDriver = 'blob' | 'local';

export function storageDriver(): StorageDriver {
	if (env.BLOB_READ_WRITE_TOKEN) return 'blob';
	return 'local';
}

function dataDir(): string {
	return env.DATA_DIR || './data';
}

function localPath(key: string): string {
	const p = normalize(join(dataDir(), 'audio', key));
	if (!p.startsWith(normalize(join(dataDir(), 'audio')))) throw new Error('bad key');
	return p;
}

/** Store a buffer (local driver only path for audio; blob driver uses client uploads). */
export async function storeLocal(key: string, data: Buffer): Promise<{ url: string }> {
	const path = localPath(key);
	await mkdir(join(dataDir(), 'audio'), { recursive: true });
	await writeFile(path, data);
	return { url: `/api/audio/${key}` };
}

export async function readLocal(key: string): Promise<Buffer> {
	return readFile(localPath(key));
}

export async function removeAudio(storageKey: string, url: string): Promise<void> {
	if (storageDriver() === 'blob') {
		await del(url);
	} else {
		await unlink(localPath(storageKey)).catch(() => {});
	}
}

/** Server-side put for small non-audio objects if ever needed. */
export async function storeBlob(key: string, data: Buffer, contentType: string) {
	return put(key, data, { access: 'public', contentType, addRandomSuffix: true });
}
