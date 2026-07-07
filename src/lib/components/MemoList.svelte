<script lang="ts">
	import type { MemoInfo } from '$lib/types';
	import { getLocalMemoBlob } from '$lib/client/sync.svelte';

	let {
		memos,
		ondelete
	}: { memos: MemoInfo[]; ondelete?: (id: string) => void } = $props();

	// Memos still waiting to upload play from their local IndexedDB blob.
	let localUrls = $state<Record<string, string>>({});
	$effect(() => {
		for (const m of memos) {
			if (m.local && !localUrls[m.id]) {
				void getLocalMemoBlob(m.id).then((blob) => {
					if (blob) localUrls[m.id] = URL.createObjectURL(blob);
				});
			}
		}
	});

	function time(iso: string): string {
		return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
	}
	function dur(s: number | null): string {
		if (s == null) return '';
		const m = Math.floor(s / 60);
		return ` · ${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
	}
</script>

{#each memos as memo (memo.id)}
	<div class="memo card" data-testid="memo">
		<div class="head">
			<span class="meta">{time(memo.recordedAt)}{dur(memo.durationSeconds)}</span>
			<span class="meta">
				{#if memo.local}
					Saved on phone — uploading…
				{:else if memo.transcriptStatus === 'pending'}
					Transcribing…
				{/if}
			</span>
			{#if ondelete && !memo.local}
				<button
					class="del"
					aria-label="Delete memo"
					onclick={() => {
						if (confirm('Delete this voice memo and its audio? This cannot be undone.'))
							ondelete(memo.id);
					}}>✕</button
				>
			{/if}
		</div>
		<!-- svelte-ignore a11y_media_has_caption -->
		<audio controls preload="metadata" src={memo.local ? localUrls[memo.id] : memo.url}></audio>
		{#if memo.transcript}
			<p class="transcript" data-testid="transcript">{memo.transcript}</p>
		{/if}
	</div>
{/each}

<style>
	.memo {
		margin-bottom: 8px;
		padding: 10px 12px;
	}
	.head {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 6px;
	}
	.meta {
		font-size: 0.75rem;
		color: var(--ink-3);
	}
	.del {
		margin-left: auto;
		color: var(--ink-3);
		font-size: 0.9rem;
		padding: 4px 8px;
	}
	audio {
		width: 100%;
		height: 40px;
	}
	.transcript {
		margin-top: 8px;
		font-size: 0.9rem;
		color: var(--ink-2);
		white-space: pre-wrap;
	}
</style>
