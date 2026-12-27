<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import { said } from '#lib/accounts.js';
	import { api, type Project } from '#lib/api/client.svelte.js';
	import { href, project } from '#lib/project.svelte.js';
	import EraseCard from '#lib/components/settings/EraseCard.svelte';
	import KeysCard from '#lib/components/settings/KeysCard.svelte';
	import ProjectCard from '#lib/components/settings/ProjectCard.svelte';
	import RetentionCard from '#lib/components/settings/RetentionCard.svelte';
	import { refresh } from '#lib/session.js';

	// The project on screen, as its members may change it (spec 028 #14). Every
	// card is here for every role: a viewer sees what the project is set to and
	// one line saying why the buttons are gone, which is spec 007 #12's rule
	// applied to roles rather than to a credential. An owner came here from
	// the Server tab's table, or could have (spec 028 #25): the way back is
	// above the cards, and only for them — a member has no table to go to.

	const id = $derived(project.id);
	const viewer = $derived(project.role === 'viewer');
	const owner = $derived(project.role === 'owner');

	let current = $state.raw<Project | null>(null);
	let failure = $state<string | null>(null);

	$effect(() => {
		const controller = new AbortController();
		void load(id, controller.signal);
		return () => controller.abort();
	});

	async function load(wanted: string | null, signal?: AbortSignal) {
		if (!wanted) return;
		failure = null;
		try {
			const answer = await api.getProject(wanted, signal);
			if (!signal?.aborted) current = answer;
		} catch (cause) {
			if (signal?.aborted) return;
			failure = said(cause, 'Failed to read the project.');
		}
	}

	/**
	 * What a card calls when it changed the row. The project's name rides in
	 * `me.projects`, so a rename has to reach the session as well as this
	 * screen — one call each, in that order, so the sidebar and the cards never
	 * disagree about what the project is called (Decision 15).
	 */
	async function changed() {
		await refresh();
		await load(id);
	}
</script>

{#if !id}
	<!-- An owner whose last project has just been soft-deleted, or a member
	     whose membership was taken away under an open tab: there is no project
	     for this tab to be about, and a spinner would say "wait" forever. -->
	<p class="text-muted max-w-prose text-sm">
		There is no project on screen. An owner can create one on the Server tab, or give you a role
		in one that already exists.
	</p>
{:else if failure}
	<p role="alert" class="text-danger text-sm">{failure}</p>
{:else if current}
	{#if owner}
		<a
			href={href('/settings/server')}
			class="text-muted hover:text-fg pointer-coarse:min-h-11 flex w-fit items-center gap-0.5 text-sm"
		>
			<ChevronLeft class="size-3.5" />
			All projects
		</a>
	{/if}
	<ProjectCard {current} mayRename={owner} onchanged={changed} />
	<RetentionCard {current} readOnly={viewer} onchanged={changed} />
	<KeysCard {current} readOnly={viewer} />
	<EraseCard {current} readOnly={viewer} />
{:else}
	<p class="text-subtle flex items-center gap-2 text-sm">
		<LoaderCircle class="size-4 animate-spin" />
		Reading the project
	</p>
{/if}
