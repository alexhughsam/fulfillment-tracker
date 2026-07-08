<script lang="ts">
	import { localDay } from '$lib/types';
	import { buildExport, type ExportProgress } from '$lib/client/exporter';

	function shift(dayStr: string, delta: number): string {
		const d = new Date(`${dayStr}T12:00:00`);
		d.setDate(d.getDate() + delta);
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	}

	const today = localDay();
	let from = $state(shift(today, -29));
	let to = $state(today);
	let progress = $state<ExportProgress | null>(null);
	let error = $state('');
	let building = $state(false);

	function preset(kind: 'month' | 'lastmonth' | '90' | 'year') {
		const now = new Date();
		if (kind === 'month') {
			from = `${today.slice(0, 7)}-01`;
			to = today;
		} else if (kind === 'lastmonth') {
			const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
			const last = new Date(now.getFullYear(), now.getMonth(), 0);
			from = localDay(first);
			to = localDay(last);
		} else if (kind === '90') {
			from = shift(today, -89);
			to = today;
		} else {
			from = `${today.slice(0, 4)}-01-01`;
			to = today;
		}
	}

	async function run() {
		building = true;
		error = '';
		progress = null;
		try {
			const blob = await buildExport(from, to, (p) => (progress = { ...p }));
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = `fulfillment-export_${from}_${to}.zip`;
			document.body.appendChild(a);
			a.click();
			a.remove();
			setTimeout(() => URL.revokeObjectURL(url), 60_000);
		} catch (e) {
			error = e instanceof Error ? e.message : 'export failed';
		}
		building = false;
	}
</script>

<svelte:head><title>Export — Fulfillment</title></svelte:head>

<main>
	<a href="/settings" class="back">‹ Settings</a>
	<h1>Export</h1>
	<p class="hint">
		A ZIP with every day's notes, values, transcripts <em>and the real audio files</em> — ready to
		hand to Claude or any other agent. Your data is never trapped here.
	</p>

	<div class="presets">
		<button class="chip" onclick={() => preset('month')}>This month</button>
		<button class="chip" onclick={() => preset('lastmonth')}>Last month</button>
		<button class="chip" onclick={() => preset('90')}>Last 90 days</button>
		<button class="chip" onclick={() => preset('year')}>This year</button>
	</div>

	<div class="range card">
		<label>From <input type="date" bind:value={from} max={to} /></label>
		<label>To <input type="date" bind:value={to} min={from} max={today} /></label>
	</div>

	<button class="btn" style="width:100%; margin-top:10px" onclick={run} disabled={building} data-testid="export-run">
		{building ? 'Building…' : 'Build export ZIP'}
	</button>

	{#if progress}
		<p class="status" role="status" data-testid="export-status">
			{#if progress.phase === 'data'}Fetching your data…
			{:else if progress.phase === 'audio'}Fetching audio {progress.done + 1}/{progress.total}…
			{:else if progress.phase === 'zip'}Zipping…
			{:else}Done — {progress.total} audio file{progress.total === 1 ? '' : 's'} included.{/if}
		</p>
		{#if progress.failures.length}
			<p class="warn" role="alert">
				{progress.failures.length} file(s) could not be fetched and are noted in the export:
				{progress.failures.join('; ')}. Try again on a better connection.
			</p>
		{/if}
	{/if}
	{#if error}<p class="warn" role="alert">{error}</p>{/if}

	<p class="hint" style="margin-top:12px">
		On iPhone, Safari saves the ZIP to <strong>Files → Downloads</strong>.
	</p>
</main>

<style>
	.back {
		color: var(--accent);
		text-decoration: none;
		font-weight: 600;
		display: inline-block;
		padding: 4px 0;
	}
	.hint {
		font-size: 0.85rem;
		color: var(--ink-3);
		margin: 8px 0 12px;
	}
	.presets {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
		margin-bottom: 10px;
	}
	.chip {
		padding: 9px 12px;
		border-radius: 999px;
		background: var(--surface-2);
		font-size: 0.8rem;
		font-weight: 600;
	}
	.range {
		display: flex;
		gap: 10px;
	}
	.range label {
		flex: 1;
		font-size: 0.75rem;
		color: var(--ink-3);
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.status {
		margin-top: 10px;
		color: var(--ink-2);
		font-size: 0.9rem;
	}
	.warn {
		margin-top: 8px;
		color: var(--danger);
		font-size: 0.85rem;
	}
</style>
