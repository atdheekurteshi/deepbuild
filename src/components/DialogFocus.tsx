import { useEffect, useRef, useState } from "react";

const FOCUSABLE = "button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex='0']";

/**
 * Put this inside an element with aria-modal. It moves keyboard focus into the dialog, keeps it there,
 * and gives it back on close. Escape presses the dialog's [data-dialog-close] button.
 */
export function DialogFocus() {
  const marker = useRef<HTMLSpanElement>(null);
  // Read before the dialog mounts, while the button that opened it still has focus.
  const [opener] = useState(() => typeof document === "undefined" ? null : document.activeElement);

  useEffect(() => {
    const dialog = marker.current?.closest<HTMLElement>("[aria-modal='true']");
    if (!dialog) return;
    if (!dialog.contains(document.activeElement)) {
      dialog.tabIndex = -1;
      dialog.focus({ preventScroll: true });
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        dialog.querySelector<HTMLButtonElement>("[data-dialog-close]")?.click();
      } else if (event.key === "Tab") {
        const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(item => item.offsetParent !== null);
        const first = items[0], last = items.at(-1), active = document.activeElement;
        const leaving = event.shiftKey ? active === first || active === dialog : active === last;
        if (!first || leaving || !dialog.contains(active)) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [opener]);

  return <span ref={marker} hidden />;
}
