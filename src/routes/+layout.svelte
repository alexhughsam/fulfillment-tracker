<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { syncState, startSyncLoop, flush } from '$lib/client/sync.svelte';
	import { recoverOrphanedRecordings } from '$lib/client/recorder.svelte';

	let { data, children } = $props();

	onMount(() => {
		localStorage.setItem('ft:storage', data.storage);
		if (data.authed) {
			startSyncLoop();
			void recoverOrphanedRecordings().then((n) => {
				if (n > 0) void flush();
			});
		}
		if ('serviceWorker' in navigator && !import.meta.env.DEV) {
			navigator.serviceWorker.register('/service-worker.js', { type: 'module' });
		}
	});

	const tabs = [
		{ href: '/', label: 'Today', icon: 'M12 3l9 8h-3v9h-5v-6h-2v6H6v-9H3z' },
		{
			href: '/calendar',
			label: 'Year',
			icon: 'M5 4h14a2 2 0 012 2v13a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2zm0 5v10h14V9zm2-4v2m10-2v2M7 12h3v3H7z'
		},
		{ href: '/trends', label: 'Trends', icon: 'M4 19L9 12l4 4 7-9M4 19h16' },
		{
			href: '/settings',
			label: 'Settings',
			icon: 'M12 8a4 4 0 100 8 4 4 0 000-8zm8.5 4a8.5 8.5 0 01-.1 1.3l2 1.6-2 3.4-2.4-1a8.4 8.4 0 01-2.2 1.3L15.4 21h-4l-.4-2.4a8.4 8.4 0 01-2.2-1.3l-2.4 1-2-3.4 2-1.6a8.6 8.6 0 010-2.6l-2-1.6 2-3.4 2.4 1a8.4 8.4 0 012.2-1.3L11.4 3h4l.4 2.4a8.4 8.4 0 012.2 1.3l2.4-1 2 3.4-2 1.6c.1.4.1.9.1 1.3z'
		}
	];
	let onLogin = $derived(page.url.pathname === '/login');
</script>

{@render children()}

{#if !onLogin}
	<nav aria-label="Main">
		{#each tabs as tab (tab.href)}
			<a href={tab.href} class:active={page.url.pathname === tab.href} aria-label={tab.label}>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.8"
					stroke-linejoin="round"
					stroke-linecap="round"
					aria-hidden="true"
				>
					<path d={tab.icon} />
				</svg>
				<span>{tab.label}</span>
			</a>
		{/each}
	</nav>

	{#if syncState.pending > 0}
		<div class="sync" role="status">
			{#if syncState.offline}
				Offline — {syncState.pending} change{syncState.pending === 1 ? '' : 's'} saved on this phone
			{:else}
				Saving… {syncState.pending} pending
			{/if}
		</div>
	{/if}
{/if}

<style>
	nav {
		position: fixed;
		bottom: 0;
		left: 0;
		right: 0;
		height: var(--nav-h);
		padding-bottom: env(safe-area-inset-bottom, 0px);
		display: flex;
		background: color-mix(in srgb, var(--surface) 88%, transparent);
		-webkit-backdrop-filter: blur(12px);
		backdrop-filter: blur(12px);
		border-top: 1px solid var(--hairline);
		z-index: 10;
	}
	nav a {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		color: var(--ink-3);
		text-decoration: none;
		font-size: 0.68rem;
		font-weight: 600;
	}
	nav a.active {
		color: var(--accent);
	}
	nav svg {
		width: 24px;
		height: 24px;
	}
	.sync {
		position: fixed;
		bottom: calc(var(--nav-h) + 8px);
		left: 50%;
		transform: translateX(-50%);
		background: var(--surface-2);
		border: 1px solid var(--hairline);
		color: var(--ink-2);
		font-size: 0.75rem;
		padding: 6px 12px;
		border-radius: 999px;
		white-space: nowrap;
		z-index: 10;
	}
</style>
