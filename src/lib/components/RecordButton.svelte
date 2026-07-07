<script lang="ts">
	import { recState, startRecording, stopRecording, discardRecording } from '$lib/client/recorder.svelte';

	let { day }: { day: string } = $props();

	function fmt(s: number): string {
		return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
	}
</script>

<div class="rec card">
	{#if recState.recording}
		<div class="live">
			<span class="dot" aria-hidden="true"></span>
			<span class="time" data-testid="rec-elapsed">{fmt(recState.elapsed)}</span>
		</div>
		<div class="actions">
			<button class="btn ghost" data-testid="rec-discard" onclick={discardRecording}>Discard</button>
			<button class="btn stop" data-testid="rec-stop" onclick={stopRecording}>
				<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>
				Done
			</button>
		</div>
	{:else}
		<button class="mic" data-testid="rec-start" onclick={() => startRecording(day)} aria-label="Record a voice memo">
			<svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor" aria-hidden="true">
				<path d="M12 15a3.5 3.5 0 003.5-3.5v-5a3.5 3.5 0 00-7 0v5A3.5 3.5 0 0012 15z" />
				<path d="M6 11.5a6 6 0 0012 0h-1.8a4.2 4.2 0 01-8.4 0H6z" />
				<rect x="11.1" y="17" width="1.8" height="3.5" rx="0.9" />
			</svg>
			<span>Talk about your day</span>
		</button>
	{/if}
	{#if recState.error}
		<p class="err" role="alert">{recState.error}</p>
	{/if}
</div>

<style>
	.rec {
		padding: 10px;
	}
	.mic {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 10px;
		min-height: 60px;
		border-radius: 12px;
		background: var(--accent);
		color: #fff;
		font-weight: 700;
		font-size: 1rem;
	}
	.mic:active {
		transform: scale(0.98);
	}
	.live {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 10px;
		padding: 8px 0 12px;
	}
	.dot {
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--danger);
		animation: pulse 1.2s infinite;
	}
	@keyframes pulse {
		50% {
			opacity: 0.3;
		}
	}
	.time {
		font-variant-numeric: tabular-nums;
		font-size: 1.5rem;
		font-weight: 700;
	}
	.actions {
		display: flex;
		gap: 8px;
	}
	.actions .btn {
		flex: 1;
	}
	.stop {
		background: var(--danger);
	}
	.err {
		color: var(--danger);
		font-size: 0.85rem;
		margin-top: 8px;
		text-align: center;
	}
</style>
