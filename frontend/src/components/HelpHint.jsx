import { createPortal } from "react-dom";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

let activeHint = null;

function HelpHint({
  label,
  children,
  showOnFocus = true,
  icon = "help",
  popoverClassName = "",
  suppressPopover = false,
  buttonContent,
  buttonClassName = "",
  describeOnFocus = true,
  focusPopoverOnTab = false,
}) {
  const [isPinned, setIsPinned] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const containerRef = useRef(null);
  const buttonRef = useRef(null);
  const popoverRef = useRef(null);
  const closeTimerRef = useRef(null);
  const pointerTypeRef = useRef(null);
  const hintId = useId();
  const isVisible = !suppressPopover && (
    isPinned || isHovered || (showOnFocus && isFocused)
  );
  const portalTarget = containerRef.current?.closest("dialog") || document.body;

  function cancelClose() {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = null;
  }

  function scheduleClose() {
    cancelClose();
    closeTimerRef.current = window.setTimeout(() => {
      setIsHovered(false);
    }, 140);
  }

  function closeHint() {
    cancelClose();
    if (activeHint?.id === hintId) activeHint = null;
    setIsPinned(false);
    setIsHovered(false);
    setIsFocused(false);
  }

  function activateHint() {
    if (activeHint && activeHint.id !== hintId) activeHint.close();
    activeHint = { id: hintId, close: closeHint };
  }

  useEffect(() => {
    if (suppressPopover) closeHint();
  }, [suppressPopover]);

  useEffect(() => {
    if (!isVisible) return undefined;

    function handlePointerDown(event) {
      if (
        !containerRef.current?.contains(event.target) &&
        !popoverRef.current?.contains(event.target)
      ) {
        closeHint();
      }
    }

    function handleKeyDown(event) {
      if (event.key !== "Escape") return;
      closeHint();
      buttonRef.current?.focus();
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isVisible]);

  useEffect(() => () => {
    if (activeHint?.id === hintId) activeHint = null;
    cancelClose();
  }, []);

  useLayoutEffect(() => {
    const button = buttonRef.current;
    const popover = popoverRef.current;
    if (!isVisible || !button || !popover) return undefined;

    function placePopover() {
      const buttonRect = button.getBoundingClientRect();
      const popoverRect = popover.getBoundingClientRect();
      const margin = 8;
      const left = Math.min(
        Math.max(margin, buttonRect.left + 12),
        window.innerWidth - popoverRect.width - margin,
      );
      const below = buttonRect.bottom + margin;
      const top = below + popoverRect.height <= window.innerHeight - margin
        ? below
        : Math.max(margin, buttonRect.top - popoverRect.height - margin);

      popover.style.left = `${left}px`;
      popover.style.top = `${top}px`;
    }

    placePopover();
    window.addEventListener("resize", placePopover);
    window.addEventListener("scroll", placePopover, true);
    return () => {
      window.removeEventListener("resize", placePopover);
      window.removeEventListener("scroll", placePopover, true);
    };
  }, [isVisible]);

  return (
    <span
      className="help-hint"
      ref={containerRef}
      onPointerDownCapture={(event) => {
        pointerTypeRef.current = event.pointerType;
      }}
      onPointerEnter={(event) => {
        if (suppressPopover || event.pointerType === "touch") return;
        cancelClose();
        activateHint();
        setIsHovered(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== "touch") scheduleClose();
      }}
      onFocusCapture={() => {
        if (suppressPopover) return;
        if (pointerTypeRef.current === "touch") {
          setIsFocused(false);
          return;
        }
        if (showOnFocus) activateHint();
        setIsFocused(true);
      }}
      onBlurCapture={(event) => {
        if (!containerRef.current?.contains(event.relatedTarget) && !popoverRef.current?.contains(event.relatedTarget)) {
          setIsFocused(false);
        }
      }}
    >
      <button
        type="button"
        className={`help-hint-button${buttonClassName ? ` ${buttonClassName}` : ""}`}
        ref={buttonRef}
        aria-label={label}
        aria-expanded={isVisible}
        aria-controls={hintId}
        aria-describedby={isVisible && describeOnFocus ? hintId : undefined}
        onKeyDown={(event) => {
          if (focusPopoverOnTab && event.key === "Tab" && !event.shiftKey) {
            const target = popoverRef.current?.querySelector('[tabindex="0"]');
            if (target) {
              event.preventDefault();
              target.focus();
            }
          }
        }}
        onClick={() => {
          if (suppressPopover) return;
          pointerTypeRef.current = null;
          if (isPinned) {
            closeHint();
          } else {
            activateHint();
            setIsPinned(true);
          }
        }}
      >
        {buttonContent ?? <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          {icon === "info"
            ? <>
              <path d="M12 11v5" />
              <circle cx="12" cy="8" r="0.75" fill="currentColor" stroke="none" />
            </>
            : <path d="M9.6 9a2.5 2.5 0 1 1 4.1 1.9c-1 .8-1.7 1.2-1.7 2.6M12 17h.01" />}
        </svg>}
      </button>
      {isVisible && createPortal(
        <span
          className={`help-hint-popover${popoverClassName ? ` ${popoverClassName}` : ""}`}
          id={hintId}
          ref={popoverRef}
          role="note"
          onPointerEnter={(event) => {
            if (suppressPopover || event.pointerType === "touch") return;
            cancelClose();
            setIsHovered(true);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType !== "touch") scheduleClose();
          }}
        >
          {children}
        </span>,
        portalTarget,
      )}
    </span>
  );
}

export default HelpHint;
