import { useEffect, useRef, useState } from "react";
import describeSessions from "../utils/sessionLabel";
import TimeBlockingDialog from "./TimeBlockingDialog";
import Timetable from "./Timetable";

const RESIZE_HANDLE_OVERHANG = 8;

function FloatingTimetablePreview({
  subclass,
  activeSemester,
  onSemesterToggle,
  position,
  onPositionChange,
  size,
  onSizeChange,
  blockedTimesError,
  blockedTimesNotice,
  onBlockedTimeSave,
  onBlockedTimeRemove,
  onClose,
  ...timetableProps
}) {
  const panelRef = useRef(null);
  const dragRef = useRef(null);
  const resizeRef = useRef(null);
  const [activeBlockedTime, setActiveBlockedTime] = useState(null);

  function clampPosition(left, top) {
    const panel = panelRef.current;
    if (!panel) return { left, top };
    return {
      left: Math.max(0, Math.min(left, window.innerWidth - panel.offsetWidth - RESIZE_HANDLE_OVERHANG)),
      top: Math.max(0, Math.min(top, window.innerHeight - panel.offsetHeight - RESIZE_HANDLE_OVERHANG)),
    };
  }

  useEffect(() => {
    function keepInViewport() {
      const panel = panelRef.current;
      if (!panel || !panel.getClientRects().length) return;
      const rect = panel.getBoundingClientRect();
      onPositionChange(clampPosition(rect.left, rect.top));
    }

    window.addEventListener("resize", keepInViewport);
    return () => window.removeEventListener("resize", keepInViewport);
  }, []);

  function startDrag(event) {
    if (!event.isPrimary || event.button !== 0 || event.target.closest("button")) return;
    const rect = panelRef.current.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    onPositionChange(clampPosition(event.clientX - drag.offsetX, event.clientY - drag.offsetY));
  }

  function stopDrag(event) {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
  }

  function moveWithKeyboard(event) {
    const directions = {
      ArrowLeft: [-16, 0],
      ArrowRight: [16, 0],
      ArrowUp: [0, -16],
      ArrowDown: [0, 16],
    };
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    const rect = panelRef.current.getBoundingClientRect();
    onPositionChange(clampPosition(rect.left + direction[0], rect.top + direction[1]));
  }

  function resizePanel(width, height, left, top) {
    const nextWidth = Math.min(window.innerWidth - RESIZE_HANDLE_OVERHANG, Math.max(160, width));
    const nextHeight = Math.min(window.innerHeight - RESIZE_HANDLE_OVERHANG, Math.max(160, height));
    onSizeChange({ width: nextWidth, height: nextHeight });
    onPositionChange({
      left: Math.max(0, Math.min(left, window.innerWidth - nextWidth - RESIZE_HANDLE_OVERHANG)),
      top: Math.max(0, Math.min(top, window.innerHeight - nextHeight - RESIZE_HANDLE_OVERHANG)),
    });
  }

  function startResize(event) {
    if (!event.isPrimary || event.button !== 0) return;
    const rect = panelRef.current.getBoundingClientRect();
    resizeRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      width: rect.width,
      height: rect.height,
      left: rect.left,
      top: rect.top,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveResize(event) {
    const resize = resizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    resizePanel(
      resize.width + event.clientX - resize.x,
      resize.height + event.clientY - resize.y,
      resize.left,
      resize.top,
    );
  }

  function stopResize(event) {
    if (resizeRef.current?.pointerId === event.pointerId) resizeRef.current = null;
  }

  function resizeWithKeyboard(event) {
    const directions = {
      ArrowLeft: [-16, 0],
      ArrowRight: [16, 0],
      ArrowUp: [0, -16],
      ArrowDown: [0, 16],
    };
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    const rect = panelRef.current.getBoundingClientRect();
    resizePanel(rect.width + direction[0], rect.height + direction[1], rect.left, rect.top);
  }

  return (
    <aside
      ref={panelRef}
      className="floating-timetable-preview"
      aria-label={subclass
        ? `Timetable preview for ${subclass.courseCode} ${subclass.classCode}`
        : "Timetable preview"}
      style={{
        ...(position ? { left: position.left, top: position.top, right: "auto" } : {}),
        ...size,
      }}
    >
      <div
        className="floating-timetable-heading"
        aria-label="Drag timetable preview to move; use arrow keys when focused"
        tabIndex={0}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={stopDrag}
        onPointerCancel={stopDrag}
        onLostPointerCapture={stopDrag}
        onKeyDown={(event) => {
          if (event.target === event.currentTarget) moveWithKeyboard(event);
        }}
      >
        <button
          type="button"
          className="floating-timetable-add-block"
          aria-label="Add blocked time"
          title="Add blocked time"
          onClick={() => setActiveBlockedTime({
            dayOfWeek: "Monday",
            semester: String(activeSemester),
            startTime: "08:30",
            endTime: "09:30",
            name: "",
            description: "",
            includeInExport: true,
          })}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="10.5" cy="13" r="8" stroke="currentColor" strokeWidth="2.2" />
            <path d="m4.8 18.7 11.4-11.4" stroke="currentColor" strokeWidth="2.2" />
            <path d="M18 2.5v7M14.5 6h7" stroke="var(--action-background)" strokeWidth="4.5" />
            <path d="M18 2.5v7M14.5 6h7" stroke="currentColor" strokeWidth="2.2" />
          </svg>
        </button>
        <div className="floating-timetable-title">
          <span>Timetable preview</span>
          <strong>{subclass ? `${subclass.courseCode} ${subclass.classCode}` : `Semester ${activeSemester}`}</strong>
        </div>
        <button
          type="button"
          className={`floating-timetable-semester floating-timetable-semester-${activeSemester}`}
          aria-label={`Switch to Semester ${activeSemester === "1" ? "2" : "1"}`}
          title={`Switch to Semester ${activeSemester === "1" ? "2" : "1"}`}
          onClick={onSemesterToggle}
        >
          S{activeSemester}
        </button>
        <button type="button" className="panel-close-button floating-timetable-close" onClick={onClose} aria-label="Close timetable preview">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      {subclass && (
        <p className="visually-hidden">
          Semester {subclass.semester}. {describeSessions(subclass.sessions)}
        </p>
      )}
      <div className="floating-timetable-content">
        <Timetable
          {...timetableProps}
          blockedTimesError={blockedTimesError}
          blockedTimesNotice={blockedTimesNotice}
          onBlockedTimeSave={onBlockedTimeSave}
          onBlockedTimeRemove={onBlockedTimeRemove}
          compactPreview
        />
      </div>
      {activeBlockedTime && (
        <TimeBlockingDialog
          blockedTime={activeBlockedTime}
          editIndex={null}
          error={blockedTimesError}
          notice={blockedTimesNotice}
          onClose={() => setActiveBlockedTime(null)}
          onSave={onBlockedTimeSave}
          onRemove={onBlockedTimeRemove}
        />
      )}
      <button
        type="button"
        className="floating-timetable-resize"
        aria-label="Resize timetable preview; use arrow keys or drag"
        onPointerDown={startResize}
        onPointerMove={moveResize}
        onPointerUp={stopResize}
        onPointerCancel={stopResize}
        onLostPointerCapture={stopResize}
        onKeyDown={resizeWithKeyboard}
      >
        <svg
          aria-hidden="true"
          viewBox="-2 -2 48 48"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        >
          <path d="M20 44a24 24 0 0 0 24-24" />
        </svg>
      </button>
    </aside>
  );
}

export default FloatingTimetablePreview;
