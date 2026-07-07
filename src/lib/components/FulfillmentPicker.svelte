<script lang="ts">
	import { fulfillmentLabel } from '$lib/types';

	let {
		value,
		onchange
	}: { value: number | null; onchange: (v: number | null) => void } = $props();

	const options = [-2, -1, 0, 1, 2];
</script>

<div class="row" role="radiogroup" aria-label="Fulfillment">
	{#each options as v (v)}
		<button
			class="cell f{v}"
			role="radio"
			aria-checked={value === v}
			class:selected={value === v}
			data-testid="fulfillment-{v}"
			onclick={() => onchange(value === v ? null : v)}
		>
			<span class="num">{v > 0 ? `+${v}` : v}</span>
			<span class="label">{fulfillmentLabel(v)}</span>
		</button>
	{/each}
</div>

<style>
	.row {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		gap: 6px;
	}
	.cell {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		min-height: 64px;
		border-radius: 12px;
		background: var(--surface-2);
		color: var(--ink-2);
		border: 2px solid transparent;
		transition: transform 0.08s ease;
	}
	.cell:active {
		transform: scale(0.94);
	}
	.num {
		font-size: 1.15rem;
		font-weight: 700;
	}
	.label {
		font-size: 0.62rem;
		font-weight: 600;
	}
	.selected.f-2 { background: var(--f-neg2); color: var(--f-neg2-ink); }
	.selected.f-1 { background: var(--f-neg1); color: var(--f-neg1-ink); }
	.selected.f0 { background: var(--f-zero); color: var(--f-zero-ink); }
	.selected.f1 { background: var(--f-pos1); color: var(--f-pos1-ink); }
	.selected.f2 { background: var(--f-pos2); color: var(--f-pos2-ink); }
	.selected {
		border-color: var(--ink);
	}
</style>
