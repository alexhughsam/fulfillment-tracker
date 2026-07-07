<script lang="ts">
	import { page } from '$app/state';
	import DayEditor from '$lib/components/DayEditor.svelte';

	let day = $derived(page.params.date!);
	let title = $derived(
		new Date(`${day}T12:00:00`).toLocaleDateString([], {
			weekday: 'long',
			year: 'numeric',
			month: 'long',
			day: 'numeric'
		})
	);
</script>

<svelte:head><title>{day} — Fulfillment</title></svelte:head>

<main>
	<a href="/calendar" class="back">‹ Year</a>
	<h1>{title}</h1>
	{#key day}
		<DayEditor {day} />
	{/key}
</main>

<style>
	.back {
		color: var(--accent);
		text-decoration: none;
		font-weight: 600;
		display: inline-block;
		padding: 4px 0;
	}
</style>
