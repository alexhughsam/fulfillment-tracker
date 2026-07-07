import adapterVercel from '@sveltejs/adapter-vercel';
import adapterNode from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// Vercel in production; Node everywhere else so the verification suite
			// can drive a real production build locally (`node build`).
			adapter: process.env.VERCEL
				? adapterVercel({ runtime: 'nodejs22.x', maxDuration: 60 })
				: adapterNode(),

			// Registered manually in +layout.svelte so we control update timing.
			serviceWorker: { register: false }
		})
	]
});
