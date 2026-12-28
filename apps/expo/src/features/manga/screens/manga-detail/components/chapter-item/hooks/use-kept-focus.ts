import { type FocusEvent, useCallback, useRef } from "react";

/**
 * Keeps the focus on a control that a state change swaps, bare or in a `Menu`:
 * `within` goes on its parent, which also hears its menu's and dialog's focus.
 */
export function useKeptFocus() {
  const held = useRef(false);

  const ref = useCallback((control: HTMLElement | null) => {
    // On the body, the swap dropped it: anywhere else, the user moved it.
    if (!held.current || document.activeElement !== document.body) return;
    // After the closing menu's own return, which can pick another row's button.
    queueMicrotask(() => control?.focus({ preventScroll: true }));
  }, []);
  const onFocus = useCallback(() => {
    held.current = true;
  }, []);
  const onBlur = useCallback((event: FocusEvent) => {
    // Still the active element when only the window lost the focus.
    held.current = event.target === document.activeElement;
  }, []);

  return { ref, within: { onFocus, onBlur } };
}
