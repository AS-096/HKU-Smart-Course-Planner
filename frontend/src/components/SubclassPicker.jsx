import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import useAvailabilityFilters from "../hooks/useAvailabilityFilters";
import blocksClash from "../utils/blocksClash";
import describeSessions from "../utils/sessionLabel";
import subclassesToTimetableCourses from "../utils/subclassesToTimetableCourses";
import { subclassConflictsWithBlockedTimes } from "../utils/timeBlocking";
import AvailabilityFilters from "./AvailabilityFilters";
import ClearSelectionButton from "./ClearSelectionButton";
import HelpHint from "./HelpHint";
import OfferingTags from "./OfferingTags";
import VirtualizedOptionList from "./VirtualizedOptionList";

function SubclassPicker({
  semester,
  subclasses,
  subclassesStatus: status,
  subclassesError: error,
  blockedTimes,
  isActive,
  pickedCourseCodes,
  selectedSubclasses,
  wishlistedSubclasses,
  focusRequest,
  activePreview,
  onPreviewChange,
  onPinnedPreviewChange,
  onSelectionChange,
  onWishlistSubclassToggle,
}) {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const searchInputRef = useRef(null);
  const previewClearTimeout = useRef(null);
  const pinnedPreviewRef = useRef(null);
  const [pinnedPreviewId, setPinnedPreviewId] = useState(null);
  const [filters, setFilters] = useAvailabilityFilters(semester);

  useEffect(
    () => () => {
      window.clearTimeout(previewClearTimeout.current);
    },
    [],
  );

  function previewSubclass(subclass) {
    window.clearTimeout(previewClearTimeout.current);
    if (pinnedPreviewRef.current !== subclass.subClassId) {
      pinnedPreviewRef.current = null;
      setPinnedPreviewId(null);
      onPinnedPreviewChange(false);
    }
    onPreviewChange(subclass);
  }

  function clearPreviewSoon() {
    window.clearTimeout(previewClearTimeout.current);
    previewClearTimeout.current = window.setTimeout(() => {
      if (pinnedPreviewRef.current === null) onPreviewChange(null);
    }, 120);
  }

  function togglePinnedPreview(subclass) {
    window.clearTimeout(previewClearTimeout.current);
    if (pinnedPreviewRef.current === subclass.subClassId) {
      pinnedPreviewRef.current = null;
      setPinnedPreviewId(null);
      onPreviewChange(null);
      onPinnedPreviewChange(false);
      return;
    }

    pinnedPreviewRef.current = subclass.subClassId;
    setPinnedPreviewId(subclass.subClassId);
    onPreviewChange(subclass);
    onPinnedPreviewChange(true);
  }

  useEffect(() => {
    if (activePreview !== null) return;
    pinnedPreviewRef.current = null;
    setPinnedPreviewId(null);
  }, [activePreview]);

  useEffect(() => {
    if (isActive) return;
    pinnedPreviewRef.current = null;
    setPinnedPreviewId(null);
    window.clearTimeout(previewClearTimeout.current);
  }, [isActive]);

  // Arriving from a wishlist row narrows the list to that course and puts the cursor in the box.
  useEffect(() => {
    if (!focusRequest) return;

    setSearch(focusRequest.courseCode);
    searchInputRef.current?.focus();
  }, [focusRequest]);

  const selectedIds = useMemo(
    () => new Set(selectedSubclasses.map((subclass) => subclass.subClassId)),
    [selectedSubclasses],
  );

  function toggleSubclass(subclassId) {
    const clickedSubclass = subclasses.find((s) => s.subClassId === subclassId);
    if (!clickedSubclass) return;

    const isAlreadySelected = selectedSubclasses.some((s) => s.subClassId === subclassId);

    let nextSelectedSubclasses;
    if (isAlreadySelected) {
      nextSelectedSubclasses = selectedSubclasses.filter((s) => s.subClassId !== subclassId);
    } else {
      nextSelectedSubclasses = [
        ...selectedSubclasses.filter((s) => s.courseCode !== clickedSubclass.courseCode),
        clickedSubclass,
      ];
    }

    onSelectionChange(nextSelectedSubclasses);
  }

  function clearSubclasses() {
    window.clearTimeout(previewClearTimeout.current);
    pinnedPreviewRef.current = null;
    setPinnedPreviewId(null);
    onPreviewChange(null);
    onPinnedPreviewChange(false);
    onSelectionChange([]);
  }

  // filter subclasses based on the search input
  const normalizedSearch = deferredSearch.trim().toLowerCase();
  const subclassesByCourse = useMemo(() => {
    const byCourse = new Map();
    for (const subclass of subclasses) {
      const courseSubclasses = byCourse.get(subclass.courseCode) || [];
      courseSubclasses.push(subclass);
      byCourse.set(subclass.courseCode, courseSubclasses);
    }
    return byCourse;
  }, [subclasses]);

  // Keep chosen blocks grouped by semester so cross-semester options remain independent.
  const selectedBlocks = useMemo(
    () =>
      selectedSubclasses.flatMap((subclass) =>
        subclassesToTimetableCourses([subclass]).map((block) => ({
          ...block,
          courseCode: subclass.courseCode,
          semester: String(subclass.semester),
          subClassId: subclass.subClassId,
        })),
      ),
    [selectedSubclasses],
  );

  // Alternatives replace the current choice for their course, so only other courses count.
  function clashesWithSelected(subclass) {
    if (selectedBlocks.length === 0 || !Array.isArray(subclass.sessions)) return false;

    const rowBlocks = subclassesToTimetableCourses([subclass]);
    return selectedBlocks.some(
      (planned) =>
        planned.courseCode !== subclass.courseCode &&
        planned.semester === String(subclass.semester) &&
        rowBlocks.some((block) => blocksClash(block, planned)),
    );
  }

  const visibleSubclasses = useMemo(() => {
    const candidates = pickedCourseCodes
      .flatMap((courseCode) => subclassesByCourse.get(courseCode) || []);
    return candidates.filter((subclass) => {
        const matchesSearch =
          [subclass.courseCode, subclass.courseName, subclass.classCode]
            .some((value) => String(value ?? "").toLowerCase().includes(normalizedSearch));
        const subclassSemester = String(subclass.semester);
        const matchesSemester = (filters.semester1 && subclassSemester === "1") ||
          (filters.semester2 && subclassSemester === "2");
        const matchesSelected = !filters.selected || selectedIds.has(subclass.subClassId);
        const crashes = clashesWithSelected(subclass) ||
          subclassConflictsWithBlockedTimes(subclass, blockedTimes);
        const matchesCrash = filters.blocked || !crashes;
        return matchesSearch &&
          matchesSemester &&
          matchesSelected &&
          matchesCrash;
      });
  }, [
    pickedCourseCodes,
    subclassesByCourse,
    normalizedSearch,
    selectedIds,
    filters.semester1,
    filters.semester2,
    filters.selected,
    filters.blocked,
    blockedTimes,
    selectedBlocks,
  ]);

  return (
    <section className="subclass-picker" aria-labelledby="subclass-picker-title">
      <div className="subclass-picker-heading">
        <div className="picker-heading-title">
          <h2 id="subclass-picker-title">Pick subclasses</h2>
          <HelpHint label="Pick subclasses help">
            Choose one subclass per course to add it to Selected and the wishlist. Selecting
            another replaces it, even if locked. Use the heart to wishlist alternatives without
            selecting them.
          </HelpHint>
        </div>
        {status === "ready" && (
          <div className="picker-heading-actions">
            <span className="selection-count" aria-live="polite">
              {selectedIds.size} selected
            </span>
            <ClearSelectionButton
              label="Clear all selected subclasses"
              confirmation="Remove all selected subclasses? Their courses will remain in your wishlist but be removed from your plan."
              disabled={selectedIds.size === 0}
              onClear={clearSubclasses}
            />
          </div>
        )}
      </div>
      
      {/* swtiching between states */}
      {status === "loading" && <p role="status">Loading subclasses...</p>}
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
              id="subclass-search"
              className="subclass-search"
              type="search"
              autoComplete="off"
              ref={searchInputRef}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Course code/name/subclass..."
            />
          </div>
          <AvailabilityFilters filters={filters} setFilters={setFilters} itemName="subclass" />
          <VirtualizedOptionList
            items={visibleSubclasses}
            isActive={isActive}
            ariaLabel="Available subclasses"
            emptyMessage={pickedCourseCodes.length === 0
              ? "Pick courses in the Courses tab to see their subclasses."
              : "No subclasses match this search."}
            resetKey={normalizedSearch}
            renderItem={(subclass) => {
              const isOtherSemester = String(subclass.semester) !== semester;
              const clashes = clashesWithSelected(subclass);
              const blocked = subclassConflictsWithBlockedTimes(subclass, blockedTimes);
              const hasConflict = clashes || blocked;
              const isSelected = selectedIds.has(subclass.subClassId);
              const isWishlisted = wishlistedSubclasses.some((item) => item.subClassId === subclass.subClassId);

              return (
                <div
                  className={`subclass-option${isOtherSemester ? " subclass-option-other" : ""}${hasConflict ? " subclass-option-clash" : ""}`}
                  key={subclass.subClassId}
                  title={blocked ? "This subclass overlaps a blocked time." : clashes ? "This subclass conflicts with another selected class." : undefined}
                  onMouseEnter={() => previewSubclass(subclass)}
                  onMouseLeave={clearPreviewSoon}
                >
                  <label className="subclass-option-label">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      aria-label={`Select ${subclass.courseCode} ${subclass.classCode}`}
                      onChange={() => toggleSubclass(subclass.subClassId)}
                      onFocus={() => previewSubclass(subclass)}
                      onBlur={clearPreviewSoon}
                    />
                    <span className="course-option-content">
                      <span className="subclass-option-details">
                        <span className="subclass-code-row">
                          <HelpHint
                            label={`Instructor details for ${subclass.courseCode} ${subclass.classCode}`}
                            icon="info"
                          >
                            <strong className="instructor-hint-title">Instructed by</strong>
                            {Array.isArray(subclass.instructors) && subclass.instructors.length > 0
                              ? subclass.instructors.map((instructor) => (
                                <span className="instructor-hint-name" key={instructor}>{instructor}</span>
                              ))
                              : <span className="instructor-hint-name">Not listed</span>}
                          </HelpHint>
                          <strong>{subclass.courseCode} <span>{subclass.classCode}</span></strong>
                        </span>
                        <span className="subclass-time">{describeSessions(subclass.sessions)}</span>
                      </span>
                      <OfferingTags offeredSemesters={[subclass.semester]} />
                    </span>
                  </label>
                  <button type="button" className="subclass-heart"
                    aria-label={`${isWishlisted ? "Remove" : "Add"} ${subclass.courseCode} ${subclass.classCode} ${isWishlisted ? "from" : "to"} wishlist`}
                    aria-pressed={isWishlisted}
                    onClick={() => onWishlistSubclassToggle(subclass)}>
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill={isWishlisted ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className={`subclass-preview-button subclass-preview-semester-${subclass.semester}`}
                    aria-label={`${pinnedPreviewId === subclass.subClassId ? "Hide" : "Preview"} ${subclass.courseCode} ${subclass.classCode} on timetable`}
                    aria-pressed={pinnedPreviewId === subclass.subClassId}
                    title={`${pinnedPreviewId === subclass.subClassId ? "Hide" : "Preview"} on timetable`}
                    onClick={() => togglePinnedPreview(subclass)}
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" />
                      <circle cx="12" cy="12" r="2.5" />
                    </svg>
                    <span>S{subclass.semester}</span>
                  </button>
                </div>
              );
            }}
          />
        </>
      )}
    </section>
  );
}

export default SubclassPicker;
