import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** 'dialog' for centered windows, 'sheet' for the mobile Inspector bottom sheet. */
  variant?: 'dialog' | 'sheet';
  size?: 'md' | 'lg' | 'xl';
  /** Omit the built-in header when the content provides its own heading. */
  hideHeader?: boolean;
  /** Used when hideHeader is true (or when a shorter accessible name is preferable). */
  ariaLabel?: string;
  bodyClassName?: string;
}

const SIZE_CLASS: Record<NonNullable<ModalProps['size']>, string> = {
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function visibleFocusable(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return false;
    // getClientRects() is 0 for display:none/visibility:hidden and is supported in every browser.
    return el.getClientRects().length > 0 || el === document.activeElement;
  });
}

/**
 * Accessible modal primitive used by every dialog in the product:
 * portal -> role="dialog" + aria-modal -> initial focus -> Tab/Shift+Tab focus trap ->
 * Escape closes -> focus returns to the element that opened it.
 */
export function Modal({
  title,
  subtitle,
  icon,
  onClose,
  children,
  variant = 'dialog',
  size = 'lg',
  hideHeader = false,
  ariaLabel,
  bodyClassName = 'ui-scroll min-h-0 flex-1 overflow-y-auto p-5',
}: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    if (!panel) return;

    const focusFirst = () => {
      const preferred = panel.querySelector<HTMLElement>('[data-autofocus]');
      const target = preferred ?? visibleFocusable(panel)[0] ?? panel;
      target.focus({ preventScroll: true });
    };
    // Wait one frame so the portal content is laid out before moving focus.
    const raf = window.requestAnimationFrame(focusFirst);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = visibleFocusable(panel);
      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus({ preventScroll: true });
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === panel || !panel.contains(active))) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKeyDown, true);
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, []);

  const labelledBy = !hideHeader || ariaLabel ? undefined : titleId;
  const header = hideHeader ? null : (
    <header className="flex shrink-0 items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-3.5">
      <div className="flex min-w-0 items-start gap-2.5">
        {icon ? (
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#d8b87c]/14 text-[#d8b87c]">
            {icon}
          </div>
        ) : null}
        <div className="min-w-0">
          <h2 id={titleId} className="truncate text-[14px] font-semibold tracking-[-0.01em] text-[#f2eee7]">
            {title}
          </h2>
          {subtitle ? (
            <p className="mt-0.5 break-words font-mono-raw text-[10px] leading-relaxed text-white/45">{subtitle}</p>
          ) : null}
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Закрыть окно"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.07] hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>
    </header>
  );

  const content = (
    <div
      className={
        variant === 'sheet'
          ? 'fixed inset-0 z-[80] flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center sm:p-4'
          : 'fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-5'
      }
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      data-modal-backdrop={variant}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={hideHeader ? ariaLabel ?? title : undefined}
        aria-labelledby={hideHeader ? labelledBy : titleId}
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
        className={
          variant === 'sheet'
            ? 'modal-in flex h-[82dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border-t border-white/[0.12] bg-[#0a0c10] shadow-2xl outline-none sm:h-[86dvh] sm:rounded-2xl sm:border'
            : `modal-in flex max-h-[90dvh] w-full ${SIZE_CLASS[size]} flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0b0d12] shadow-2xl outline-none`
        }
      >
        {header}
        <div className={bodyClassName}>{children}</div>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}
