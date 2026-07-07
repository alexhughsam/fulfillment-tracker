<script lang="ts">
	let password = $state('');
	let error = $state('');
	let busy = $state(false);

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = '';
		try {
			const res = await fetch('/api/login', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ password })
			});
			if (res.ok) {
				location.href = '/';
				return;
			}
			error = res.status === 401 ? 'Wrong password' : `Login failed (${res.status})`;
		} catch {
			error = 'Network problem — try again';
		}
		busy = false;
	}
</script>

<svelte:head><title>Fulfillment — Log in</title></svelte:head>

<main class="wrap">
	<img src="/icons/icon-192.png" alt="" width="72" height="72" style="border-radius: 18px" />
	<h1>Fulfillment</h1>
	<form onsubmit={submit}>
		<input
			type="password"
			placeholder="Password"
			autocomplete="current-password"
			bind:value={password}
			aria-label="Password"
		/>
		<button class="btn" disabled={busy || !password} style="width: 100%">
			{busy ? 'Logging in…' : 'Log in'}
		</button>
		{#if error}<p class="err" role="alert">{error}</p>{/if}
	</form>
</main>

<style>
	.wrap {
		min-height: 80svh;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 16px;
	}
	form {
		width: 100%;
		max-width: 320px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.err {
		color: var(--danger);
		text-align: center;
		font-size: 0.9rem;
	}
</style>
