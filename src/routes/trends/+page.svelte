<script lang="ts">
	import { localDay, fulfillmentLabel } from '$lib/types';

	interface ExportPayload {
		days: Array<{ day: string; fulfillment: number | null; note: string }>;
		trackers: Array<{ id: string; name: string; type: string; archivedAt: string | null }>;
		values: Array<{ day: string; trackerId: string; value: number | null }>;
		memos: Array<{ day: string; transcript: string | null; recordedAt: string }>;
	}

	const ranges = [
		{ key: 'week', label: 'Week', days: 7 },
		{ key: 'month', label: 'Month', days: 30 },
		{ key: 'quarter', label: 'Quarter', days: 90 },
		{ key: 'year', label: 'Year', days: 365 }
	];
	let range = $state(ranges[1]);
	let data = $state<ExportPayload | null>(null);
	let loading = $state(true);

	function shift(dayStr: string, delta: number): string {
		const d = new Date(`${dayStr}T12:00:00`);
		d.setDate(d.getDate() + delta);
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	}

	let to = localDay();
	let from = $derived(shift(to, -(range.days - 1)));

	$effect(() => {
		loading = true;
		const f = from;
		fetch(`/api/export?from=${f}&to=${to}`)
			.then((r) => (r.ok ? r.json() : null))
			.then((d) => {
				if (f === from) {
					data = d;
					loading = false;
				}
			})
			.catch(() => (loading = false));
	});

	let logged = $derived((data?.days ?? []).filter((d) => d.fulfillment !== null));
	let avg = $derived(
		logged.length ? logged.reduce((a, d) => a + d.fulfillment!, 0) / logged.length : null
	);
	let best = $derived(
		logged.length ? logged.reduce((a, d) => (d.fulfillment! > a.fulfillment! ? d : a)) : null
	);
	let worst = $derived(
		logged.length ? logged.reduce((a, d) => (d.fulfillment! < a.fulfillment! ? d : a)) : null
	);

	// chart geometry: x = day offset in range, y = fulfillment -2..+2
	const W = 360;
	const H = 150;
	const PAD = { l: 22, r: 8, t: 8, b: 8 };
	function x(day: string): number {
		const idx = (new Date(`${day}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / 86400000;
		return PAD.l + (idx / Math.max(range.days - 1, 1)) * (W - PAD.l - PAD.r);
	}
	function y(v: number): number {
		return PAD.t + ((2 - v) / 4) * (H - PAD.t - PAD.b);
	}
	let path = $derived(
		logged.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(d.day).toFixed(1)},${y(d.fulfillment!).toFixed(1)}`).join(' ')
	);

	interface TrackerStat {
		name: string;
		text: string;
		count: number;
	}
	let trackerStats = $derived.by<TrackerStat[]>(() => {
		if (!data) return [];
		return data.trackers
			.filter((t) => !t.archivedAt)
			.map((t) => {
				const vals = data!.values.filter((v) => v.trackerId === t.id && v.value !== null);
				if (!vals.length) return { name: t.name, text: '—', count: 0 };
				if (t.type === 'yesno') {
					const yes = vals.filter((v) => v.value === 1).length;
					return { name: t.name, text: `${Math.round((yes / vals.length) * 100)}% yes`, count: vals.length };
				}
				const mean = vals.reduce((a, v) => a + v.value!, 0) / vals.length;
				return {
					name: t.name,
					text: t.type === 'scale' ? `${mean.toFixed(1)} / 5 avg` : `${mean.toFixed(1)} avg`,
					count: vals.length
				};
			});
	});

	interface Words {
		day: string;
		note: string;
		transcripts: string[];
	}
	let words = $derived.by<Words[]>(() => {
		if (!data) return [];
		const map = new Map<string, Words>();
		for (const d of data.days) {
			if (d.note.trim()) map.set(d.day, { day: d.day, note: d.note, transcripts: [] });
		}
		for (const m of data.memos) {
			if (!m.transcript?.trim()) continue;
			const w = map.get(m.day) ?? { day: m.day, note: '', transcripts: [] };
			w.transcripts.push(m.transcript);
			map.set(m.day, w);
		}
		return [...map.values()].sort((a, b) => b.day.localeCompare(a.day));
	});

	function pretty(day: string): string {
		return new Date(`${day}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' });
	}
	function fmt(v: number): string {
		return `${v >= 0 ? '+' : ''}${v.toFixed(1)}`;
	}
</script>

<svelte:head><title>Trends — Fulfillment</title></svelte:head>

<main>
	<h1>Trends</h1>

	<div class="seg" role="tablist" aria-label="Range">
		{#each ranges as r (r.key)}
			<button role="tab" aria-selected={range.key === r.key} class:on={range.key === r.key} onclick={() => (range = r)}>
				{r.label}
			</button>
		{/each}
	</div>

	{#if loading && !data}
		<p class="muted">Loading…</p>
	{:else if !logged.length}
		<p class="muted" data-testid="trends-empty">No fulfillment logged between {from} and {to} yet.</p>
	{:else}
		<div class="tiles">
			<div class="tile card">
				<span class="v" data-testid="avg">{fmt(avg!)}</span><span class="k">average</span>
			</div>
			<div class="tile card">
				<span class="v">{logged.length}</span><span class="k">days logged</span>
			</div>
			<a class="tile card" href="/day/{best!.day}">
				<span class="v good">{best!.fulfillment! > 0 ? '+' : ''}{best!.fulfillment}</span>
				<span class="k">best · {pretty(best!.day)}</span>
			</a>
			<a class="tile card" href="/day/{worst!.day}">
				<span class="v bad">{worst!.fulfillment! > 0 ? '+' : ''}{worst!.fulfillment}</span>
				<span class="k">worst · {pretty(worst!.day)}</span>
			</a>
		</div>

		<div class="card" style="margin-top: 10px; padding: 10px 6px 6px">
			<svg viewBox="0 0 {W} {H}" width="100%" role="img" aria-label="Fulfillment over time">
				{#each [-2, -1, 0, 1, 2] as g (g)}
					<line x1={PAD.l} x2={W - PAD.r} y1={y(g)} y2={y(g)} class="grid" class:zero={g === 0} />
					<text x={PAD.l - 5} y={y(g) + 3} class="tick">{g > 0 ? `+${g}` : g}</text>
				{/each}
				{#if logged.length > 1}
					<path d={path} class="line" />
				{/if}
				{#each logged as d (d.day)}
					<a href="/day/{d.day}">
						<circle cx={x(d.day)} cy={y(d.fulfillment!)} r="6" class="dothit" />
						<circle cx={x(d.day)} cy={y(d.fulfillment!)} r={range.days > 100 ? 1.6 : 3} class="dot">
							<title>{d.day}: {fulfillmentLabel(d.fulfillment!)}</title>
						</circle>
					</a>
				{/each}
			</svg>
		</div>

		{#if trackerStats.length}
			<h2>Trackers</h2>
			{#each trackerStats as t (t.name)}
				<div class="trow card">
					<span class="tname">{t.name}</span>
					<span class="tstat">{t.text}</span>
					<span class="tcount">{t.count ? `${t.count}d` : ''}</span>
				</div>
			{/each}
		{/if}

		{#if words.length}
			<h2>In your words</h2>
			{#each words as w (w.day)}
				<a class="wcard card" href="/day/{w.day}">
					<span class="wday">{pretty(w.day)}</span>
					{#if w.note}<p class="wtext">{w.note}</p>{/if}
					{#each w.transcripts as t, i (i)}
						<p class="wtext memo">🎙 {t}</p>
					{/each}
				</a>
			{/each}
		{/if}
	{/if}
</main>

<style>
	.seg {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 4px;
		background: var(--surface-2);
		border-radius: 12px;
		padding: 4px;
		margin-bottom: 12px;
	}
	.seg button {
		padding: 9px 0;
		border-radius: 9px;
		font-weight: 600;
		font-size: 0.85rem;
		color: var(--ink-2);
	}
	.seg button.on {
		background: var(--surface);
		color: var(--ink);
		box-shadow: 0 1px 3px rgb(0 0 0 / 0.12);
	}
	.muted {
		color: var(--ink-3);
		padding: 20px 0;
	}
	.tiles {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
	}
	.tile {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 12px;
		text-decoration: none;
		color: inherit;
	}
	.tile .v {
		font-size: 1.5rem;
		font-weight: 700;
	}
	.tile .k {
		font-size: 0.75rem;
		color: var(--ink-3);
	}
	.good { color: var(--f-pos2); }
	.bad { color: var(--f-neg2); }

	svg .grid {
		stroke: var(--hairline);
		stroke-width: 1;
	}
	svg .grid.zero {
		stroke: var(--ink-3);
		stroke-dasharray: 3 3;
	}
	svg .tick {
		font-size: 8px;
		fill: var(--ink-3);
		text-anchor: end;
	}
	svg .line {
		fill: none;
		stroke: var(--accent);
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	svg .dot {
		fill: var(--accent);
	}
	svg .dothit {
		fill: transparent;
	}

	.trow {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 12px;
		margin-bottom: 6px;
	}
	.tname {
		font-weight: 600;
		flex: 1;
	}
	.tstat {
		color: var(--ink-2);
	}
	.tcount {
		color: var(--ink-3);
		font-size: 0.75rem;
		min-width: 26px;
		text-align: right;
	}
	.wcard {
		display: block;
		margin-bottom: 8px;
		text-decoration: none;
		color: inherit;
	}
	.wday {
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--ink-3);
	}
	.wtext {
		margin-top: 4px;
		font-size: 0.9rem;
		color: var(--ink-2);
		white-space: pre-wrap;
	}
	.wtext.memo {
		color: var(--ink-2);
	}
</style>
