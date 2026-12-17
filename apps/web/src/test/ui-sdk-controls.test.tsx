import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { act, render, screen, waitFor } from '@testing-library/react';
import { Button } from '../shared/ui/button';
import { SelectField } from '../shared/ui/field';
import { ConfirmDialog } from '../shared/ui/confirm-dialog';
import { ToastProvider, useToast } from '../shared/ui/toast';

function SelectHarness() {
  const [value, setValue] = useState('alpha');
  return (
    <SelectField
      label="Workspace"
      value={value}
      placeholder="Choose workspace"
      onValueChange={setValue}
      entries={[
        {
          label: 'Active',
          options: [
            { value: 'alpha', label: 'Alpha' },
            { value: 'beta', label: 'Beta' },
          ],
        },
        { label: 'Archived', options: [{ value: 'gamma', label: 'Gamma', disabled: true }] },
      ]}
    />
  );
}

function ConfirmHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open confirm
      </button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Remove item?"
        body="This cannot be undone."
        confirmLabel="Remove"
        onConfirm={() => setOpen(false)}
      />
    </>
  );
}

function ToastHarness() {
  const { pushToast } = useToast();
  return (
    <button type="button" onClick={() => pushToast({ message: 'Saved workspace.', tone: 'info' })}>
      Notify
    </button>
  );
}

describe('ui-sdk controls composed shadcn-style', () => {
  it('opens the grouped select, selects an option and exposes the current label', async () => {
    const user = userEvent.setup();
    render(<SelectHarness />);

    const trigger = screen.getByRole('combobox', { name: 'Workspace' });
    expect(trigger).toHaveTextContent('Alpha');

    await user.click(trigger);
    const listbox = await screen.findByRole('listbox');
    expect(listbox).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Active' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Gamma' })).toHaveAttribute('aria-disabled', 'true');

    await user.click(screen.getByRole('option', { name: 'Beta' }));
    await waitFor(() => expect(trigger).toHaveTextContent('Beta'));
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
  });

  it('closes the select with Escape and returns focus to the trigger', async () => {
    const user = userEvent.setup();
    render(<SelectHarness />);

    const trigger = screen.getByRole('combobox', { name: 'Workspace' });
    await user.click(trigger);
    await screen.findByRole('listbox');
    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('exposes a confirm as an alertdialog, closes on cancel and restores focus', async () => {
    const user = userEvent.setup();
    render(<ConfirmHarness />);

    const opener = screen.getByRole('button', { name: 'Open confirm' });
    await user.click(opener);
    const dialog = await screen.findByRole('alertdialog', { name: 'Remove item?' });
    expect(dialog).toHaveTextContent('This cannot be undone.');

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('hides a button icon when the loading spinner replaces it', async () => {
    vi.useFakeTimers();
    try {
      const { rerender } = render(
        <Button loading>
          <svg data-testid="button-icon" aria-hidden="true" />
          Save
        </Button>,
      );
      const icon = screen.getByTestId('button-icon');
      expect(icon.parentElement).not.toHaveClass('[&_svg]:hidden');

      await act(async () => {
        vi.advanceTimersByTime(400);
      });
      expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('aria-busy', 'true');
      expect(icon.parentElement).toHaveClass('[&_svg]:hidden');
      expect(document.querySelector('svg.spinner')).not.toBeNull();

      rerender(
        <Button loading={false}>
          <svg data-testid="button-icon" aria-hidden="true" />
          Save
        </Button>,
      );
      expect(icon.parentElement).not.toHaveClass('[&_svg]:hidden');
      expect(document.querySelector('svg.spinner')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows a ui-sdk toast and dismisses it from the close button', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Notify' }));
    const toast = await screen.findByText('Saved workspace.');
    expect(toast.closest('[data-slot="toast"]')).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    await waitFor(() => expect(screen.queryByText('Saved workspace.')).not.toBeInTheDocument());
  });
});
