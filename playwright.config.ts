import { defineConfig, devices } from '@playwright/test';

// Drives the real production build (adapter-node) on :3199 with a throwaway
// Postgres database and local audio storage. Run `pnpm build` first.
export default defineConfig({
	testDir: 'tests',
	timeout: 60_000,
	workers: 1, // specs share one DB; they use disjoint date ranges but stay serial
	retries: 1,
	reporter: [['list']],
	use: {
		baseURL: 'http://127.0.0.1:3199',
		...devices['iPhone 14'],
		// iPhone device profile but Chromium engine: fake mic so MediaRecorder
		// records real (tone) audio without permission prompts.
		defaultBrowserType: 'chromium',
		isMobile: false, // Chromium-on-CI quirk guard; viewport stays phone-sized
		launchOptions: {
			// Harmless where unsupported; tests also shim getUserMedia with a real
			// synthesized stream (see tests/helpers.ts) for builds with no devices.
			args: ['--use-fake-device-for-media-capture', '--use-fake-ui-for-media-capture']
		},
		permissions: ['microphone']
	},
	webServer: {
		command: 'scripts/test-server.sh',
		url: 'http://127.0.0.1:3199/api/health',
		reuseExistingServer: false,
		timeout: 60_000
	}
});
