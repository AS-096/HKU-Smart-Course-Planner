import { useId, useMemo, useState } from "react";
import { COURSE_CREDITS } from "../utils/smartSelect";
import { prepareManualRequirement } from "../utils/manualRequirements";
import CourseDetailsHint from "./CourseDetailsHint";
import HelpHint from "./HelpHint";

export default function ManualRequirements({ groups, courses, activeCourseCodes, onCoursesChange, onSave, onDelete }) {
  const creditsId = useId();
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState("");
  const [credits, setCredits] = useState(String(COURSE_CREDITS));
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const activeCourses = useMemo(() => new Set(activeCourseCodes), [activeCourseCodes]);
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return [];
    return courses.filter((course) =>
      `${course.courseCode} ${course.courseName}`.toLowerCase().includes(term)).slice(0, 30);
  }, [courses, query]);
  const byCode = useMemo(() => new Map(courses.map((course) => [course.courseCode, course])), [courses]);

  function reset() {
    setEditingId(null);
    setName("");
    setCredits(String(COURSE_CREDITS));
    setQuery("");
    setSelected([]);
    setError("");
  }

  function edit(group) {
    setEditingId(group.id);
    setName(group.name);
    setCredits(String(group.creditsNeeded));
    setSelected(group.courses);
    setQuery("");
    setError("");
    setNotice("");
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
    const group = prepareManualRequirement({ id: editingId, name, creditsNeeded: amount, courses: selected }, groups);
    onSave(group);
    reset();
    setNotice(group.creditsNeeded < amount ? `Credits reduced to ${group.creditsNeeded} to match the courses in this group.` : "");
  }

  function stepCredits(direction) {
    const current = Number(credits);
    const next = (Number.isFinite(current) ? current : 0) + direction * COURSE_CREDITS;
    if (Number.isFinite(next) && next > 0) setCredits(String(next));
  }

  return (
    <section className="picker-wizard manual-requirements" aria-labelledby="manual-title">
      <div className="manual-heading">
        <div className="picker-wizard-title-group">
          <h2 id="manual-title">Manual Picker</h2>
          <HelpHint label="Manual Picker help" popoverClassName="manual-help-popover">
            <span>Make your own requirement groups, with or without a degree audit.</span>
            <span>Smart Select counts each course as {COURSE_CREDITS} credits toward one eligible requirement.</span>
          </HelpHint>
        </div>
        <span className="manual-group-count">{groups.length} {groups.length === 1 ? "group" : "groups"}</span>
      </div>
      {groups.length > 0 && (
        <ul className="manual-group-list">
          {groups.map((group) => {
            const selectable = group.courses.filter((code) => byCode.has(code));
            const selectedCount = selectable.filter((code) => activeCourses.has(code)).length;
            const allSelected = selectable.length > 0 && selectedCount === selectable.length;
            return (
            <li key={group.id}>
              <div className="manual-group-heading">
                <label className="manual-group-title">
                  <input type="checkbox" checked={allSelected} disabled={!selectable.length}
                    aria-label={`Put ${group.name} courses on the wishlist`}
                    ref={(input) => { if (input) input.indeterminate = selectedCount > 0 && !allSelected; }}
                    onChange={() => onCoursesChange(selectable, !allSelected)} />
                  <strong>{group.name}</strong>
                  <span className="manual-credit-tag">{group.creditsNeeded} credits</span>
                </label>
                <div className="manual-group-actions">
                  <button type="button" aria-label={`Edit ${group.name}`} onClick={() => edit(group)}>Edit</button>
                  <button type="button" aria-label={`Delete ${group.name}`} onClick={() => { onDelete(group.id); if (editingId === group.id) reset(); }}>Delete</button>
                </div>
              </div>
              <div className="manual-group-courses">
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
      <form className="manual-requirements-form" onSubmit={submit} noValidate>
        <div className="manual-form-heading">
          <h3>{editingId ? "Edit group" : "Create a group"}</h3>
        </div>
        <div className="manual-fields">
          <label>Group name (optional) <input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Major electives" /></label>
          <div className="manual-credit-field">
            <label htmlFor={creditsId}>Credits needed</label>
            <span className="smart-select-stepper manual-credit-stepper">
              <button type="button" aria-label="Decrease credits needed"
                disabled={Number(credits) <= COURSE_CREDITS} onClick={() => stepCredits(-1)}>
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10" /></svg>
              </button>
              <input id={creditsId} type="number" min="0" step={COURSE_CREDITS} inputMode="decimal"
                value={credits} onChange={(event) => setCredits(event.target.value)} />
              <button type="button" aria-label="Increase credits needed" onClick={() => stepCredits(1)}>
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>
              </button>
            </span>
          </div>
        </div>
        <label className="manual-search-label">Find courses <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search course code or name" /></label>
        {query.trim() && (
          <ul className="manual-course-results">
            {matches.map((course) => (
              <li key={course.courseCode}>
                <label>
                  <input type="checkbox" checked={selected.includes(course.courseCode)}
                    onChange={() => setSelected((current) => current.includes(course.courseCode)
                      ? current.filter((code) => code !== course.courseCode) : [...current, course.courseCode])} />
                  <span><strong>{course.courseCode}</strong> {course.courseName}</span>
                </label>
              </li>
            ))}
            {!matches.length && <li className="manual-empty">No matching courses.</li>}
          </ul>
        )}
        <div className="manual-selected">
          <strong>Courses in group <span>({selected.length})</span></strong>
          <div className="manual-selected-courses">
            {selected.length ? selected.map((code) => (
              <button type="button" className="manual-course-chip" key={code}
                aria-label={`Remove ${code} from group`}
                title={byCode.get(code)?.courseName || "Course no longer in catalog"}
                onClick={() => setSelected((current) => current.filter((item) => item !== code))}>
                {code} <span aria-hidden="true">×</span>
              </button>
            )) : <span className="manual-empty">Search and select courses above.</span>}
          </div>
        </div>
        {error && <p className="picker-error" role="alert">{error}</p>}
        <div className="manual-form-actions">
          <button type="submit" className="manual-primary-button">{editingId ? "Save group" : "Add group"}</button>
          {editingId && <button type="button" className="manual-secondary-button" onClick={reset}>Cancel</button>}
        </div>
      </form>
      {notice && <p className="manual-save-notice" role="status">{notice}</p>}
    </section>
  );
}
