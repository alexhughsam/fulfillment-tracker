<script lang="ts">
	import { onMount } from 'svelte';
	import { localDay, fulfillmentLabel } from '$lib/types';

	const today = localDay();
	let year = $state(Number(today.slice(0, 4)));
	let byDay = $state<Record<string, number>>({});
	let loading = $state(true);
	let scroller = $state<HTMLDivElement | null>(null);

	function iso(d: Date): string {
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	}

	// Monday-start week columns covering the whole year.
	interface Cell {
		day: string;
		inYear: boolean;
		future: boolean;
	}
	let weeks = $derived.by<Cell[][]>(() => {
		const start = new Date(year, 0, 1);
		start.setDate(start.getDate() - ((start.getDay() + 6) % 7)); // back to Monday
		const end = new Date(year, 11, 31);
		const out: Cell[][] = [];
		const cur = new Date(start);
		while (cur <= end) {
			const week: Cell[] = [];
			for (let i = 0; i < 7; i++) {
				const day = iso(cur);
				week.push({
					day,
					inYear: cur.getFullYear() === year,
					future: day > today
				});
				cur.setDate(cur.getDate() + 1);
			}
			// The grid ends at the current week — GitHub-style. Rendering
			// invisible future weeks would leave the default (right-scrolled)
			// view staring at blank space instead of the data.
			if (week.every((c) => c.future)) break;
			out.push(week);
		}
		return out;
	});

	// Month label for a column when it contains the 1st of a month.
	function monthLabel(week: Cell[]): string {
		const first = week.find((c) => c.inYear && c.day.endsWith('-01'));
		if (!first) return '';
		return new Date(`${first.day}T12:00:00`).toLocaleDateString([], { month: 'short' });
	}

	async function load(y: number) {
		loading = true;
		try {
			const res = await fetch(`/api/heatmap?from=${y}-01-01&to=${y}-12-31`);
			if (res.ok) {
				const { days } = await res.json();
				byDay = Object.fromEntries(
					days.map((d: { day: string; fulfillment: number }) => [d.day, d.fulfillment])
				);
			}
		} catch {
			/* offline — show what we have */
		}
		loading = false;
	}

	$effect(() => {
		void load(year);
	});
	onMount(() => {
		// current week in view
		requestAnimationFrame(() => {
			if (scroller) scroller.scrollLeft = scroller.scrollWidth;
		});
	});

	let logged = $derived(Object.keys(byDay).length);
	let avg = $derived(
		logged ? Object.values(byDay).reduce((a, b) => a + b, 0) / logged : null
	);

	const scale = [-2, -1, 0, 1, 2];
	function cls(v: number): string {
		return ['neg2', 'neg1', 'zero', 'pos1', 'pos2'][v + 2];
	}
</script>

<svelte:head><title>Year — Fulfillment</title></svelte:head>

<main>
	<div class="head">
		<h1>{year}</h1>
		<div class="switch">
			<button class="yr" aria-label="Previous year" onclick={() => (year -= 1)}>‹</button>
			<button
				class="yr"
				aria-label="Next year"
				disabled={year >= Number(today.slice(0, 4))}
				onclick={() => (year += 1)}>›</button
			>
		</div>
	</div>

	<div class="hwrap">
		<div class="dows" aria-hidden="true">
			<span></span><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span>
		</div>
		<div class="scroll" bind:this={scroller} data-testid="heatmap">
			<div class="grid-wrap" data-testid="heatmap-grid">
				<div class="months">
					{#each weeks as week, i (i)}
						<span class="mlabel">{monthLabel(week)}</span>
					{/each}
				</div>
				<div class="grid">
					{#each weeks as week, i (i)}
						<div class="col">
							{#each week as cell (cell.day)}
								{#if !cell.inYear || cell.future}
									<span class="cell blank" aria-hidden="true"></span>
								{:else}
									<a
										class="cell {byDay[cell.day] !== undefined ? cls(byDay[cell.day]) : 'empty'}"
										href="/day/{cell.day}"
										data-day={cell.day}
										aria-label="{cell.day}{byDay[cell.day] !== undefined
											? `: ${fulfillmentLabel(byDay[cell.day])}`
											: ': no entry'}"
									></a>
								{/if}
							{/each}
						</div>
					{/each}
				</div>
			</div>
		</div>
	</div>

	<div class="legend" aria-hidden="true">
		<span class="lgroup">
			<span class="ltext">Awful</span>
			{#each scale as v (v)}
				<span class="cell {cls(v)}"></span>
			{/each}
			<span class="ltext">Great</span>
		</span>
		<span class="lgroup">
			<span class="cell empty"></span>
			<span class="ltext">No entry</span>
		</span>
	</div>

	{#if !loading}
		<p class="stats" data-testid="year-stats">
			{#if logged}
				{logged} day{logged === 1 ? '' : 's'} logged · average {avg! >= 0 ? '+' : ''}{avg!.toFixed(1)}
			{:else}
				Nothing logged in {year} yet.
			{/if}
		</p>
	{/if}
</main>

<style>
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 10px;
	}
	.switch {
		display: flex;
		gap: 6px;
	}
	.yr {
		width: 42px;
		height: 42px;
		border-radius: 10px;
		background: var(--surface-2);
		font-size: 1.2rem;
		font-weight: 700;
	}
	.yr:disabled {
		opacity: 0.35;
	}

	.hwrap {
		display: flex;
	}
	.scroll {
		overflow-x: auto;
		padding-bottom: 6px;
		-webkit-overflow-scrolling: touch;
		flex: 1;
	}
	.grid-wrap {
		width: max-content;
	}
	.months {
		display: flex;
		margin-bottom: 4px;
		height: 14px;
	}
	.mlabel {
		width: 14px;
		flex-shrink: 0;
		font-size: 0.65rem;
		color: var(--ink-3);
		overflow: visible;
		white-space: nowrap;
	}
	.dows {
		display: grid;
		grid-template-rows: repeat(7, 12px);
		gap: 2px;
		width: 34px;
		flex-shrink: 0;
		font-size: 0.6rem;
		color: var(--ink-3);
		margin-top: 18px; /* aligns with the grid below the month labels */
	}
	.dows span {
		line-height: 12px;
	}
	.grid {
		display: flex;
		gap: 2px;
	}
	.col {
		display: grid;
		grid-template-rows: repeat(7, 12px);
		gap: 2px;
		width: 12px;
	}
	.cell {
		width: 12px;
		height: 12px;
		border-radius: 3px;
		display: inline-block;
	}
	.blank {
		background: transparent;
	}
	.empty {
		/* hollow, not filled — a "meh day" (solid gray) can never be confused
		   with "didn't log" at a glance; faint so unlogged space recedes */
		background: transparent;
		box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--ink-3) 28%, transparent);
	}
	.neg2 { background: var(--f-neg2); }
	.neg1 { background: var(--f-neg1); }
	.zero { background: var(--f-zero); }
	.pos1 { background: var(--f-pos1); }
	.pos2 { background: var(--f-pos2); }

	.legend {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-top: 12px;
	}
	.lgroup {
		display: inline-flex;
		align-items: center;
		gap: 3px;
	}
	.ltext {
		font-size: 0.7rem;
		color: var(--ink-3);
		margin: 0 3px;
	}
	.stats {
		margin-top: 14px;
		color: var(--ink-2);
		font-size: 0.9rem;
	}
</style>
