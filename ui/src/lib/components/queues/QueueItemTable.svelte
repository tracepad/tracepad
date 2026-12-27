<script lang="ts">
	import ListX from '@lucide/svelte/icons/list-x';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import type { AnnotationItem } from '#lib/api/client.svelte.js';
	import Button from '#lib/components/Button.svelte';
	import { timestamp } from '#lib/format.js';
	import { finisher } from '#lib/queues.js';
	import { modified, selecting } from '#lib/peek.js';
	import { Fold } from '#lib/fold.svelte.js';
	import { project } from '#lib/project.svelte.js';
	import Folded from '../Folded.svelte';

	// A queue's items in `seq` order (spec 024 #11): what is done, by whom,
	// what was skipped and why. The row opens the trace it points at, because
	// that is what the item *is* — a pointer — and the two verbs on it are the
	// manager's: put it back in the queue, or take it out.

	let {
		rows,
		onopen,
		href,
		selectedID = null,
		onreopen,
		onremove,
		busyID = null
	}: {
		rows: AnnotationItem[];
		/** An unmodified left click opens the peek panel (spec 008 #3). */
		onopen: (id: string) => void;
		/** Where the row's link leads; caller-supplied so it carries the filters. */
		href: (id: string) => string;
		selectedID?: string | null;
		onreopen: (item: AnnotationItem) => void;
		onremove: (item: AnnotationItem) => void;
		/** The row a write is in flight for, so its buttons say so. */
		busyID?: string | null;
	} = $props();

	/** The row opens the panel; its cells stay selectable text (spec 008 #15). */
	function open(event: MouseEvent, id: string) {
		if (modified(event)) return;
		event.preventDefault();
		if (selecting(event)) return;
		(event.currentTarget as HTMLElement).querySelector('a')?.focus();
		onopen(id);
	}

	const chip = (status: string) =>
		({
			completed: 'text-ok bg-ok-soft',
			skipped: 'text-warn bg-raised',
			pending: 'text-muted bg-raised'
		})[status] ?? 'text-muted bg-raised';

	const cell = 'truncate px-3 py-1.5';

	// In a box narrower than the table the row is the target, its status and
	// the two verbs, which keep their names for a screen reader and lose them
	// on the screen; the number, who, when and why fold under the target
	// (spec 006 #18, #22). The number is the unfolded table's width and
	// its `min-width`; the layout is fixed, so the columns take what they are given.
	const fold = new Fold(768);
	const narrow = $derived(fold.narrow);
</script>

<div bind:contentRect={fold.rect} class="min-h-0 flex-1 overflow-auto">
	<table
		class="w-full table-fixed border-collapse text-left"
		style:min-width={fold.min}
	>
		<thead class="bg-canvas text-subtle sticky top-0 z-10 text-xs whitespace-nowrap">
			<tr class="border-border border-b">
				{#if !narrow}
					<th scope="col" class="w-14 px-3 py-2 text-right font-medium">#</th>
				{/if}
				<th scope="col" class="px-3 py-2 font-medium">Target</th>
				<th scope="col" class="w-28 px-3 py-2 font-medium">Status</th>
				{#if !narrow}
					<th scope="col" class="w-32 px-3 py-2 font-medium">By</th>
					<th scope="col" class="w-44 px-3 py-2 font-medium">When</th>
					<th scope="col" class="px-3 py-2 font-medium">Skip reason</th>
				{/if}
				<th scope="col" class={['px-3 py-2', narrow ? 'w-34' : 'w-40']}>
					<span class="sr-only">Actions</span>
				</th>
			</tr>
		</thead>
		<tbody>
			{#each rows as row (row.id)}
				{@const lit = row.id === selectedID}
				{@const by = finisher(row)}
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
				<tr
					onclick={(event) => open(event, row.id)}
					class={[
						'border-border hover:bg-raised cursor-pointer border-b transition-colors duration-100',
						lit && 'bg-accent-soft'
					]}
				>
					{#if !narrow}
						<td class="text-muted px-3 py-1.5 text-right tabular-nums">{row.seq}</td>
					{/if}
					<td class="{cell} font-mono text-xs">
						<a href={href(row.id)} aria-current={lit ? 'true' : undefined} title={row.trace_id}>
							{row.trace_id.slice(0, 12)}…{#if row.observation_id}<span class="text-subtle"
									>/{row.observation_id.slice(0, 8)}…</span
								>{/if}
						</a>
						{#if narrow}
							<div class="text-muted font-sans whitespace-normal">
								<Folded
									values={[
										`#${row.seq}`,
										by && (by.gone ? `${by.text} (${by.title})` : by.text),
										row.completed_at && timestamp(row.completed_at)
									]}
								/>
							</div>
							<!-- The reason is the why, so it gets a line of its own rather
							     than the end of one that is cut first. -->
							{#if row.skip_reason}
								<div
									class="text-muted line-clamp-2 font-sans whitespace-normal"
									title={row.skip_reason}
								>
									{row.skip_reason}
								</div>
							{/if}
						{/if}
					</td>
					<td class="px-3 py-1.5">
						<span class="rounded-md px-1.5 py-0.5 text-xs {chip(row.status)}">{row.status}</span>
					</td>
					{#if !narrow}
						<td class={[cell, by?.gone ? 'text-subtle' : 'text-muted']} title={by?.title}>
							{by?.text ?? '—'}
						</td>
						<td class="text-muted px-3 py-1.5 font-mono text-xs whitespace-nowrap tabular-nums">
							{row.completed_at ? timestamp(row.completed_at) : '—'}
						</td>
						<td class="text-muted {cell}" title={row.skip_reason ?? undefined}>
							{row.skip_reason ?? '—'}
						</td>
					{/if}
					<td class="px-3 py-1.5">
						<!-- The verbs stop the click here: the row opens the trace,
						     and a Remove that also opened a panel over the item it
						     just deleted would be two answers to one press. -->
						<div class="flex justify-end gap-1.5">
							{#if row.status !== 'pending'}
								<Button
									variant="ghost"
									busy={busyID === row.id}
									aria-label={narrow ? 'Reopen' : undefined}
									title={narrow ? 'Reopen' : undefined}
									onclick={(event) => (event.stopPropagation(), onreopen(row))}
								>
									{#if narrow}<RotateCcw class="size-4" />{:else}Reopen{/if}
								</Button>
							{/if}
							<!-- Working an item is a viewer's job and taking it off
							     the list is not: removing one is queue management,
							     which is an editor's (spec 028 #15). -->
							{#if project.editor}
								<Button
									variant="ghost"
									busy={busyID === row.id}
									aria-label={narrow ? 'Remove' : undefined}
									title={narrow ? 'Remove' : undefined}
									onclick={(event) => (event.stopPropagation(), onremove(row))}
								>
									{#if narrow}<ListX class="size-4" />{:else}Remove{/if}
								</Button>
							{/if}
						</div>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>
