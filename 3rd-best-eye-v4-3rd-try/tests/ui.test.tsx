import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Modal } from '@/components/Modal';
import { GazePad } from '@/components/GazePad';
import type { EyeController } from '@/eye';

/**
 * jsdom has no layout engine, so every element reports zero client rects. The Modal's
 * focus-trap ignores invisible nodes; we stub layout so its focusable list behaves like a browser.
 */
function stubLayout() {
  const rect = {
    x: 0, y: 0, width: 12, height: 12, top: 0, left: 0, right: 12, bottom: 12,
    toJSON: () => ({}),
  } as DOMRect;
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([rect] as unknown as DOMRectList);
}

function ModalHarness() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Открыть окно
      </button>
      <button type="button">Посторонняя кнопка</button>
      {open ? (
        <Modal title="Тестовое окно" subtitle="Проверка доступности" onClose={() => setOpen(false)}>
          <button type="button">Первая</button>
          <button type="button">Последняя</button>
        </Modal>
      ) : null}
    </div>
  );
}

describe('Modal — accessible dialog primitive', () => {
  it('renders a portal with role=dialog, aria-modal and an accessible name', async () => {
    stubLayout();
    const user = userEvent.setup();
    render(<ModalHarness />);
    await user.click(screen.getByRole('button', { name: 'Открыть окно' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleName('Тестовое окно');
    expect(screen.getByText('Проверка доступности')).toBeInTheDocument();
    // Rendered through a portal directly under <body>, not inside the harness container.
    expect(dialog.closest('body > div')).toBeTruthy();
  });

  it('moves focus into the dialog, traps Tab/Shift+Tab and closes on Escape returning focus', async () => {
    stubLayout();
    const user = userEvent.setup();
    render(<ModalHarness />);
    const opener = screen.getByRole('button', { name: 'Открыть окно' });
    await user.click(opener);
    const dialog = await screen.findByRole('dialog');

    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    const close = screen.getByRole('button', { name: 'Закрыть окно' });
    const first = screen.getByRole('button', { name: 'Первая' });
    const last = screen.getByRole('button', { name: 'Последняя' });
    expect(document.activeElement).toBe(close);

    await user.tab();
    expect(document.activeElement).toBe(first);
    await user.tab();
    expect(document.activeElement).toBe(last);
    // Forward Tab from the last element wraps to the first focusable element inside the dialog.
    await user.tab();
    expect(document.activeElement).toBe(close);
    // Shift+Tab from the first element wraps back to the last one.
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(last);

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(document.activeElement).toBe(opener);
  });

  it('closes when the backdrop is activated but not when the panel content is clicked', async () => {
    stubLayout();
    const user = userEvent.setup();
    render(<ModalHarness />);
    await user.click(screen.getByRole('button', { name: 'Открыть окно' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(screen.getByRole('button', { name: 'Первая' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    const backdrop = dialog.parentElement as HTMLElement;
    await user.click(backdrop);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('supports the header-less bottom-sheet variant with an explicit aria-label', async () => {
    stubLayout();
    const onClose = vi.fn();
    render(
      <Modal title="Инспектор глаза" ariaLabel="Инспектор глаза" variant="sheet" hideHeader onClose={onClose}>
        <button type="button">Вкладки</button>
      </Modal>,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAccessibleName('Инспектор глаза');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.queryByRole('heading', { name: 'Инспектор глаза' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });
});

describe('GazePad — keyboard and pointer control', () => {
  function fakeController() {
    return { setBehavior: vi.fn(), setTarget: vi.fn() };
  }

  it('is focusable, exposes role=application + label, and nudges the gaze with arrow keys', async () => {
    const controller = fakeController();
    const user = userEvent.setup();
    render(<GazePad controller={controller as unknown as EyeController} yaw={0} pitch={0} isManual={false} />);
    const pad = screen.getByRole('application');
    expect(pad).toHaveAttribute('tabindex', '0');
    expect(pad).toHaveAccessibleName(/Площадка взгляда/);

    pad.focus();
    await user.keyboard('{ArrowRight}');
    expect(controller.setBehavior).toHaveBeenCalledWith('manual');
    expect(controller.setTarget).toHaveBeenLastCalledWith(0.16, 0, { pin: true });

    pad.focus();
    await user.keyboard('{ArrowUp}');
    expect(controller.setTarget).toHaveBeenLastCalledWith(0, -0.16, { pin: true });

    pad.focus();
    await user.keyboard('{ArrowLeft}');
    expect(controller.setTarget).toHaveBeenLastCalledWith(-0.16, 0, { pin: true });

    pad.focus();
    await user.keyboard('{Home}');
    expect(controller.setTarget).toHaveBeenLastCalledWith(0, 0, { pin: true });
  });

  it('does not call the controller for non-navigation keys', async () => {
    const controller = fakeController();
    const user = userEvent.setup();
    render(<GazePad controller={controller as unknown as EyeController} yaw={0.2} pitch={0.1} isManual={true} />);
    const pad = screen.getByRole('application');
    pad.focus();
    await user.keyboard('a');
    expect(controller.setBehavior).not.toHaveBeenCalled();
    expect(controller.setTarget).not.toHaveBeenCalled();
  });
});
