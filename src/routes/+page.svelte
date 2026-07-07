<script lang="ts">
	import { localDay } from '$lib/types';
	import DayEditor from '$lib/components/DayEditor.svelte';

	// Re-evaluate "today" whenever the app comes back to the foreground —
	// a PWA left open overnight must roll over to the new day.
	let day = $state(localDay());
	$effect(() => {
		const onVisible = () => {
			if (document.visibilityState === 'visible') day = localDay();
		};
		document.addEventListener('visibilitychange', onVisible);
		return () => document.removeEventListener('visibilitychange', onVisible);
	});

	const title = new Date().toLocaleDateString([], {
		weekday: 'long',
		month: 'long',
		day: 'numeric'
	});
</script>

<svelte:head><title>Today — Fulfillment</title></svelte:head>

<main>
	<h1>{title}</h1>
	{#key day}
		<DayEditor {day} />
	{/key}
</main>
