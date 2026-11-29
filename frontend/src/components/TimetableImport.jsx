import { useRef, useState } from "react";
import HelpHint from "./HelpHint";

const WARNING_TYPES = [
  ["invalidRows", "invalid rows"],
  ["missingTimes", "rows with missing or invalid times"],
  ["conflictingSessions", "conflicting sessions"],
  ["conflictingTitles", "conflicting titles"],
  ["unsupportedTerms", "rows in unsupported terms"],
];

export default function TimetableImport({ timetable, summary, busy, onImport, onClear, error }) {
  const inputRef = useRef(null);
  const [reading, setReading] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);

  async function handleFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setReading(true);
    try {
      await onImport(file);
    } finally {
      setReading(false);
      event.target.value = "";
    }
  }

  const warnings = timetable?.warnings;
  const hasWarnings = warnings && WARNING_TYPES.some(([key]) => warnings[key] > 0);
  return (
    <section className="timetable-import" aria-labelledby="timetable-import-title">
      <div className="timetable-import-content">
        <div className="subclass-picker-heading">
          <div>
            <h2 id="timetable-import-title">Import class timetable</h2>
            <p>Choose an HKU timetable .xlsx file. It stays in this browser.</p>
          </div>
          <div className="timetable-import-actions">
            <input ref={inputRef} type="file" accept=".xlsx" hidden onChange={handleFile} />
            <button className="reset-upload-button" type="button" disabled={busy || reading} onClick={() => inputRef.current?.click()}>
              {reading ? "Importing…" : timetable ? "Replace timetable" : "Choose Excel file"}
            </button>
            {timetable && <button className="reset-upload-button" type="button" disabled={busy || reading} onClick={onClear}>Remove timetable</button>}
          </div>
        </div>
        {busy && <p role="status">Loading saved timetable...</p>}
        {!busy && !timetable && <p>Availability is unknown until a timetable is imported.</p>}
        {timetable && (
          <details className="timetable-import-details" onToggle={(event) => setDetailsOpen(event.currentTarget.open)}>
            <summary>
              Import details <span>{timetable.year} · {timetable.subclasses.length} subclasses{hasWarnings ? " · warnings" : ""}</span>
            </summary>
            {detailsOpen && (
              <div>
                <p>{timetable.year}: {timetable.subclasses.length} subclasses; {summary.unknownCount} courses added from Excel.</p>
                {summary.unknownCount > 0 && <p>Prerequisites and exclusions are unknown for courses added from Excel; Smart Select cannot verify them.</p>}
                <p>Dates are ignored: this is an approximate weekly timetable. Weekend sessions are not shown on the timetable.</p>
                {hasWarnings && (
                  <div className="timetable-warnings">
                    <p>Import warnings: hover, focus, or click a category to see Excel rows.</p>
                    <div className="timetable-warning-types">
                      {WARNING_TYPES.map(([key, label]) => {
                        const count = warnings[key] ?? 0;
                        const details = timetable.warningDetails?.[key];
                        return (
                          <HelpHint key={key} label={`${count} ${label}: show Excel rows`}
                            buttonContent={`${count} ${label}`} buttonClassName="timetable-warning-button"
                            popoverClassName="timetable-warning-popover" describeOnFocus={false} focusPopoverOnTab>
                            <strong>{count} {label}</strong>
                            {count === 0 ? <span className="timetable-warning-empty">No rows in this category.</span> : Array.isArray(details) ? (
                              details.length ? (
                                <span className="timetable-warning-rows" tabIndex={0} role="region" aria-label={`${label} Excel rows`}>
                                  {details.map((detail, index) => (
                                    <span className="timetable-warning-row" key={`${detail.row}-${index}`}>
                                      <strong>Row {detail.row}</strong>
                                      {detail.relatedRow && <> (compared with row {detail.relatedRow})</>}
                                      {" · "}{[detail.courseCode, detail.classCode, detail.term].filter(Boolean).join(" · ")}
                                      <span>{detail.description}</span>
                                    </span>
                                  ))}
                                </span>
                              ) : <span className="timetable-warning-empty">No rows in this category.</span>
                            ) : (
                              <span className="timetable-warning-empty">Reimport the Excel file to see row details.</span>
                            )}
                          </HelpHint>
                        );
                      })}
                    </div>
                    <p>Identical session times combine venues. For other conflicts, the first usable value is used.</p>
                  </div>
                )}
              </div>
            )}
          </details>
        )}
        {error && <p className="picker-error" role="alert">{error}</p>}
      </div>
    </section>
  );
}
