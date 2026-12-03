import { useDeferredValue, useMemo, useState } from "react";
import useAvailabilityFilters from "../hooks/useAvailabilityFilters";
import AvailabilityFilters from "./AvailabilityFilters";
import ClearSelectionButton from "./ClearSelectionButton";
import CourseDetailsHint from "./CourseDetailsHint";
import HelpHint from "./HelpHint";
import OfferingTags from "./OfferingTags";
import VirtualizedOptionList from "./VirtualizedOptionList";

function CoursePicker({
  semester,
  isActive,
  activeCourseCodes,
  onCourseToggle,
  onClearCourses,
  courses,
  status,
  error,
  timetableReady,
  onOpenSettings,
}) {
  const [search, setSearch] = useState("");
  // Keep typing responsive by letting the potentially large result filter lag behind input.
  const deferredSearch = useDeferredValue(search);
  const [filters, setFilters] = useAvailabilityFilters(semester);
  const normalizedSearch = deferredSearch.trim().toLowerCase();
  const visibleCourses = useMemo(
    () => {
      if (!timetableReady) return [];
      return courses.filter((course) => {
        const offeredSemesters = Array.isArray(course.offeredSemesters)
          ? course.offeredSemesters.map(String)
          : [];
        const isOffered = offeredSemesters.length > 0;
        const matchesSemester = course.availabilityKnown === false ? true : isOffered
          ? (filters.semester1 && offeredSemesters.includes("1")) ||
            (filters.semester2 && offeredSemesters.includes("2"))
          : filters.notOffered;
        const matchesSelected = !filters.selected || activeCourseCodes.includes(course.courseCode);
        const matchesSearch = [course.courseCode, course.courseName]
          .some((value) => String(value ?? "").toLowerCase().includes(normalizedSearch));
        return matchesSemester &&
          matchesSelected &&
          matchesSearch;
      });
    },
    [courses, normalizedSearch, filters, activeCourseCodes, timetableReady],
  );

  return (
    <section className="subclass-picker course-picker" aria-labelledby="course-picker-title">
      <div className="subclass-picker-heading">
        <div className="picker-heading-title">
          <h2 id="course-picker-title">Pick courses</h2>
          <HelpHint label="Pick courses help">
            Select courses to add them to your wishlist. Removing a course also removes its
            wishlisted and selected subclasses.
          </HelpHint>
        </div>
        {status === "ready" && (
          <div className="picker-heading-actions">
            <span className="selection-count" aria-live="polite">
              {activeCourseCodes.length} selected
            </span>
            <ClearSelectionButton
              label="Clear all selected courses"
              confirmation="Remove all selected courses? This will also clear your wishlist, selected subclasses, and timetable."
              disabled={activeCourseCodes.length === 0}
              onClear={onClearCourses}
            />
          </div>
        )}
      </div>

      {status === "loading" && <p role="status">Loading courses...</p>}
      {status === "error" && <p className="picker-error" role="alert">{error}</p>}

      {status === "ready" && (
        <>
          <div className="subclass-search-field">
            <svg
              className="subclass-search-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-4-4" />
            </svg>
            <input
              id="course-search"
              className="subclass-search"
              type="search"
              autoComplete="off"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Course code/name..."
            />
          </div>
          <AvailabilityFilters
            filters={filters}
            setFilters={setFilters}
            itemName="course"
            showNotOffered
          />
          <VirtualizedOptionList
            items={visibleCourses}
            ariaBusy={search !== deferredSearch}
            ariaLabel="Available courses"
            emptyMessage={timetableReady ? "No courses match this search or have an available subclass." : (
              <span className="course-import-notice">
                Availability unknown.{" "}
                <button type="button" onClick={onOpenSettings}>Import a timetable in Settings</button>
              </span>
            )}
            isActive={isActive}
            resetKey={normalizedSearch}
            renderItem={(course) => {
              const offeredSemesters = Array.isArray(course.offeredSemesters)
                ? course.offeredSemesters
                : [];
              const isOffered = offeredSemesters.length > 0 || course.availabilityKnown === false;

              return (
                <label
                  className={`subclass-option${isOffered ? "" : " course-option-unoffered"}`}
                  key={course.courseCode}
                >
                  <input
                    type="checkbox"
                    checked={activeCourseCodes.includes(course.courseCode)}
                    disabled={!isOffered}
                    onChange={() => onCourseToggle(course)}
                  />
                  <span className="course-option-content">
                    <span className="subclass-option-details">
                      <span className="subclass-code-row">
                        <CourseDetailsHint course={course} />
                        <strong>{course.courseCode}</strong>
                      </span>
                      <span>{course.courseName}</span>
                    </span>
                    <OfferingTags offeredSemesters={offeredSemesters} availabilityKnown={course.availabilityKnown !== false} />
                  </span>
                </label>
              );
            }}
          />
        </>
      )}
    </section>
  );
}

export default CoursePicker;