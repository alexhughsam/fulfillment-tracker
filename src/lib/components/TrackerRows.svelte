<script lang="ts">
	import type { Tracker } from '$lib/types';

	let {
		trackers,
		values,
		onchange
	}: {
		trackers: Tracker[];
		values: Record<string, number | null>;
		onchange: (trackerId: string, value: number | null) => void;
	} = $props();

	function toggle(t: Tracker, v: number) {
		onchange(t.id, values[t.id] === v ? null : v);
	}
</script>

{#each trackers as t (t.id)}
	<div class="tracker card" data-testid="tracker-{t.name}">
		<span class="name">{t.name}</span>
		{#if t.type === 'yesno'}
			<div class="opts">
				<button
					class="opt"
					class:on={values[t.id] === 1}
					aria-pressed={values[t.id] === 1}
					onclick={() => toggle(t, 1)}>Yes</button
				>
				<button
					class="opt"
					class:no={values[t.id] === 0}
					aria-pressed={values[t.id] === 0}
					onclick={() => toggle(t, 0)}>No</button
				>
			</div>
		{:else if t.type === 'scale'}
			<div class="opts">
				{#each [1, 2, 3, 4, 5] as v (v)}
					<button
						class="opt sq"
						class:on={values[t.id] === v}
						aria-pressed={values[t.id] === v}
						onclick={() => toggle(t, v)}>{v}</button
					>
				{/each}
			</div>
		{:else}
			<input
				class="num"
				type="number"
				inputmode="decimal"
				value={values[t.id] ?? ''}
				aria-label={t.name}
				onchange={(e) => {
					const raw = e.currentTarget.value.trim();
					onchange(t.id, raw === '' ? null : Number(raw));
				}}
			/>
		{/if}
	</div>
{/each}

<style>
	.tracker {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 10px 12px;
		margin-bottom: 8px;
	}
	.name {
		font-weight: 600;
		font-size: 0.95rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.opts {
		display: flex;
		gap: 5px;
		flex-shrink: 0;
	}
	.opt {
		min-width: 46px;
		min-height: 42px;
		padding: 0 10px;
		border-radius: 10px;
		background: var(--surface-2);
		color: var(--ink-2);
		font-weight: 600;
	}
	.opt.sq {
		min-width: 42px;
		padding: 0;
	}
	.opt.on {
		background: var(--accent);
		color: #fff;
	}
	.opt.no {
		background: var(--f-zero);
		color: var(--f-zero-ink);
	}
	.num {
		width: 90px;
		text-align: center;
		padding: 9px;
	}
</style>
