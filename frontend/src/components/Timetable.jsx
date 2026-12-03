import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import CourseBlock from "./CourseBlock";
import TimeBlockingDialog from "./TimeBlockingDialog";
import TimetableExportButton from "./TimetableExportButton";
import { formatTime, timeToMinutes } from "../utils/time";
import blocksClash from "../utils/blocksClash";
import {
  blockPlacement,
  timeSlots,
  timetableEndMinutes,
  weekdays,
} from "../utils/timetableLayout";

function courseKey(course) {
  // Stable identity lets presence records survive renders and match animation events.
  return `${course.day}-${course.startTime}-${course.name}-${course.subclass}`;
}

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false)
  );
}

function clockTime(minutes) {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

const TimetableSlots = memo(function TimetableSlots({ onAddBlockedTime, interactive }) {
  return timeSlots.map((slot, rowIndex) => (
    <Fragment key={slot.id}>
      <div className="time-cell" style={{ gridColumn: 1, gridRow: rowIndex + 1 }}>
        {slot.label}
      </div>
      {weekdays.map((day, dayIndex) => {
        return (
          <div
            key={`${day}-${slot.id}`}
            className="slot-cell"
            style={{ gridColumn: dayIndex + 2, gridRow: rowIndex + 1 }}
            role={interactive ? "button" : undefined}
            tabIndex={interactive ? 0 : undefined}
            aria-label={interactive ? `Add blocked time on ${day} at ${formatTime(slot.minutes)}` : undefined}
            data-day={day}
            data-time={slot.id}
            onClick={interactive ? () => onAddBlockedTime(day, slot) : undefined}
            onKeyDown={interactive ? (event) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              onAddBlockedTime(day, slot);
            } : undefined}
          >
            <span className="slot-cell-hint" aria-hidden="true">+</span>
          </div>
        );
      })}
    </Fragment>
  ));
});

