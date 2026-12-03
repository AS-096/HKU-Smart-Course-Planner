import { useLayoutEffect, useRef, useState } from "react";

const ROW_HEIGHT = 65;
const OVERSCAN_ROWS = 6;
const VIEWPORT_ROWS = 18;

function VirtualizedOptionList({
  items,
  ariaBusy,
  ariaLabel,
  className = "",
  emptyMessage,
  isActive = true,
  renderItem,
  resetKey,
  rowHeight = ROW_HEIGHT,
}) {
  const containerRef = useRef(null);
  const previousResetKey = useRef(resetKey);
  const resetPending = useRef(false);
  const [scrollTop, setScrollTop] = useState(0);
  // Keep a small buffer above and below the viewport so scrolling does not expose blank rows.
  const visibleStart = Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN_ROWS);
  const visibleEnd = Math.min(
    items.length,
    Math.ceil(scrollTop / rowHeight) + VIEWPORT_ROWS + OVERSCAN_ROWS,
  );

  useLayoutEffect(() => {
    if (previousResetKey.current !== resetKey) {
      previousResetKey.current = resetKey;
      resetPending.current = true;
    }

    if (!isActive) return;

    if (resetPending.current) {
      containerRef.current?.scrollTo({ top: 0 });
      setScrollTop(0);
      resetPending.current = false;
      return;
    }

    // Data/filter changes can clamp native scrollTop; sync before painting to avoid stale rows.
    setScrollTop(containerRef.current?.scrollTop ?? 0);
  }, [isActive, items, resetKey]);

  return (
    <div
      ref={containerRef}
      className={`subclass-options virtualized-options${className ? ` ${className}` : ""}`}
      role="group"
      aria-label={ariaLabel}
      aria-busy={ariaBusy}
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
    >
      <div
        className="virtualized-options-content"
        style={{
          height: items.length > 0
            ? `calc(${(items.length - 1) * rowHeight}px + var(--virtualized-option-height))`
            : "0px",
        }}
      >
        {items.slice(visibleStart, visibleEnd).map((item, index) => (
          <div
            className="virtualized-option"
            key={item.subClassId ?? item.courseCode}
            style={{ transform: `translateY(${(visibleStart + index) * rowHeight}px)` }}
          >
            {renderItem(item)}
          </div>
        ))}
      </div>
      {items.length === 0 && emptyMessage && (
        <p className="picker-empty virtualized-options-empty" role="status">{emptyMessage}</p>
      )}
    </div>
  );
}

export default VirtualizedOptionList;
