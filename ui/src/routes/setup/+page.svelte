<script lang="ts">
	import { goto } from '$app/navigation';
	import { PASSWORD_HINT, passwordProblem, said } from '#lib/accounts.js';
	import { api } from '#lib/api/client.svelte.js';
	import { auth } from '#lib/auth.svelte.js';
	import AuthScreen from '#lib/components/auth/AuthScreen.svelte';
	import Explanation from '#lib/components/auth/Explanation.svelte';
	import Field from '#lib/components/auth/Field.svelte';
	import { bareTarget } from '#lib/project.svelte.js';
	import { begin } from '#lib/session.js';

	// The first owner (spec 028 #9). The server prints this link at every start
	// while nobody can sign in, and the token rides in the fragment — which a
	// browser never puts on the wire, so a link pasted into a terminal or a chat
	// does not leave the secret in a log on the way.

	// Read before the router touches the address bar, and taken back out of it
	// as soon as the router exists (spec 006 #8).
	const token = auth.tokenFromFragment();
	let name = $state('');
	let email = $state('');
	let password = $state('');
	let again = $state('');
	let busy = $state(false);
	let error = $state<string | null>(null);
	/** Null while the server has not said whether it still needs an owner. */
	let required = $state.raw<boolean | null>(null);
	/**
	 * False when the server runs with `TRACEPAD_SETUP=off` (Decision 32): no
	 * link exists, and the first owner comes from the admin token instead.
	 */
	let enabled = $state.raw(true);
	/**
	 * True when no link this start printed still works — past its 24 hours,
	 * or never minted because an owner could sign in at the start — so the
	 * form would only be refused (Decision 32).
	 */
	let expired = $state.raw(false);

	$effect(() => {
		auth.stripFragment();
	});

	$effect(() => {
		api
			.getSetup()
			.then((answer) => {
				required = answer.required;
				enabled = answer.enabled;
				expired = answer.expired;
			})
			.catch(() => (required = null));
	});

	async function submit() {
		if (busy || !token) return;
		const problem = passwordProblem(password, again);
		if (problem) {
			error = problem;
			return;
		}
		busy = true;
		error = null;
		try {
			await api.setup({ token, email: email.trim(), password, name: name.trim() });
			await begin();
			await goto(bareTarget('/dashboard'), { replace: true });
		} catch (cause) {
			error = said(cause, 'Something went wrong setting this server up.');
		} finally {
			busy = false;
		}
	}
</script>

{#if required === false || !enabled || expired || !token}
	<Explanation title="Set up">
		{#if !enabled && required !== false}
			Setup is turned off on this server (<code>TRACEPAD_SETUP=off</code>). Its first owner is
			created with the admin token —
			<code
				>TRACEPAD_API_KEY=&lt;the admin token&gt; tracepad accounts create &lt;email&gt; --owner</code
			>
			— and the invitation link that prints sets the password.
		{:else if expired && required !== false}
			No setup link from this start of the server works any more: a link lasts 24 hours after it is
			printed, and none is printed when an owner could already sign in at the start. Restart the
			server to have it print a new one.
		{:else if token || !enabled}
			This server already has an owner, so there is nothing to set up.
		{:else}
			This link carries no setup token. The server prints a complete one at every start until it
			has an owner.
		{/if}
	</Explanation>
{:else}
	<AuthScreen
		title="Set up"
		intro="Create the first owner of this server. An owner has every project and manages the accounts."
		submitLabel="Create the owner"
		{busy}
		{error}
		disabled={!email.trim() || !password || !again}
		onsubmit={submit}
	>
		<Field
			label="Display name"
			bind:value={name}
			placeholder="optional"
			autocomplete="name"
			maxlength={200}
		/>
		<Field label="Email" type="email" bind:value={email} autocomplete="username" />
		<Field
			label="Password"
			type="password"
			bind:value={password}
			autocomplete="new-password"
			hint={PASSWORD_HINT}
		/>
		<Field
			label="Password again"
			type="password"
			bind:value={again}
			autocomplete="new-password"
		/>
	</AuthScreen>
{/if}
