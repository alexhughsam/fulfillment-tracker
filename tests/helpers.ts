import type { Page, APIRequestContext, BrowserContext } from '@playwright/test';
import { test as base, expect } from '@playwright/test';

export { expect };

// This environment's Chromium build has no media devices at all (even the
// --use-fake-device flag yields none), so tests shim getUserMedia with a REAL
// synthesized MediaStream (oscillator → MediaStreamDestination). Everything
// downstream — MediaRecorder encoding, 3s chunking to IndexedDB, upload,
// decode — runs for real. The shim tries the genuine API first.
async function installFakeMic(context: BrowserContext): Promise<void> {
	await context.addInitScript(() => {
		const md = navigator.mediaDevices;
		if (!md) return;
		const orig = md.getUserMedia?.bind(md);
		const fake = async (): Promise<MediaStream> => {
			const ctx = new AudioContext();
			const osc = ctx.createOscillator();
			const lfo = ctx.createOscillator();
			const lfoGain = ctx.createGain();
			const gain = ctx.createGain();
			osc.frequency.value = 220;
			lfo.frequency.value = 2;
			lfoGain.gain.value = 120; // warble so the audio is clearly non-silent
			gain.gain.value = 0.5;
			lfo.connect(lfoGain);
			lfoGain.connect(osc.frequency);
			const dest = ctx.createMediaStreamDestination();
			osc.connect(gain);
			gain.connect(dest);
			osc.start();
			lfo.start();
			return dest.stream;
		};
		md.getUserMedia = async (constraints: MediaStreamConstraints) => {
			try {
				if (orig) return await orig(constraints);
			} catch {
				/* fall through to fake */
			}
			return fake();
		};
	});
}

export const test = base.extend({
	context: async ({ context }, use) => {
		await installFakeMic(context);
		await use(context);
	}
});

export const PASSWORD = 'test-pass';

export async function login(page: Page): Promise<void> {
	await page.goto('/login');
	await page.getByLabel('Password').fill(PASSWORD);
	await page.getByRole('button', { name: 'Log in' }).click();
	await page.waitForURL('**/');
}

/** API login for seeding — returns a request context carrying the cookie. */
export async function apiLogin(request: APIRequestContext): Promise<void> {
	const res = await request.post('/api/login', { data: { password: PASSWORD } });
	expect(res.ok()).toBeTruthy();
}

export async function sendOps(request: APIRequestContext, ops: unknown[]): Promise<void> {
	const res = await request.post('/api/ops', { data: { ops } });
	expect(res.ok()).toBeTruthy();
}

export function fulfillmentOp(day: string, value: number | null, at?: string) {
	return {
		id: crypto.randomUUID(),
		type: 'fulfillment',
		day,
		value,
		updatedAt: at ?? new Date().toISOString()
	};
}

export function noteOp(day: string, text: string, at?: string) {
	return { id: crypto.randomUUID(), type: 'note', day, text, updatedAt: at ?? new Date().toISOString() };
}

/** Minimal valid WAV (mono 16-bit PCM sine) — decodable by any audio stack. */
export function makeWav(seconds = 2, freq = 440, sampleRate = 16000): Buffer {
	const n = Math.floor(seconds * sampleRate);
	const data = Buffer.alloc(n * 2);
	for (let i = 0; i < n; i++) {
		const v = Math.round(Math.sin((2 * Math.PI * freq * i) / sampleRate) * 12000);
		data.writeInt16LE(v, i * 2);
	}
	const header = Buffer.alloc(44);
	header.write('RIFF', 0);
	header.writeUInt32LE(36 + data.length, 4);
	header.write('WAVE', 8);
	header.write('fmt ', 12);
	header.writeUInt32LE(16, 16);
	header.writeUInt16LE(1, 20);
	header.writeUInt16LE(1, 22);
	header.writeUInt32LE(sampleRate, 24);
	header.writeUInt32LE(sampleRate * 2, 28);
	header.writeUInt16LE(2, 32);
	header.writeUInt16LE(16, 34);
	header.write('data', 36);
	header.writeUInt32LE(data.length, 40);
	return Buffer.concat([header, data]);
}

/** Upload a WAV as a memo for `day` via the local-driver API path. */
export async function seedMemo(
	request: APIRequestContext,
	day: string,
	opts: { hour?: number; seconds?: number } = {}
): Promise<string> {
	const id = crypto.randomUUID();
	const key = `memos/${day}/${id}.wav`;
	const up = await request.post(`/api/upload-local?key=${encodeURIComponent(key)}`, {
		headers: { 'content-type': 'audio/wav' },
		data: makeWav(opts.seconds ?? 2)
	});
	expect(up.ok()).toBeTruthy();
	const { url, storageKey } = await up.json();
	const recordedAt = `${day}T${String(opts.hour ?? 14).padStart(2, '0')}:20:00.000Z`;
	const reg = await request.post('/api/memos', {
		data: {
			id,
			day,
			url,
			storageKey,
			mime: 'audio/wav',
			sizeBytes: makeWav(opts.seconds ?? 2).length,
			durationSeconds: opts.seconds ?? 2,
			recordedAt
		}
	});
	expect(reg.ok()).toBeTruthy();
	return id;
}
