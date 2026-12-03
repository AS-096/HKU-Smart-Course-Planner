import { useState } from "react";
import { validateSchoolDates } from "../utils/schoolDates";

export default function SchoolDatesSettings({ dates, storageError, onSave }) {
  const [draft, setDraft] = useState(dates);
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState(false);

  function updateSemester(semester, update) {
    setDraft((current) => ({ ...current, [semester]: { ...current[semester], ...update } }));
    setMessage("");
    setSaved(false);
  }

  function updateRange(semester, index, field, value) {
    updateSemester(semester, {
      noSchool: draft[semester].noSchool.map((range, i) =>
        i === index ? { ...range, [field]: value } : range),
    });
  }

  function handleSubmit(event) {
    event.preventDefault();
    const error = validateSchoolDates(draft);
    if (error) {
      setMessage(error);
      setSaved(false);
      return;
    }
    if (onSave(draft)) {
      setMessage("");
      setSaved(true);
    }
  }

  return (
    <section className="school-dates" aria-labelledby="school-dates-title">
      <h2 id="school-dates-title">School dates</h2>
      <p>These dates are used for calendar exports. Defaults are for 2026–27; check and save them for your year.</p>
      <p>Refer to HKU’s <a href="https://aas.hku.hk/important-academic-dates/" target="_blank" rel="noopener noreferrer">important academic dates</a> when setting semester dates and holidays.</p>
      <p>No-school dates skip classes, not personal blocked times. Ranges include both dates.</p>
      <form onSubmit={handleSubmit} noValidate>
        {["1", "2"].map((semester) => (
          <fieldset className="school-dates-semester" key={semester}>
            <legend>Semester {semester}</legend>
            <div className="school-date-fields">
              <label>Start date
                <input type="date" aria-label={`Semester ${semester} start date`} value={draft[semester].start}
                  onChange={(event) => updateSemester(semester, { start: event.target.value })} />
              </label>
              <label>End date
                <input type="date" aria-label={`Semester ${semester} end date`} value={draft[semester].end}
                  onChange={(event) => updateSemester(semester, { end: event.target.value })} />
              </label>
            </div>
            <h3>No-school dates</h3>
            {draft[semester].noSchool.map((range, index) => (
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
                  onClick={() => updateSemester(semester, { noSchool: draft[semester].noSchool.filter((_, i) => i !== index) })}>
                  Remove
                </button>
              </div>
            ))}
            <button type="button" className="reset-upload-button"
              onClick={() => updateSemester(semester, { noSchool: [...draft[semester].noSchool, { start: "", end: "" }] })}>
              Add no-school dates
            </button>
          </fieldset>
        ))}
        {(message || storageError) && <p className="picker-error" role="alert">{message || storageError}</p>}
        {saved && <p role="status">School dates saved in this browser.</p>}
        <button type="submit" className="reset-upload-button">Save school dates</button>
      </form>
    </section>
  );
}
