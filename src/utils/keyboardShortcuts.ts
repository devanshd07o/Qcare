import { useEffect } from 'react';

/**
 * Returns true when focus currently sits inside a text-editable form field,
 * so single-key shortcuts like `/` never swallow user typing.
 */
export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

/**
 * Focuses the first visible search or lookup input within `root`.
 */
export function focusFirstVisibleSearchInput(root: ParentNode = document): boolean {
  const candidates = root.querySelectorAll<HTMLInputElement>(
    'input[type="search"], input[placeholder*="Search" i], input[placeholder*="Pass ID" i], input[placeholder*="QC-" i], input[placeholder*="UHID" i]'
  );
  for (const el of candidates) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && !el.disabled) {
      el.focus();
      el.select?.();
      return true;
    }
  }
  return false;
}

/**
 * Attaches a global `keydown` listener that stays updated without rebinding.
 */
export function useGlobalShortcuts(
  handler: (event: KeyboardEvent) => void,
  enabled: boolean = true
): void {
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (e: KeyboardEvent) => handler(e);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handler, enabled]);
}
