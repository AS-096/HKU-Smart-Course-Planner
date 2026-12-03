import { useState } from "react";
import { defaultSchoolDates, validateSchoolDates } from "../utils/schoolDates";
import HelpHint from "./HelpHint";

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

function formatRangeSummary(start, end) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start > end) {
    return "";
  }
  const startDate = new Date(`${start}T00:00:00Z`);
  const endDate = new Date(`${end}T00:00:00Z`);
  if (!Number.isFinite(startDate.getTime()) || !Number.isFinite(endDate.getTime())) return "";
  return `${SHORT_DATE_FORMATTER.format(startDate)} – ${SHORT_DATE_FORMATTER.format(endDate)}`;
}

export default function SchoolDatesSettings({ dates, storageError, onSave, isExpanded, onToggleExpanded }) {
  const [draft, setDraft] = useState(dates);
  const [message, setMessage] = useState("");

  const defaults = defaultSchoolDates();
  const isDirty = JSON.stringify(draft) !== JSON.stringify(dates);
  const isDefault = JSON.stringify(draft) === JSON.stringify(defaults);

  function updateSemester(semester, update) {
    setDraft((current) => ({ ...current, [semester]: { ...current[semester], ...update } }));
    setMessage("");
  }

  function updateRange(semester, index, field, value) {
    updateSemester(semester, {
      noSchool: draft[semester].noSchool.map((range, i) =>
        i === index ? { ...range, [field]: value } : range),
    });
  }

  function handleResetDefaults() {
    setDraft(defaults);
    setMessage("");
  }

  function handleSubmit(event) {
    event.preventDefault();
    const error = validateSchoolDates(draft);
    if (error) {
      setMessage(error);
      return;
    }
    if (onSave(draft)) {
      setMessage("");
    }
  }

  const errorMessage = message || storageError;

  return (
    <section className={`settings-card school-dates${isExpanded ? " settings-card-expanded" : ""}`} aria-labelledby="school-dates-title">
      <div className="picker-wizard-title-group school-dates-header">
        <h2 id="school-dates-title">
          <button type="button" className="wishlist-panel-toggle wishlist-panel-toggle-bottom settings-panel-toggle"
            aria-expanded={isExpanded} aria-controls="school-dates-content" onClick={onToggleExpanded}>
            <svg aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="m4 6 4 4 4-4" /></svg>
            School dates
          </button>
        </h2>
        <HelpHint label="School dates help" popoverClassName="school-dates-help" describeOnFocus={false} focusPopoverOnTab>
          <span>These dates are used for calendar exports. Defaults are for 2026–27; check and save them for your year.</span>
          <span>Refer to HKU’s <a href="https://aas.hku.hk/important-academic-dates/" target="_blank" rel="noopener noreferrer" tabIndex={0}>important academic dates</a> when setting semester dates and holidays.</span>
          <span>No-school dates skip classes, not personal blocked times. Ranges include both dates.</span>
        </HelpHint>
        {isExpanded && (errorMessage ? (
          <span className="school-dates-tag school-dates-tag-error" role="alert" title={errorMessage} aria-label={errorMessage}>
            <svg aria-hidden="true" viewBox="0 0 16 16" fill="none">
              <circle cx="8" cy="8" r="6.25" />
              <path d="M8 4.75v3.75M8 11.25h.01" />
            </svg>
            Error
          </span>
        ) : isDirty ? (
          <span className="school-dates-tag school-dates-tag-unsaved" role="status">
            Unsaved
          </span>
        ) : (
          <span className="school-dates-tag school-dates-tag-saved" role="status">
            <svg aria-hidden="true" viewBox="0 0 16 16" fill="none">
              <circle cx="8" cy="8" r="6.25" />
              <path d="m5.4 8.2 1.8 1.8 3.5-3.8" />
            </svg>
            Saved
          </span>
        ))}
      </div>
      <form className="settings-card-content school-dates-form" id="school-dates-content" hidden={!isExpanded}
        onSubmit={handleSubmit} noValidate>
        <div className="school-dates-body">
          {["1", "2"].map((semester) => {
            const config = draft[semester];
            const summary = formatRangeSummary(config.start, config.end);
            return (
              <fieldset className={`school-dates-semester school-dates-semester-${semester}`} key={semester}>
                <legend className="visually-hidden">Semester {semester}</legend>
                <div className="school-dates-semester-header">
                  <span className={`school-dates-semester-badge school-dates-semester-badge-${semester}`}>
                    Semester {semester}
                  </span>
                  {summary && <span className="school-dates-summary">{summary}</span>}
                </div>
                <div className="school-date-fields">
                  <label>Start date
                    <input type="date" aria-label={`Semester ${semester} start date`} value={config.start}
                      onChange={(event) => updateSemester(semester, { start: event.target.value })} />
                  </label>
                  <label>End date
                    <input type="date" aria-label={`Semester ${semester} end date`} value={config.end}
                      onChange={(event) => updateSemester(semester, { end: event.target.value })} />
                  </label>
                </div>
                <div className="school-dates-subsection">
                  <div className="school-dates-subsection-header">
                    <h3>
                      No-school dates
                      <span className="school-dates-count" aria-label={`${config.noSchool.length} ranges`}>
                        {config.noSchool.length}
                      </span>
                    </h3>
                  </div>
                  {config.noSchool.length === 0 ? (
                    <p className="school-dates-empty">No holidays or reading weeks added.</p>
                  ) : (
                    <div className="school-date-ranges">
                      {config.noSchool.map((range, index) => (
                        <div className="school-date-range" key={index}>
                          <div className="school-date-fields">
                            <label>From
                              <input type="date" aria-label={`Semester ${semester} no-school range ${index + 1} start`}
                                value={range.start} onChange={(event) => updateRange(semester, index, "start", event.target.value)} />
                            </label>
                            <label>To
                              <input type="date" aria-label={`Semester ${semester} no-school range ${index + 1} end`}
                                value={range.end} onChange={(event) => updateRange(semester, index, "end", event.target.value)} />
                            </label>
                          </div>
                          <button type="button" className="school-date-remove"
                            aria-label={`Remove Semester ${semester} no-school range ${index + 1}`}
                            title="Remove no-school dates"
                            onClick={() => updateSemester(semester, { noSchool: config.noSchool.filter((_, i) => i !== index) })}>
                            <svg aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" /></svg>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <button type="button" className="school-date-add"
                    aria-label={`Add no-school dates for Semester ${semester}`}
                    onClick={() => updateSemester(semester, { noSchool: [...config.noSchool, { start: "", end: "" }] })}>
                    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="M8 3.5v9M3.5 8h9" /></svg>
                    Add dates
                  </button>
                </div>
              </fieldset>
            );
          })}
        </div>
        <div className="school-dates-footer">
          <div className="school-dates-actions">
            <button type="button" className="reset-upload-button school-dates-reset"
              aria-label="Reset school dates to defaults"
              disabled={isDefault} onClick={handleResetDefaults}>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
              <span>Reset</span>
            </button>
            <button type="submit" className="reset-upload-button school-dates-save"
              aria-label="Save school dates">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
                <path d="M5 4h12l3 3v13H4V4h1Z" />
                <path d="M8 4v6h8V4M8 20v-6h8v6" />
              </svg>
              <span>Save</span>
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
