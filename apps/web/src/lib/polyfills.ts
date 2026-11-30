/**
 * Progressive enhancement feature-detection polyfills & browser compatibility helpers
 * guided by modern-web-guidance (dialog, declarative-dialog-popover-control, toolbar, content-first-noise-reduction).
 */

export function initConditionalWebPolyfills(): void {
  if (typeof window === 'undefined') return;

  // 1. Popover API polyfill (ONLY when native HTMLElement.prototype.popover is missing)
  if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
    void import('@oddbird/popover-polyfill');
  }

  // 2. Invoker Commands polyfill (ONLY when native commandForElement is missing)
  if (!('commandForElement' in HTMLButtonElement.prototype)) {
    void import('invokers-polyfill');
  }
}

/**
 * Safari fallback for <dialog closedby="any"> light-dismiss:
 * tests pointer coordinates on BOTH pointerdown and pointerup so text-selection drags don't dismiss.
 */
export function attachDialogLightDismissFallback(
  dialog: HTMLDialogElement | null,
  onClose?: () => void
): () => void {
  if (!dialog) return () => {};
  if ('closedBy' in HTMLDialogElement.prototype) return () => {};

  const isOutside = (e: PointerEvent): boolean => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  let pressedOutside = false;
  const onDown = (e: PointerEvent) => {
    pressedOutside = isOutside(e);
  };
  const onUp = (e: PointerEvent) => {
    if (pressedOutside && isOutside(e)) {
      dialog.close('');
      onClose?.();
    }
    pressedOutside = false;
  };

  dialog.addEventListener('pointerdown', onDown);
  dialog.addEventListener('pointerup', onUp);
  return () => {
    dialog.removeEventListener('pointerdown', onDown);
    dialog.removeEventListener('pointerup', onUp);
  };
}

/**
 * Roving-tabindex fallback for [role="toolbar"][focusgroup] when focusGroup is unsupported.
 */
export function attachToolbarRovingFallback(toolbar: HTMLElement | null): () => void {
  if (!toolbar || 'focusGroup' in HTMLElement.prototype) return () => {};

  const getItems = () =>
    Array.from(toolbar.querySelectorAll<HTMLElement>('button, [role="button"], a[href]'));

  const items = getItems();
  items.forEach((b, i) => {
    b.tabIndex = i === 0 ? 0 : -1;
  });

  const onFocusIn = (event: FocusEvent) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    const current = getItems();
    if (!current.includes(target)) return;
    current.forEach((b) => {
      b.tabIndex = b === target ? 0 : -1;
    });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const current = getItems();
    const activeIdx = current.indexOf(document.activeElement as HTMLElement);
    if (activeIdx === -1) return;

    const vertical = toolbar.getAttribute('aria-orientation') === 'vertical';
    const rtl = getComputedStyle(toolbar).direction === 'rtl';
    let delta = 0;
    if (vertical) {
      if (event.key === 'ArrowDown') delta = 1;
      else if (event.key === 'ArrowUp') delta = -1;
    } else {
      if (event.key === 'ArrowRight') delta = rtl ? -1 : 1;
      else if (event.key === 'ArrowLeft') delta = rtl ? 1 : -1;
    }

    if (event.key === 'Home') {
      event.preventDefault();
      current[0]?.focus();
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      current[current.length - 1]?.focus();
      return;
    }
    if (delta !== 0 && current.length > 0) {
      event.preventDefault();
      const nextIdx = (activeIdx + delta + current.length) % current.length;
      current[nextIdx]?.focus();
    }
  };

  toolbar.addEventListener('focusin', onFocusIn);
  toolbar.addEventListener('keydown', onKeyDown);
  return () => {
    toolbar.removeEventListener('focusin', onFocusIn);
    toolbar.removeEventListener('keydown', onKeyDown);
  };
}
