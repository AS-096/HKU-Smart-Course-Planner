import { Fragment, useEffect, useRef, useState } from "react";
import getOfferingLabel from "../utils/offeringLabel";
import HelpHint from "./HelpHint";
import OfferingTags from "./OfferingTags";
import "../styles/picker.css";

// How long a press must be held before the row starts dragging, and how far the pointer may
// wander before the press counts as a scroll instead.
const LONG_PRESS_MS = 350;
const PRESS_TOLERANCE = 6;

// Rows this close to the list edge scroll it, so rows scrolled out of view stay reachable.
const AUTOSCROLL_EDGE = 32;
const AUTOSCROLL_STEP = 10;

// A drag that ends on a row would otherwise also count as a click on that row, which would
// jump to its subclasses. Swallow the one click the release produces.
function swallowNextClick() {
  const swallow = (event) => {
    event.stopPropagation();
    event.preventDefault();
  };
  window.addEventListener("click", swallow, true);
  // Not every release produces a click, so stop listening shortly afterwards.
  window.setTimeout(() => window.removeEventListener("click", swallow, true), 250);
}

function CourseWishlist({
  courses,
  isExpanded,
  isCompactLayout,
  onToggleExpanded,
  activeSemester,
  selectedSubclasses,
  lockedCourseCodes,
  blockedCourseCodes,
  autoAddToPlan,
  onAutoAddToPlanChange,
  onPlanToggle,
  onCourseLockToggle,
  onReorderCourse,
  onShowSubclasses,
}) {
  const listRef = useRef(null);
  const previewRef = useRef(null);
  const positionRef = useRef({ left: 0, top: 0 });
  // The press and drag state changes far more often than the list needs to re-render, so it
  // lives in refs and only the insertion slot is mirrored into state.
  const gestureRef = useRef(null);
  const listenersRef = useRef(null);
  const latestRef = useRef({ courses, onReorderCourse });
  latestRef.current = { courses, onReorderCourse };

  const [drag, setDrag] = useState(null);
  const [reorderMessage, setReorderMessage] = useState("");
  const isDragging = drag !== null;

  // A course keeps a subclass picked in the Courses tab even before it joins the plan.
  const subclassByCourse = new Map(
    selectedSubclasses.map((subclass) => [subclass.courseCode, subclass.classCode]),
  );
  const plannedCount = courses.filter((course) => course.inPlan).length;
  const draggedCourse = isDragging
    ? courses.find((course) => course.courseCode === drag.courseCode)
    : null;

  // Re-rendering the list for a new insertion slot would otherwise snap the floating copy
  // back to where the drag started, so restore the latest pointer position after each render.
  useEffect(() => {
    if (!previewRef.current) return;

    const { left, top } = positionRef.current;
    previewRef.current.style.transform = `translate3d(${left}px, ${top}px, 0)`;
  });

  // A gesture still being watched when the panel unmounts must stop listening.
  useEffect(() => () => endGesture(), []);

  function endGesture() {
    const gesture = gestureRef.current;
    if (gesture?.timer) window.clearTimeout(gesture.timer);
    gestureRef.current = null;

    const listeners = listenersRef.current;
    if (listeners) {
      window.removeEventListener("pointermove", listeners.move);
      window.removeEventListener("pointerup", listeners.up);
      window.removeEventListener("pointercancel", listeners.cancel);
      window.removeEventListener("keydown", listeners.key);
      window.removeEventListener("blur", listeners.cancel);
      listenersRef.current = null;
    }

    document.body.classList.remove("wishlist-dragging");
  }

  // A held press (or a press on the grip) turns into a drag here.
  function beginDrag() {
    const gesture = gestureRef.current;
    if (!gesture || gesture.mode === "dragging") return;

    window.clearTimeout(gesture.timer);
    gesture.mode = "dragging";
    // Inserting at the course's own slot is what "not moved yet" means.
    gesture.insertIndex = gesture.fromIndex;
    positionRef.current = {
      left: Math.round(gesture.lastX - gesture.offsetX),
      top: Math.round(gesture.lastY - gesture.offsetY),
    };

    document.body.classList.add("wishlist-dragging");
    setReorderMessage("");
    setDrag({
      courseCode: gesture.courseCode,
      insertIndex: gesture.fromIndex,
      width: gesture.width,
      height: gesture.height,
    });
  }

  function finishGesture(commit) {
    const gesture = gestureRef.current;
    const wasDragging = gesture?.mode === "dragging";
    endGesture();

    // A press that never became a drag is an ordinary click, so the row's own handlers keep
    // running and the course's subclasses open as usual.
    if (!wasDragging) return;

    setDrag(null);
    swallowNextClick();
    if (!commit) return;

    const { courses: currentCourses, onReorderCourse: reorder } = latestRef.current;
    const remaining = currentCourses.filter(
      (course) => course.courseCode !== gesture.courseCode,
    );
    const nextCourse = remaining[gesture.insertIndex];

    if (nextCourse) {
      reorder(gesture.courseCode, nextCourse.courseCode, "before");
    } else if (remaining.length > 0) {
      reorder(gesture.courseCode, remaining[remaining.length - 1].courseCode, "after");
    }
  }

  function handleRowPointerDown(event, courseCode) {
    if (event.button !== 0) return;
    // Independent controls should not arm a row drag when they are pressed.
    if (event.target.closest("input, .wishlist-lock-toggle")) return;

    const { courses: currentCourses } = latestRef.current;
    if (currentCourses.length < 2) return;

    const row = event.currentTarget;
    const rect = row.getBoundingClientRect();
    const fromIndex = currentCourses.findIndex((course) => course.courseCode === courseCode);
    if (fromIndex === -1) return;

    endGesture();

    const gesture = {
      courseCode,
      mode: "pending",
      fromIndex,
      insertIndex: fromIndex,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      timer: null,
    };
    gestureRef.current = gesture;

    const list = listRef.current;

    function handleMove(moveEvent) {
      const current = gestureRef.current;
      if (!current) return;

      current.lastX = moveEvent.clientX;
      current.lastY = moveEvent.clientY;

      if (current.mode === "pending") {
        // Moving off means the press was a scroll or a drag of something else, so the
        // pending long press is dropped and the pointer is left to the browser.
        if (
          Math.abs(moveEvent.clientX - current.startX) > PRESS_TOLERANCE ||
          Math.abs(moveEvent.clientY - current.startY) > PRESS_TOLERANCE
        ) {
          endGesture();
        }
        return;
      }

      // The floating copy follows the pointer, keeping the offset it was grabbed with.
      positionRef.current = {
        left: Math.round(moveEvent.clientX - current.offsetX),
        top: Math.round(moveEvent.clientY - current.offsetY),
      };
      if (previewRef.current) {
        const { left, top } = positionRef.current;
        previewRef.current.style.transform = `translate3d(${left}px, ${top}px, 0)`;
      }

      if (list) {
        const listRect = list.getBoundingClientRect();
        if (moveEvent.clientY < listRect.top + AUTOSCROLL_EDGE) {
          list.scrollTop -= AUTOSCROLL_STEP;
        } else if (moveEvent.clientY > listRect.bottom - AUTOSCROLL_EDGE) {
          list.scrollTop += AUTOSCROLL_STEP;
        }
      }

      // The dragged row is not rendered, so the remaining rows give the insertion slot
      // directly: the first row whose middle is below the pointer is the one it lands in
      // front of. Counting only the remaining rows is also what stops a downward move from
      // landing one slot too far.
      const rows = list ? Array.from(list.querySelectorAll("[data-wishlist-row]")) : [];
      let insertIndex = rows.length;
      for (let index = 0; index < rows.length; index += 1) {
        const rowRect = rows[index].getBoundingClientRect();
        if (moveEvent.clientY < rowRect.top + rowRect.height / 2) {
          insertIndex = index;
          break;
        }
      }

      if (insertIndex === current.insertIndex) return;
      current.insertIndex = insertIndex;
      setDrag((active) => (active ? { ...active, insertIndex } : active));
    }

    function handleUp() {
      finishGesture(true);
    }

    function handleCancel() {
      finishGesture(false);
    }

    function handleKey(keyEvent) {
      if (keyEvent.key === "Escape") finishGesture(false);
    }

    listenersRef.current = {
      move: handleMove,
      up: handleUp,
      cancel: handleCancel,
      key: handleKey,
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleCancel);
    window.addEventListener("keydown", handleKey);
    // Losing the window mid-drag means the release will never arrive.
    window.addEventListener("blur", handleCancel);

    if (event.target.closest(".wishlist-drag-handle")) {
      // The grip is an explicit handle, so holding it is not required.
      beginDrag();
    } else {
      // Elsewhere on the row a short press stays a click; only a held press drags.
      gesture.timer = window.setTimeout(beginDrag, LONG_PRESS_MS);
    }
  }

  // The grip also moves its row with the arrow keys, so reordering is not drag-only.
  function handleGripKeyDown(event, courseCode) {
    const offset = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (offset === 0) return;
    event.preventDefault();

    const sourceIndex = courses.findIndex((course) => course.courseCode === courseCode);
    const neighbour = courses[sourceIndex + offset];
    if (!neighbour) return;

    onReorderCourse(courseCode, neighbour.courseCode, offset < 0 ? "before" : "after");
    setReorderMessage(
      `Moved ${courseCode} to position ${sourceIndex + offset + 1} of ${courses.length}.`,
    );
  }

  const draggedFromIndex = isDragging
    ? courses.findIndex((course) => course.courseCode === drag.courseCode)
    : -1;

  return (
    <section
      className={`subclass-picker course-wishlist${isCompactLayout ? (isExpanded ? " wishlist-panel-expanded" : " wishlist-panel-collapsed") : ""}`}
      aria-labelledby="course-wishlist-title"
    >
      <div className="subclass-picker-heading">
        <div className="wishlist-heading-title">
          <h2 id="course-wishlist-title">
            <button
              type="button"
              className="wishlist-panel-toggle"
              disabled={!isCompactLayout}
              aria-expanded={isExpanded}
              aria-controls="wishlist-content"
              onClick={onToggleExpanded}
            >
              <svg aria-hidden="true" viewBox="0 0 16 16" fill="none">
                <path d="m4 6 4 4 4-4" />
              </svg>
              Wishlist
            </button>
          </h2>
          <HelpHint label="Wishlist help">
            Click a course to choose a subclass. <br/> Hold it, or drag its grip, to reorder. 
            <br/> Locked subclass will not be overwritten by smart select.
          </HelpHint>
        </div>
        <div className="picker-heading-actions" hidden={!isExpanded}>
          <span className="selection-count" aria-live="polite">
            {plannedCount} in plan
          </span>
          <button
            type="button"
            className="picker-icon-toggle auto-add-toggle"
            aria-label="Automatically add courses when a subclass is chosen"
            aria-pressed={autoAddToPlan}
            title="Automatically add courses when a subclass is chosen"
            onClick={() => onAutoAddToPlanChange(!autoAddToPlan)}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="1.5" y="6" width="12" height="15" rx="2" />
              <path d="M5 4v4M10 4v4M1.5 10h12M7.5 13v5M5 15.5h5" />
              <path d="M19 3l-4.5 9h3l-.9 7 6-10h-3l1-6z" fill="currentColor" stroke="none" />
            </svg>
          </button>
        </div>
      </div>

      <div className="wishlist-content" id="wishlist-content" hidden={!isExpanded}>
        <div
          className={`subclass-options${courses.length === 0 ? " wishlist-options-empty" : ""}`}
          role="group"
          aria-label="Wishlisted courses"
          ref={listRef}
        >
          {courses.length === 0 && (
            <p className="picker-empty" role="status">
              Your wishlist is empty. Pick courses in the Courses tab and they will show up here
              first.
            </p>
          )}
          {courses.map((course, index) => {
            // The dragged row leaves a slot behind and travels as the floating copy instead.
            if (isDragging && course.courseCode === drag.courseCode) return null;

            const classCode = subclassByCourse.get(course.courseCode);
            const isUnavailable =
              course.isKnownCourse === false ||
              !Array.isArray(course.offeredSemesters) ||
              course.offeredSemesters.length === 0;
            const hasBlockedSubclass = blockedCourseCodes.has(course.courseCode);

            // Position among the rows still in the list, which is what insertIndex counts.
            const reducedIndex = isDragging && index > draggedFromIndex ? index - 1 : index;
            const showPlaceholder = isDragging && drag.insertIndex === reducedIndex;

            return (
              <Fragment key={course.courseCode}>
                {showPlaceholder && (
                  <div
                    key={drag.insertIndex}
                    className="wishlist-drop-placeholder"
                    style={{ height: drag.height }}
                    aria-hidden="true"
                  />
                )}
                <div
                  className={`subclass-option wishlist-row${classCode ? "" : " subclass-option-locked"}${isUnavailable ? " course-option-unoffered" : ""}`}
                  data-wishlist-row={course.courseCode}
                  onPointerDown={(event) => handleRowPointerDown(event, course.courseCode)}
                >
                  {/* The checkbox changes the plan; the course button opens subclass choices. */}
                  <div className="wishlist-row-selection">
                    <input
                      type="checkbox"
                      checked={course.inPlan}
                      disabled={!classCode || isUnavailable}
                      aria-label={`Include ${course.courseCode} in your plan`}
                      title={
                        isUnavailable
                          ? "This course is unknown or not offered"
                          : classCode
                            ? undefined
                            : "Pick a subclass in the Courses tab first"
                      }
                      onChange={() => onPlanToggle(course.courseCode)}
                    />
                    <button
                      type="button"
                      className="wishlist-lock-toggle"
                      disabled={!course.inPlan || !classCode}
                      aria-label={`${lockedCourseCodes.has(course.courseCode) ? "Unlock" : "Lock"} ${course.courseCode}'s selected subclass for Smart select`}
                      aria-pressed={lockedCourseCodes.has(course.courseCode)}
                      title={
                        !course.inPlan
                          ? "Add this course to the timetable before locking it"
                          : classCode
                            ? `${lockedCourseCodes.has(course.courseCode) ? "Unlock" : "Lock"} selected subclass for Smart select`
                            : "Choose a subclass before locking it"
                      }
                      onClick={() => onCourseLockToggle(course.courseCode)}
                    >
                      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="4.5" y="10" width="15" height="11" rx="2" />
                        <path d={lockedCourseCodes.has(course.courseCode) ? "M8 10V7a4 4 0 0 1 8 0v3" : "M8 10V7a4 4 0 0 1 7.5-2"} />
                      </svg>
                    </button>
                  </div>
                  <button
                    type="button"
                    className="wishlist-row-button"
                    disabled={isUnavailable}
                    aria-label={`Choose a subclass for ${course.courseCode}. ${course.availabilityKnown === false ? "Availability unknown until timetable import" : course.isKnownCourse === false ? "Unknown course" : getOfferingLabel(course.offeredSemesters)}`}
                    title={isUnavailable ? undefined : `Choose a subclass for ${course.courseCode}`}
                    onClick={() => onShowSubclasses(course.courseCode)}
                  >
                    <span className="subclass-option-details">
                      <strong>
                        {course.courseCode} {classCode && <span>{classCode}</span>}
                      </strong>
                      <span>
                        {course.isKnownCourse === false ? "Not in catalog" : course.courseName}
                        {hasBlockedSubclass && " · Selected subclass conflicts with unavailable time"}
                      </span>
                    </span>
                  </button>
                  <div className="wishlist-row-actions">
                    <OfferingTags
                      offeredSemesters={course.offeredSemesters}
                      isKnownCourse={course.isKnownCourse !== false}
                      availabilityKnown={course.availabilityKnown !== false}
                    />
                    <button
                      type="button"
                      className="wishlist-drag-handle"
                      aria-label={`Reorder ${course.courseCode}. Drag it, or press the up and down arrow keys.`}
                      title="Drag to reorder"
                      onKeyDown={(event) => handleGripKeyDown(event, course.courseCode)}
                    >
                      <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
                        <circle cx="8.5" cy="5.5" r="1.9" />
                        <circle cx="15.5" cy="5.5" r="1.9" />
                        <circle cx="8.5" cy="12" r="1.9" />
                        <circle cx="15.5" cy="12" r="1.9" />
                        <circle cx="8.5" cy="18.5" r="1.9" />
                        <circle cx="15.5" cy="18.5" r="1.9" />
                      </svg>
                    </button>
                  </div>
                </div>
              </Fragment>
            );
          })}
          {isDragging && drag.insertIndex === courses.length - 1 && (
            <div
              key={drag.insertIndex}
              className="wishlist-drop-placeholder"
              style={{ height: drag.height }}
              aria-hidden="true"
            />
          )}
        </div>
        <p className="wishlist-visually-hidden" role="status">
          {reorderMessage}
        </p>
        {draggedCourse && (
          <div
            className="wishlist-drag-preview"
            ref={previewRef}
            aria-hidden="true"
            style={{ width: drag.width, height: drag.height }}
          >
            <span className="subclass-option-details">
              <strong>
                {draggedCourse.courseCode}{" "}
                {subclassByCourse.has(draggedCourse.courseCode) && (
                  <span>{subclassByCourse.get(draggedCourse.courseCode)}</span>
                )}
              </strong>
              <span>
                {draggedCourse.isKnownCourse === false ? "Not in catalog" : draggedCourse.courseName}
              </span>
            </span>
            <OfferingTags
              offeredSemesters={draggedCourse.offeredSemesters}
              isKnownCourse={draggedCourse.isKnownCourse !== false}
              availabilityKnown={draggedCourse.availabilityKnown !== false}
            />
          </div>
        )}
      </div>
    </section>
  );
}

export default CourseWishlist;