function Timetable({
  courses = [],
  exportCourses = courses,
  isPlanPreview = false,
  previewCourses = [],
  collisionCourses = [],
  blockedTimes = [],
  blockedTimesError = "",
  blockedTimesNotice = "",
  onBlockedTimeSave,
  onBlockedTimeRemove,
  semester,
  schoolDates,
  compactPreview = false,
}) {
  const [presenceRecords, setPresenceRecords] = useState(() =>
    courses.map((course) => ({
      key: courseKey(course),
      course,
      phase: "normal",
      token: 0,
    })),
  );
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);
  const [activeBlockedTime, setActiveBlockedTime] = useState(null);
  const previousSemester = useRef(semester);
  const animationToken = useRef(0);
  const handleAddBlockedTime = useCallback((day, slot) => {
    setActiveBlockedTime({
      blockedTime: {
        dayOfWeek: day,
        semester: String(semester),
        startTime: slot.id,
        endTime: clockTime(Math.min(slot.minutes + 60, timetableEndMinutes)),
        name: "",
        description: "",
      },
      index: null,
    });
  }, [semester]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) {
      return undefined;
    }

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateReducedMotion = (event) => setReducedMotion(event.matches);

    if (motionQuery.addEventListener) {
      motionQuery.addEventListener("change", updateReducedMotion);
      return () => motionQuery.removeEventListener("change", updateReducedMotion);
    }

    motionQuery.addListener(updateReducedMotion);
    return () => motionQuery.removeListener(updateReducedMotion);
  }, []);

  useLayoutEffect(() => {
    const semesterChanged = previousSemester.current !== semester;
    previousSemester.current = semester;

    // Semester switches use the section crossfade; reduced motion skips presence delays.
    if (semesterChanged || reducedMotion) {
      setPresenceRecords(
        courses.map((course) => ({
          key: courseKey(course),
          course,
          phase: "normal",
          token: 0,
        })),
      );
      return;
    }

    setPresenceRecords((currentRecords) => {
      const selectedCourses = new Map(courses.map((course) => [courseKey(course), course]));
      const existingRecords = new Map(currentRecords.map((record) => [record.key, record]));
      const nextRecords = courses.map((course) => {
        const key = courseKey(course);
        const existing = existingRecords.get(key);
        if (!existing) {
          return {
            key,
            course,
            phase: "entering",
            token: ++animationToken.current,
          };
        }

        if (existing.phase === "exiting") {
          return {
            key,
            course,
            phase: "entering",
            token: ++animationToken.current,
          };
        }

        return { ...existing, course };
      });

      for (const record of currentRecords) {
        if (!selectedCourses.has(record.key)) {
          nextRecords.push(
            record.phase === "exiting"
              ? record
              : {
                  ...record,
                  phase: "exiting",
                  token: ++animationToken.current,
                },
          );
        }
      }

      return nextRecords;
    });
  }, [courses, semester, reducedMotion]);

  function handlePresenceAnimationEnd(key, phase, token) {
    setPresenceRecords((records) => {
      const record = records.find((item) => item.key === key);
      if (!record || record.phase !== phase || record.token !== token) {
        return records;
      }

      // Tokens invalidate completion events from an animation that was cancelled or restarted.
      if (phase === "exiting") {
        return records.filter((item) => item.key !== key);
      }

      if (phase === "entering") {
        return records.map((item) =>
          item.key === key ? { ...item, phase: "normal", token: 0 } : item,
        );
      }

      return records;
    });
  }

  // A hovered subclass that is already on the timetable has nothing new to ghost.
  const displayedBlocks = presenceRecords.filter((record) => record.phase !== "exiting");
  const displayedKeys = new Set(displayedBlocks.map((record) => record.key));
  const previewBlocks = previewCourses.filter((course) => !displayedKeys.has(courseKey(course)));
  const blockedBlocks = blockedTimes.map((blockedTime, index) => ({
    key: `${blockedTime.index ?? index}-${blockedTime.dayOfWeek}-${blockedTime.startTime}`,
    blockedTime,
    index: blockedTime.index ?? index,
    course: {
      name: blockedTime.name || "Blocked time",
      subclass: "",
      day: blockedTime.dayOfWeek,
      startTime: blockedTime.startTime,
      endTime: blockedTime.endTime,
      venue: blockedTime.description || "",
    },
  }));

  return (
    <section id={compactPreview ? undefined : "timetable"} className="timetable-section" aria-label="Weekly timetable">
      {isPlanPreview && <p className="time-block-status" role="status">Previewing a Smart Select combination. Your selections have not changed.</p>}
      <div className="timetable-scroll-container">
        <div className={`timetable-header timetable-header-semester-${semester}`}>
          <div className="time-header">Sem {semester}</div>
          {weekdays.map((day) => (
            <div key={day} className="day-header">
              {day}
            </div>
          ))}
        </div>

        <div className="timetable-grid">
          <TimetableSlots
            onAddBlockedTime={handleAddBlockedTime}
            interactive={!compactPreview}
          />
          {blockedBlocks.map(({ key, course, index, blockedTime }) => {
            const placement = blockPlacement(course);
            if (!placement) return null;

            return (
              <CourseBlock
                key={`blocked-${key}`}
                name={course.name}
                day={course.day}
                subclass=""
                startTime={course.startTime}
                endTime={course.endTime}
                venue={course.venue}
                gridColumn={placement.gridColumn}
                gridRow={placement.gridRow}
                isBlocked
                onClick={() => setActiveBlockedTime({ blockedTime, index })}
              />
            );
          })}
          {presenceRecords.map(({ key, course, phase, token }) => {
            const placement = blockPlacement(course);
            if (!placement) return null;
            const clashes =
              courses.some(
                (otherCourse) =>
                  otherCourse.name !== course.name && blocksClash(course, otherCourse),
              ) ||
              blockedTimes.some((blockedTime) => blocksClash(course, {
                day: blockedTime.dayOfWeek,
                startTime: blockedTime.startTime,
                endTime: blockedTime.endTime,
              }));

            // Stretch the class over every box from its start time to its end time.
            return (
              <CourseBlock
                key={key}
                name={course.name}
                day={course.day}
                subclass={course.subclass}
                startTime={course.startTime}
                endTime={course.endTime}
                venue={course.venue}
                gridColumn={placement.gridColumn}
                gridRow={placement.gridRow}
                presenceKey={key}
                presencePhase={phase === "normal" ? null : phase}
                presenceToken={token}
                onPresenceAnimationEnd={handlePresenceAnimationEnd}
                clashes={clashes}
              />
            );
          })}
          {/* Hovering on a subclass in Choose Subclasses previews ghost the blocks on the timetable. */}
          {previewBlocks.map((course) => {
            const placement = blockPlacement(course);
            if (!placement) return null;

            const clashes = collisionCourses.some(
              (selectedCourse) =>
                course.name !== selectedCourse.name && blocksClash(course, selectedCourse),
            ) || blockedTimes.some((blockedTime) => blocksClash(course, {
              day: blockedTime.dayOfWeek,
              startTime: blockedTime.startTime,
              endTime: blockedTime.endTime,
            }));

            return (
              <CourseBlock
                key={`preview-${courseKey(course)}`}
                name={course.name}
                day={course.day}
                subclass={course.subclass}
                startTime={course.startTime}
                endTime={course.endTime}
                venue={course.venue}
                gridColumn={placement.gridColumn}
                gridRow={placement.gridRow}
                isPreview
                clashes={clashes}
              />
            );
          })}
        </div>
      </div>
      {!compactPreview && (
        <div className="timetable-export-footer">
          <TimetableExportButton
            courses={exportCourses}
            blockedTimes={blockedTimes}
            semester={semester}
            schoolDates={schoolDates}
            compact
          />
        </div>
      )}
      {!compactPreview && blockedTimesError && <p className="time-block-status" role="alert">{blockedTimesError}</p>}
      {!compactPreview && !blockedTimesError && blockedTimesNotice && (
        <p className="time-block-status" role="status">{blockedTimesNotice}</p>
      )}
      {activeBlockedTime && (
        <TimeBlockingDialog
          key={activeBlockedTime.index ?? `new-${activeBlockedTime.blockedTime.dayOfWeek}-${activeBlockedTime.blockedTime.startTime}`}
          blockedTime={activeBlockedTime.blockedTime}
          editIndex={activeBlockedTime.index}
          error={blockedTimesError}
          notice={blockedTimesNotice}
          onClose={() => setActiveBlockedTime(null)}
          onSave={onBlockedTimeSave}
          onRemove={onBlockedTimeRemove}
        />
      )}
    </section>
  );
}

export default Timetable;
