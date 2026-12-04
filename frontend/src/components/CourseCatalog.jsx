import { useEffect, useMemo, useRef, useState } from "react";
import {
  formatCourseGroups, mergeCourseCatalog, normalizeCatalogCourse, normalizeCourseCatalog, parseCourseGroups,
} from "../utils/courseCatalog";
import { normalizeCourseCode } from "../utils/timetableImport";
import HelpHint from "./HelpHint";

function draftFor(course) {
  return {
    courseCode: course?.courseCode ?? "",
    courseName: course?.courseName ?? "",
    courseDescription: course?.courseDescription ?? "",
    credits: String(course?.credits ?? 6),
    prerequisites: formatCourseGroups(course?.prerequisiteGroups),
    corequisites: formatCourseGroups(course?.corequisite),
    exclusions: (course?.mutuallyExclusiveCourses ?? []).join(", "),
  };
}

export default function CourseCatalog({
  catalog, courses, defaultCatalog, busy, storageError, recoveryRequired, onSave, isExpanded, onToggleExpanded,
}) {
  const fileRef = useRef(null);
  const formHeadingRef = useRef(null);
  const [mode, setMode] = useState("replace");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState(null);
  const [editingCode, setEditingCode] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    const code = normalizeCourseCode(term);
    return courses.filter((course) => !term || normalizeCourseCode(course.courseCode).includes(code) ||
      course.courseName?.toLowerCase().includes(term));
  }, [courses, query]);
  const catalogCodes = useMemo(() => new Set(catalog.map((course) => normalizeCourseCode(course.courseCode))), [catalog]);
  const unavailable = busy || saving;
  const isEditing = draft !== null;

  useEffect(() => {
    if (isEditing) formHeadingRef.current?.focus();
  }, [isEditing]);

  function startEdit(course) {
    const original = catalog.find((item) => normalizeCourseCode(item.courseCode) === normalizeCourseCode(course.courseCode));
    setEditingCode(course.courseCode);
    setDraft(draftFor(original ?? course));
    setError("");
    setNotice("");
  }

  function startAdd() {
    setEditingCode(null);
    setDraft(draftFor(null));
    setError("");
    setNotice("");
  }

  function exportCatalog() {
    const url = URL.createObjectURL(new Blob([`${JSON.stringify(catalog, null, 2)}\n`], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "courses.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function resetCatalog() {
    if (!window.confirm("Reset the course catalog to the site's original JSON? This will replace your saved catalog and discard all course edits.")) return;
    setError("");
    setNotice("");
    setSaving(true);
    try {
      if (await onSave(defaultCatalog)) {
        setDraft(null);
        setNotice("Course catalog reset to the site default.");
      }
    } catch (caught) {
      setError(`Reset failed: ${caught.message}`);
    } finally {
      setSaving(false);
    }
  }

  async function importCatalog(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    setNotice("");
    setSaving(true);
    try {
      if (recoveryRequired && mode !== "replace") throw new Error("Replace the catalog to recover saved data.");
      const imported = normalizeCourseCatalog(JSON.parse(await file.text()));
      const action = mode === "merge" ? "Merge" : "Replace the current catalog with";
      if (!window.confirm(`${action} ${imported.length} imported course(s)?`)) return;
      const next = mode === "merge" ? mergeCourseCatalog(catalog, imported) : imported;
      if (await onSave(next)) {
        setDraft(null);
        setNotice(`Imported ${imported.length} course(s).`);
      }
    } catch (caught) {
      setError(`Import failed: ${caught.message}`);
    } finally {
      setSaving(false);
      event.target.value = "";
    }
  }

  async function saveCourse(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      if (draft.credits.trim() === "") throw new Error("Credits are required.");
      const source = catalog.find((course) => normalizeCourseCode(course.courseCode) === normalizeCourseCode(editingCode));
      const corequisites = parseCourseGroups(draft.corequisites);
      const course = normalizeCatalogCourse({
        ...source,
        courseCode: draft.courseCode,
        courseName: draft.courseName,
        courseDescription: draft.courseDescription.trim() || null,
        credits: Number(draft.credits),
        prerequisiteGroups: parseCourseGroups(draft.prerequisites),
        corequisite: corequisites.length ? corequisites : null,
        mutuallyExclusiveCourses: draft.exclusions.split(/[,;\n]/).map((code) => code.trim()).filter(Boolean),
      });
      if (!editingCode) course.courseCode = normalizeCourseCode(course.courseCode);
      const code = normalizeCourseCode(course.courseCode);
      if (!editingCode && catalog.some((item) => normalizeCourseCode(item.courseCode) === code)) {
        throw new Error(`Course ${code} already exists. Edit it instead.`);
      }
      const next = source
        ? catalog.map((item) => normalizeCourseCode(item.courseCode) === code ? course : item)
        : [...catalog, course];
      if (await onSave(next)) {
        setDraft(null);
        setNotice(`${course.courseCode} saved.`);
      }
    } catch (caught) {
      setError(`Course could not be saved: ${caught.message}`);
    } finally {
      setSaving(false);
    }
  }

  function update(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
    setError("");
  }

  return (
    <section className={`settings-card advanced-settings${isExpanded ? " settings-card-expanded" : ""}`} aria-labelledby="advanced-settings-title">
      <div className="picker-wizard-title-group">
        <h2 id="advanced-settings-title">
          <button type="button" className="wishlist-panel-toggle settings-panel-toggle"
            aria-expanded={isExpanded} aria-controls="advanced-settings-content" onClick={onToggleExpanded}>
            <svg aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="m4 6 4 4 4-4" /></svg>
            Course catalog
          </button>
        </h2>
        <HelpHint label="Course catalog help">
          Edit course details for this browser. Export your catalog to back it up or share it.
        </HelpHint>
      </div>
      <div
        className={`settings-card-content advanced-settings-content${isEditing ? " advanced-settings-editing" : ""}`}
        id="advanced-settings-content"
        hidden={!isExpanded}
      >
        {storageError && <p className="picker-error" role="alert">{storageError}</p>}
        {error && <p className="picker-error" role="alert">{error}</p>}
        {notice && (
          <div className="advanced-notice" role="status">
            <span>{notice}</span>
            <button type="button" className="advanced-notice-dismiss" aria-label="Dismiss notice" onClick={() => setNotice("")}>
              <svg aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" /></svg>
            </button>
          </div>
        )}
        {!draft && (
          <>
            <details className="advanced-transfer" open={recoveryRequired || undefined}>
              <summary>Import, export, or reset courses.json</summary>
              <div className="advanced-transfer-body">
                <p>Replace the catalog or merge imported courses by code. Export includes your saved edits.</p>
                <div className="advanced-import-row">
                  <label>Import mode
                    <select value={mode} disabled={unavailable} onChange={(event) => setMode(event.target.value)}>
                      <option value="replace">Replace catalog</option>
                      <option value="merge" disabled={recoveryRequired}>Merge by course code</option>
                    </select>
                  </label>
                  <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={importCatalog} />
                  <button type="button" className="advanced-pill-button advanced-primary-button" disabled={unavailable} onClick={() => fileRef.current?.click()}>
                    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M12 16V4m0 0-4 4m4-4 4 4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                    </svg>
                    Import JSON
                  </button>
                </div>
                <div className="advanced-transfer-secondary">
                  <button type="button" className="advanced-pill-button advanced-info-button" disabled={unavailable || recoveryRequired} onClick={exportCatalog}>
                    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M12 4v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                    </svg>
                    Export JSON
                  </button>
                  <button type="button" className="advanced-pill-button advanced-danger-button" disabled={unavailable} onClick={resetCatalog}>
                    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5" />
                    </svg>
                    Reset JSON
                  </button>
                </div>
              </div>
            </details>
            <div className="advanced-course-picker">
              <div className="subclass-search-field advanced-search-field">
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
                  type="search"
                  className="subclass-search"
                  aria-label="Find a course"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search by code or name"
                  disabled={unavailable || recoveryRequired}
                />
              </div>
              <button type="button" className="advanced-pill-button advanced-primary-button" disabled={unavailable || recoveryRequired} onClick={startAdd}>
                <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M8 3.5v9M3.5 8h9" />
                </svg>
                Add course
              </button>
            </div>
            <p className="advanced-results-summary" aria-live="polite">
              {matches.length
                ? `Showing ${Math.min(matches.length, 50)} of ${matches.length} courses. Select one to edit.`
                : "No courses found. Try another search or add a course."}
            </p>
            {matches.length > 0 && (
              <ul className="advanced-course-results" aria-label="Course search results">
                {matches.slice(0, 50).map((course) => (
                  <li key={course.courseCode}>
                    <button type="button" disabled={unavailable || recoveryRequired} onClick={() => startEdit(course)}>
                      <span className="advanced-result-details">
                        <span className="advanced-result-header">
                          <strong>{course.courseCode}</strong>
                          {!catalogCodes.has(normalizeCourseCode(course.courseCode)) && (
                            <span className="advanced-result-badge">Timetable only</span>
                          )}
                        </span>
                        <span className="advanced-result-name">{course.courseName}</span>
                      </span>
                      <span className="advanced-result-action" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none">
                          <path d="M12 20h9M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
                        </svg>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {draft && (
          <form className={`advanced-course-form${editingCode ? " advanced-course-form-editing" : ""}`} onSubmit={saveCourse}>
            <div className="advanced-form-heading">
              <h3 ref={formHeadingRef} tabIndex={-1}>{editingCode ? `Edit ${editingCode}` : "Add course"}</h3>
            </div>
            {editingCode && !catalogCodes.has(normalizeCourseCode(editingCode)) && (
              <p className="advanced-form-callout">This course is from the timetable. Saving it adds it to your catalog.</p>
            )}
            <div className="advanced-form-row">
              <label>Course code
                <input value={draft.courseCode} readOnly={Boolean(editingCode)} required
                  placeholder="e.g. COMP1001"
                  onChange={(event) => update("courseCode", event.target.value)} />
              </label>
              <label>Credits
                <input type="number" min="0" step="any" value={draft.credits} required onChange={(event) => update("credits", event.target.value)} />
              </label>
            </div>
            <label>Course name
              <input value={draft.courseName} required placeholder="e.g. Introduction to computer science"
                onChange={(event) => update("courseName", event.target.value)} />
            </label>
            <label>Course description
              <textarea rows="2" value={draft.courseDescription} placeholder="Optional course summary"
                onChange={(event) => update("courseDescription", event.target.value)} />
            </label>
            <div className="advanced-field-group">
              <div className="advanced-field-header">
                <label htmlFor="catalog-course-prerequisites">Prerequisites</label>
                <HelpHint label="Prerequisites format help">
                  Enter one required group per line, separating alternatives with <strong>OR</strong>.
                </HelpHint>
              </div>
              <textarea id="catalog-course-prerequisites" rows="2" placeholder="e.g. COMP1001 OR COMP1002" value={draft.prerequisites}
                onChange={(event) => update("prerequisites", event.target.value)} />
            </div>
            <div className="advanced-field-group">
              <div className="advanced-field-header">
                <label htmlFor="catalog-course-corequisites">Corequisites</label>
                <HelpHint label="Corequisites format help">
                  Enter one required group per line, separating alternatives with <strong>OR</strong>.
                </HelpHint>
              </div>
              <textarea id="catalog-course-corequisites" rows="2" placeholder="e.g. MATH1013" value={draft.corequisites}
                onChange={(event) => update("corequisites", event.target.value)} />
            </div>
            <label>
              <span>Mutually exclusive <span className="advanced-label-hint">(comma-separated)</span></span>
              <textarea rows="2" value={draft.exclusions} placeholder="e.g. COMP1001, COMP1002"
                onChange={(event) => update("exclusions", event.target.value)} />
            </label>
            <div className="advanced-form-actions">
              <button type="button" className="advanced-pill-button advanced-danger-button advanced-cancel-button" disabled={unavailable} onClick={() => setDraft(null)}>
                Cancel
              </button>
              <button type="submit" className="advanced-pill-button advanced-primary-button" disabled={unavailable || recoveryRequired}>
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M5 4h12l3 3v13H4V4h1Z" />
                  <path d="M8 4v6h8V4M8 20v-6h8v6" />
                </svg>
                Save course
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
