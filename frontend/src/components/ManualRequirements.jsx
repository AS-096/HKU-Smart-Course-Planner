import { useDeferredValue, useId, useMemo, useRef, useState } from "react";
import { COURSE_CREDITS } from "../utils/smartSelect";
import { manualRequirementCreditStep, prepareManualRequirement } from "../utils/manualRequirements";
import CourseDetailsHint from "./CourseDetailsHint";
import HelpHint from "./HelpHint";
import VirtualizedOptionList from "./VirtualizedOptionList";

export default function ManualRequirements({ groups, courses, activeCourseCodes, onCoursesChange, onSave, onDelete }) {
  const creditsId = useId();
  const formRef = useRef(null);
  const nameInputRef = useRef(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState("");
  const [credits, setCredits] = useState(String(COURSE_CREDITS));
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [matchCode, setMatchCode] = useState(true);
  const [matchName, setMatchName] = useState(true);
  const [wishlistOnly, setWishlistOnly] = useState(false);
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const activeCourses = useMemo(() => new Set(activeCourseCodes), [activeCourseCodes]);
  const normalizedQuery = deferredQuery.trim().toLowerCase();
  const matches = useMemo(() => courses.filter((course) => {
    if (wishlistOnly && !activeCourses.has(course.courseCode)) return false;
    if (!normalizedQuery) return true;
    const inCode = matchCode && String(course.courseCode ?? "").toLowerCase().includes(normalizedQuery);
    const inName = matchName && String(course.courseName ?? "").toLowerCase().includes(normalizedQuery);
    return inCode || inName;
  }), [courses, normalizedQuery, matchCode, matchName, wishlistOnly, activeCourses]);
  const byCode = useMemo(() => new Map(courses.map((course) => [course.courseCode, course])), [courses]);
  const creditStep = manualRequirementCreditStep(selected, byCode);
  const editingGroup = editingId ? groups.find((group) => group.id === editingId) : null;
  const showForm = isFormOpen || Boolean(editingId);

  function reset() {
    setIsFormOpen(false);
    setEditingId(null);
    setName("");
    setCredits(String(COURSE_CREDITS));
    setQuery("");
    setSelected([]);
    setError("");
  }

  function openCreateForm() {
    setEditingId(null);
    setName("");
    setCredits(String(COURSE_CREDITS));
    setQuery("");
    setSelected([]);
    setError("");
    setNotice("");
    setIsFormOpen(true);
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      nameInputRef.current?.focus({ preventScroll: true });
    });
  }

  function edit(group) {
    setIsFormOpen(true);
    setEditingId(group.id);
    setName(group.name);
    setCredits(String(group.creditsNeeded));
    setSelected(group.courses);
    setQuery("");
    setError("");
    setNotice("");
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      nameInputRef.current?.focus({ preventScroll: true });
    });
  }

  function submit(event) {
    event.preventDefault();
    const amount = Number(credits);
    if (!selected.length) {
      setError("Select at least one course.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Credits needed must be a positive number.");
      return;
    }
    const group = prepareManualRequirement({ id: editingId, name, creditsNeeded: amount, courses: selected }, groups, byCode);
    if (group.creditsNeeded <= 0) {
      setError("Selected courses must provide credits.");
      return;
    }
    onSave(group);
    reset();
    setNotice(group.creditsNeeded < amount ? `Credits reduced to ${group.creditsNeeded} to match the courses in this group.` : "");
  }

  function stepCredits(direction) {
    const current = Number(credits);
    const next = (Number.isFinite(current) ? current : 0) + direction * creditStep;
    if (Number.isFinite(next) && next > 0) setCredits(String(next));
  }

  function toggleCourseSelection(courseCode) {
    setError("");
    setSelected((current) => current.includes(courseCode)
      ? current.filter((code) => code !== courseCode)
      : [...current, courseCode]);
  }

  return (
    <section className="picker-wizard manual-requirements" aria-labelledby="manual-title">
      <div className="manual-heading">
        <div className="picker-wizard-title-group">
          <h2 id="manual-title">Manual Picker</h2>
          <HelpHint label="Manual Picker help" popoverClassName="manual-help-popover">
            <span>Make your own requirement groups, with or without a degree audit.</span>
            <span>Smart Select counts each course's credits toward one eligible requirement.</span>
          </HelpHint>
        </div>
        <span className="manual-group-count">{groups.length} {groups.length === 1 ? "group" : "groups"}</span>
      </div>
      {groups.length === 0 && !showForm && (
        <p className="manual-empty-state">No custom groups yet. Select <strong>Create group</strong> to add one.</p>
      )}
      {groups.length > 0 && (
        <ul className={`manual-group-list${showForm ? " manual-group-list-with-form" : ""}`}>
          {groups.map((group) => {
            const selectable = group.courses.filter((code) => byCode.has(code));
            const selectedCount = selectable.filter((code) => activeCourses.has(code)).length;
            const allSelected = selectable.length > 0 && selectedCount === selectable.length;
            const isEditing = editingId === group.id;
            return (
            <li key={group.id} className={isEditing ? "manual-group-editing" : undefined}>
              <div className="manual-group-heading">
                <label className="manual-group-title">
                  <input type="checkbox" checked={allSelected} disabled={!selectable.length}
                    aria-label={`Put ${group.name} courses on the wishlist`}
                    ref={(input) => { if (input) input.indeterminate = selectedCount > 0 && !allSelected; }}
                    onChange={() => onCoursesChange(selectable, !allSelected)} />
                  <strong>{group.name}</strong>
                </label>
                <div className="manual-group-actions">
                  <button type="button" className="manual-edit-button"
                    aria-label={`Edit ${group.name}`} aria-pressed={isEditing}
                    onClick={() => edit(group)}>
                    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M12 20h9M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
                    </svg>
                    <span>{isEditing ? "Editing" : "Edit"}</span>
                  </button>
                  <button type="button" className="manual-delete-button"
                    aria-label={`Delete ${group.name}`}
                    onClick={() => { onDelete(group.id); setNotice(""); if (isEditing) reset(); }}>
                    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" />
                    </svg>
                    <span>Remove</span>
                  </button>
                </div>
              </div>
              <div className="manual-group-courses" style={{ "--course-count": group.courses.length }}>
                {group.courses.map((code) => {
                  const course = byCode.get(code);
                  const isSelected = activeCourses.has(code);
                  return (
                    <span className={`audit-course-option${isSelected ? " audit-course-option-on" : ""}${course ? "" : " audit-course-option-unoffered"}`} key={code}>
                      <CourseDetailsHint course={course} courseCode={code} />
                      <button type="button" className="audit-course-code" aria-pressed={isSelected}
                        aria-label={`Toggle ${code} on the wishlist`} disabled={!course}
                        title={course ? `Toggle ${code} on the wishlist` : "Unknown course"}
                        onClick={() => onCoursesChange([code], !isSelected)}>{code}</button>
                    </span>
                  );
                })}
              </div>
            </li>
            );
          })}
        </ul>
      )}
      {!showForm && (
        <div className="manual-create-row">
          <button type="button" className="manual-primary-button manual-create-button" onClick={openCreateForm}>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.5v9M3.5 8h9" /></svg>
            Create group
          </button>
        </div>
      )}
      {showForm && (
        <form ref={formRef} className={`manual-requirements-form${editingId ? " manual-requirements-form-editing" : ""}`}
          onSubmit={submit} noValidate>
          <div className="manual-form-heading">
            <h3>{editingGroup ? `Editing ${editingGroup.name}` : "Create a group"}</h3>
            {editingId && <span className="manual-editing-badge">Editing mode</span>}
          </div>
          <div className="manual-fields">
            <div className="manual-name-field">
              <input ref={nameInputRef} value={name} aria-label="Group name (optional)"
                onChange={(event) => setName(event.target.value)} placeholder="Name it..." />
            </div>
          </div>
          <div className="subclass-search-field manual-search-field">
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
            <input type="search" className="subclass-search" aria-label="Find courses" value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.preventDefault();
                else if (event.key === "Escape" && query) {
                  event.preventDefault();
                  setQuery("");
                }
              }}
              placeholder={matchCode && matchName
                ? "Search course code or name"
                : matchCode
                  ? "Search course code"
                  : "Search course name"} />
          </div>
          <div className="course-filter-bar manual-filter-bar">
            <span className="manual-filter-caption">Match:</span>
            <div className="course-filter-options" role="group" aria-label="Search filters">
              <button
                type="button"
                className="course-filter-button manual-filter-toggle"
                aria-label="Match course code"
                aria-pressed={matchCode}
                title={matchCode && !matchName ? "At least one of Code or Name must stay on" : "Match search against course code"}
                onClick={() => {
                  if (matchCode && !matchName) return;
                  setMatchCode((current) => !current);
                }}
              >
                <span className="course-filter-tag">Code</span>
              </button>
              <button
                type="button"
                className="course-filter-button manual-filter-toggle"
                aria-label="Match course name"
                aria-pressed={matchName}
                title={matchName && !matchCode ? "At least one of Code or Name must stay on" : "Match search against course name"}
                onClick={() => {
                  if (matchName && !matchCode) return;
                  setMatchName((current) => !current);
                }}
              >
                <span className="course-filter-tag">Name</span>
              </button>
              <span className="manual-filter-divider" aria-hidden="true" />
              <svg className="course-filter-icon" aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
                <path d="M4 5h16l-6.5 7.5v5L10.5 19v-6.5L4 5Z" />
              </svg>
              <button
                type="button"
                className="course-filter-button manual-wishlist-filter"
                aria-label="Show only courses in wishlist"
                aria-pressed={wishlistOnly}
                title="Limit list to courses currently in your wishlist"
                onClick={() => setWishlistOnly((current) => !current)}
              >
                <span className="course-filter-tag">In wishlist</span>
              </button>
            </div>
          </div>
          <div className="manual-results-wrap">
            <VirtualizedOptionList
              items={matches}
              ariaBusy={query !== deferredQuery}
              ariaLabel="Matching courses"
              className="manual-course-results"
              emptyMessage={wishlistOnly ? "No matching courses in wishlist." : "No matching courses."}
              isActive={showForm}
              resetKey={`${normalizedQuery}|${matchCode}|${matchName}|${wishlistOnly}`}
              rowHeight={46}
              renderItem={(course) => {
                const isChecked = selected.includes(course.courseCode);
                return (
                  <label className={isChecked ? "manual-course-result-selected" : undefined}>
                    <input type="checkbox" checked={isChecked}
                      onChange={() => toggleCourseSelection(course.courseCode)} />
                    <span className="manual-course-result-text">
                      <strong>{course.courseCode}</strong> {course.courseName}
                    </span>
                  </label>
                );
              }}
            />
          </div>
          <div className="manual-selected">
            <div className="manual-selected-header">
              <strong>Courses in group <span>({selected.length})</span></strong>
              {selected.length > 1 && (
                <button type="button" className="manual-clear-selected" onClick={() => setSelected([])}>
                  Clear all
                </button>
              )}
            </div>
            <div className="manual-selected-courses" style={selected.length ? { "--course-count": selected.length } : undefined}>
              {selected.length ? selected.map((code) => (
                <button type="button" className="manual-course-chip" key={code}
                  aria-label={`Remove ${code} from group`}
                  title={byCode.get(code)?.courseName || "Course no longer in catalog"}
                  onClick={() => toggleCourseSelection(code)}>
                  {code} <span aria-hidden="true">×</span>
                </button>
              )) : <span className="manual-empty">Search and select courses above.</span>}
            </div>
          </div>
          <div className="manual-credit-field">
            <label htmlFor={creditsId} className="manual-credit-label">
              <span aria-hidden="true">#</span> Credits needed
            </label>
            <span className="smart-select-stepper manual-credit-stepper">
              <button type="button" aria-label="Decrease credits needed"
                disabled={Number(credits) <= creditStep} onClick={() => stepCredits(-1)}>
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10" /></svg>
              </button>
              <input id={creditsId} type="number" min="0" step={creditStep} inputMode="decimal"
                aria-label="Credits needed"
                value={credits} onChange={(event) => { setCredits(event.target.value); setError(""); }} />
              <button type="button" aria-label="Increase credits needed" onClick={() => stepCredits(1)}>
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>
              </button>
            </span>
          </div>
          {error && <p className="picker-error manual-form-error" role="alert">{error}</p>}
          <div className="manual-form-actions">
            <button type="button" className="manual-secondary-button" onClick={reset}>
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
              <span>Cancel</span>
            </button>
            <button type="submit" className="manual-primary-button">
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d={editingId ? "M5 12.5 9.5 17 19 7" : "M12 5v14M5 12h14"} />
              </svg>
              <span>{editingId ? "Save group" : "Add group"}</span>
            </button>
          </div>
        </form>
      )}
      {notice && <p className="manual-save-notice" role="status">{notice}</p>}
    </section>
  );
}
