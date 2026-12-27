import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LabelControl from './LabelControl.svelte';

// The label control's one rule (spec 021 #6): a label that points at another
// version is a deploy and asks first, naming the move; a label that points
// nowhere is a note and lands straight away. A removal asks too — what is
// fetching the prompt by that label stops resolving.

const putPromptLabel = vi.fn(async () => ({ label: 'production', version: 7 }));
const deletePromptLabel = vi.fn(async () => ({ label: 'production', version: 7 }));

vi.mock('#lib/api/client.svelte.js', () => ({
	ApiError: class extends Error {},
	api: {
		putPromptLabel: (...args: unknown[]) => putPromptLabel(...(args as [])),
		deletePromptLabel: (...args: unknown[]) => deletePromptLabel(...(args as []))
	}
}));

/** The role in the project on screen, which is what gates every write (#15). */
const here = { editor: true };
vi.mock('#lib/project.svelte.js', () => ({
	project: {
		get editor() {
			return here.editor;
		}
	}
}));

const onchanged = vi.fn();

function control(
	props: {
		labels?: string[];
		named?: Record<string, number> | null;
		version?: number;
	} = {}
) {
	render(LabelControl, {
		name: 'support',
		version: props.version ?? 7,
		labels: props.labels ?? [],
		named: props.named === undefined ? {} : props.named,
		onchanged
	} as never);
}

async function type(label: string) {
	await userEvent.click(screen.getByRole('button', { name: /Add label/ }));
	await userEvent.type(screen.getByLabelText('Label to add'), label);
	await userEvent.click(screen.getByRole('button', { name: 'Add' }));
}

const dialog = () => screen.queryByRole('alertdialog');

beforeEach(() => {
	here.editor = true;
	putPromptLabel.mockClear();
	deletePromptLabel.mockClear();
	onchanged.mockClear();
	// A dialog that was open when the last test ended leaves the body inert;
	// the next test's render is a fresh document as far as it is concerned.
	document.body.style.pointerEvents = '';
});

describe('attaching a label', () => {
	it('is immediate when the label points nowhere', async () => {
		control({ named: { staging: 3 } });
		await type('canary');

		expect(dialog()).toBeNull();
		expect(putPromptLabel).toHaveBeenCalledWith('support', 'canary', 7);
		expect(onchanged).toHaveBeenCalled();
	});

	it('asks first when the label is on another version, and names the move', async () => {
		control({ named: { production: 6 } });
		await type('production');

		expect(putPromptLabel).not.toHaveBeenCalled();
		expect(dialog()).not.toBeNull();
		// The sentence a rollback reads before confirming.
		expect(screen.getByText(/production: v6 → v7/)).toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'Move production here' }));
		expect(putPromptLabel).toHaveBeenCalledWith('support', 'production', 7);
		expect(onchanged).toHaveBeenCalled();
	});

	it('does nothing when the label is already on this version', async () => {
		control({ labels: ['production'], named: { production: 7 } });
		await type('production');

		expect(dialog()).toBeNull();
		expect(putPromptLabel).not.toHaveBeenCalled();
	});

	// `toString`, `constructor` and `valueOf` are label names the server takes
	// — the grammar is letters, digits, dot, dash and underscore — and a plain
	// `named[label]` finds them on `Object.prototype`. That read as a label
	// already pointing somewhere, and offered to move a function (found in
	// review of PR #40).
	it.each(['toString', 'constructor', 'valueOf', 'hasOwnProperty'])(
		'treats %s as the new label it is',
		async (label) => {
			control({ named: { production: 6 } });
			await type(label);

			expect(dialog()).toBeNull();
			expect(putPromptLabel).toHaveBeenCalledWith('support', label, 7);
		}
	);
});

// Spec 021 #15. An empty map is what a name with no labels looks like *and*
// what a read that has not happened looks like; reading the second as the
// first turned a *move* into an immediate `PUT` with no dialog at all — on a
// page whose version view is still drawn from a prompt fetch that succeeded,
// so nothing on screen says the labels are unknown.
describe('a label map that has not loaded', () => {
	it('writes nothing and says why', async () => {
		control({ labels: ['production'], named: null });

		const add = screen.getByRole('button', { name: /Add label/ });
		expect(add).toBeDisabled();
		expect(add).toHaveAttribute('title', expect.stringContaining('have not loaded'));

		const remove = screen.getByRole('button', { name: 'Remove production' });
		expect(remove).toBeDisabled();
		expect(remove).toHaveAttribute('title', expect.stringContaining('have not loaded'));

		await userEvent.click(add);
		expect(screen.queryByLabelText('Label to add')).toBeNull();
		expect(putPromptLabel).not.toHaveBeenCalled();
		expect(deletePromptLabel).not.toHaveBeenCalled();
	});

	// "Loaded" is "a response arrived", never "the map has something in it":
	// a name with no labels is a perfectly ordinary name to add one to.
	it('opens up for a name that really has no labels', async () => {
		control({ named: {} });

		expect(screen.getByRole('button', { name: /Add label/ })).toBeEnabled();
		await type('production');
		expect(putPromptLabel).toHaveBeenCalledWith('support', 'production', 7);
	});
});

describe('removing a label', () => {
	it('asks first and says what stops resolving', async () => {
		control({ labels: ['production'], named: { production: 7 } });
		await userEvent.click(screen.getByRole('button', { name: 'Remove production' }));

		expect(deletePromptLabel).not.toHaveBeenCalled();
		expect(screen.getByText(/Remove production from v7/)).toBeInTheDocument();

		// The dialog's own button, not the chip's ×, which shares its name.
		const dialogue = dialog();
		expect(dialogue).not.toBeNull();
		await userEvent.click(
			screen.getAllByRole('button', { name: 'Remove production' }).at(-1) as HTMLElement
		);
		expect(deletePromptLabel).toHaveBeenCalledWith('support', 'production');
		expect(onchanged).toHaveBeenCalled();
	});
});

// Spec 028 #15: the interface hides what the role cannot do, and the server
// refuses it anyway. A viewer reads where a label points — that is what a
// label is for — and moves none of them.
describe('a viewer', () => {
	it('reads the labels and is offered no way to change them', () => {
		here.editor = false;
		control({ labels: ['production'], named: { production: 7 } });

		expect(screen.getByText('production')).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Remove production' })).toBeNull();
		expect(screen.queryByRole('button', { name: 'Add label…' })).toBeNull();
	});

	it('gets every control back as an editor', () => {
		control({ labels: ['production'], named: { production: 7 } });

		expect(screen.getByRole('button', { name: 'Remove production' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Add label…' })).toBeInTheDocument();
	});
});
