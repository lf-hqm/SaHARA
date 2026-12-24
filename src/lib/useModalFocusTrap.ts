import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE_SELECTOR =
  'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null
  );
}

/**
 * Accessible modal keyboard focus trap & focus restoration hook.
 *
 * - Captures previously focused element when modal opens and restores it on close
 *   (unless `shouldRestoreFocusRef.current` is set to false before closing).
 * - Traps Tab / Shift+Tab inside `dialogRef`.
 * - Prevents keyboard interaction with underlying form controls via capture-phase
 *   `focusin` and `keydown` listeners, even if all modal buttons are temporarily
 *   disabled during an active save.
 * - Handles Escape dismissal unless `disableDismiss` is true.
 */
export function useModalFocusTrap(options: {
  open: boolean;
  dialogRef: RefObject<HTMLElement | null>;
  initialFocusRef?: RefObject<HTMLElement | null>;
  onDismiss: () => void;
  disableDismiss?: boolean;
  shouldRestoreFocusRef?: RefObject<boolean>;
}) {
  const {
    open,
    dialogRef,
    initialFocusRef,
    onDismiss,
    disableDismiss = false,
    shouldRestoreFocusRef,
  } = options;

  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const disableDismissRef = useRef(disableDismiss);
  disableDismissRef.current = disableDismiss;

  // Capture trigger focus on open, move focus into modal, restore on close
  useEffect(() => {
    if (!open) return;

    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    previousFocusRef.current = prev;

    const rafId = window.requestAnimationFrame(() => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      const target =
        initialFocusRef?.current && !initialFocusRef.current.hasAttribute('disabled')
          ? initialFocusRef.current
          : getFocusableElements(dialog)[0] || dialog;
      target.focus();
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      const shouldRestore = shouldRestoreFocusRef ? shouldRestoreFocusRef.current : true;
      if (
        shouldRestore &&
        previousFocusRef.current &&
        previousFocusRef.current.isConnected &&
        typeof previousFocusRef.current.focus === 'function'
      ) {
        const elToRestore = previousFocusRef.current;
        window.requestAnimationFrame(() => {
          if (elToRestore.isConnected) {
            elToRestore.focus();
          }
        });
      }
      previousFocusRef.current = null;
    };
  }, [open, dialogRef, initialFocusRef, shouldRestoreFocusRef]);

  // Trap Tab / Shift+Tab, handle Escape, and block focus from escaping to underlying page
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const dialog = dialogRef.current;
      if (!dialog) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (!disableDismissRef.current) {
          onDismissRef.current();
        }
        return;
      }

      if (e.key === 'Tab') {
        const focusables = getFocusableElements(dialog);
        if (focusables.length === 0) {
          e.preventDefault();
          dialog.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (!active || !dialog.contains(active)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
          return;
        }

        if (e.shiftKey) {
          if (active === first || active === dialog) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      const target = e.target;
      if (target instanceof Node && !dialog.contains(target)) {
        const focusables = getFocusableElements(dialog);
        (focusables[0] || dialog).focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('focusin', onFocusIn, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('focusin', onFocusIn, true);
    };
  }, [open, dialogRef]);
}
