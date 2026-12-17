const EXEMPT_SELECTOR = [
  ".picker-tabs button",
  ".semester-toggle button",
  ".wishlist-drag-handle",
  ".floating-timetable-resize",
].join(", ");

const BUTTON_SELECTOR = "button:not(:disabled), .site-footer-link";
const ROW_SELECTOR = ".subclass-option:not(.course-option-unoffered), .manual-course-results label";
const ANIMATION_MS = 320;

export function initTactilePress() {
  if (typeof document === "undefined") return () => {};
  const timers = new WeakMap();

  function triggerSpring(target, kind) {
    const existing = timers.get(target);
    if (existing) clearTimeout(existing);

    delete target.dataset.tactile;
    void target.offsetWidth;
    target.dataset.tactile = kind;

    timers.set(target, setTimeout(() => {
      delete target.dataset.tactile;
      timers.delete(target);
    }, ANIMATION_MS));
  }

  function handlePointerDown(event) {
    if (event.button !== 0) return;
    const target = event.target?.closest?.(`${BUTTON_SELECTOR}, ${ROW_SELECTOR}`);
    if (!target) return;
    delete target.dataset.tactile;
  }

  function handlePointerUp(event) {
    if (event.button !== 0) return;
    const button = event.target?.closest?.(BUTTON_SELECTOR);
    if (button) {
      if (!button.matches(EXEMPT_SELECTOR)) {
        triggerSpring(button, "button");
      }
      return;
    }

    const row = event.target?.closest?.(ROW_SELECTOR);
    if (row) {
      triggerSpring(row, "row");
    }
  }

  document.addEventListener("pointerdown", handlePointerDown, { passive: true });
  document.addEventListener("pointerup", handlePointerUp, { passive: true });
  return () => {
    document.removeEventListener("pointerdown", handlePointerDown);
    document.removeEventListener("pointerup", handlePointerUp);
  };
}
