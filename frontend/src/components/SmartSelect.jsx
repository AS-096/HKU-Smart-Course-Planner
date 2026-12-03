import { useEffect, useId, useRef, useState } from "react";
import HelpHint from "./HelpHint";
import OfferingTags from "./OfferingTags";
import "../styles/picker.css";

function SmartSelect({ data, onApplyPlan, onPreviewPlan, isActive, disabled = false }) {
  const controlId = useId();
  const [semester1Limit, setSemester1Limit] = useState("5");
  const [semester2Limit, setSemester2Limit] = useState("5");
  const [mode, setMode] = useState("priority");
  const [considerPrerequisites, setConsiderPrerequisites] = useState(false);
  const [keepSelected, setKeepSelected] = useState(true);
  const [nodeLimit, setNodeLimit] = useState("200000");
  const [results, setResults] = useState(null);
  const [previewIndex, setPreviewIndex] = useState(null);
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState("");
  const workerRef = useRef(null);
  const [semester1Step, setSemester1Step] = useState({ direction: 0, revision: 0 });
  const [semester2Step, setSemester2Step] = useState({ direction: 0, revision: 0 });

  useEffect(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
    setSearching(false);
    setResults(null);
    setPreviewIndex(null);
    setNotice("");
    onPreviewPlan(null);
  }, [data, semester1Limit, semester2Limit, mode, considerPrerequisites, keepSelected, nodeLimit, onPreviewPlan]);

  useEffect(() => () => workerRef.current?.terminate(), []);

  useEffect(() => {
    if (!isActive) setPreviewIndex(null);
  }, [isActive]);

  function updateLimit(setLimit, value) {
    if (value === "") {
      setLimit("");
      return;
    }

    const parsedValue = Number.parseInt(value, 10);
    if (Number.isFinite(parsedValue)) {
      setLimit(String(Math.max(0, Math.min(12, parsedValue))));
    }
  }

  function stepLimit(setLimit, setStep, currentValue, direction) {
    const parsedValue = Number.parseInt(currentValue, 10);
    const value = Number.isFinite(parsedValue) ? parsedValue : 0;
    setLimit(String(Math.max(0, Math.min(12, value + direction))));
    setStep((current) => ({ direction, revision: current.revision + 1 }));
  }

  function handleSubmit(event) {
    event.preventDefault();

    workerRef.current?.terminate();
    setResults(null);
    setPreviewIndex(null);
    setNotice("");
    onPreviewPlan(null);
    setSearching(true);
    let worker;
    try {
      worker = new Worker(new URL("../utils/smartSelectWorker.js", import.meta.url), { type: "module" });
    } catch (error) {
      setSearching(false);
      setNotice(`Smart Select could not start: ${error.message}`);
      return;
    }
    workerRef.current = worker;
    worker.onmessage = ({ data: message }) => {
      if (workerRef.current !== worker) return;
      worker.terminate();
      workerRef.current = null;
      setSearching(false);
      if (message.error) {
        setNotice(`Smart Select failed: ${message.error}`);
        return;
      }
      setResults(message.result);
    };
    worker.onerror = (error) => {
      if (workerRef.current !== worker) return;
      worker.terminate();
      workerRef.current = null;
      setSearching(false);
      setNotice(`Smart Select failed: ${error.message || "Unable to run the search."}`);
    };
    try {
      worker.postMessage({
        courses: data.courses,
        subclasses: data.subclasses,
        blockedTimes: data.blockedTimes,
        completedCourses: data.completedCourses,
        lockedSubclasses: data.selectedSubclasses.filter((subclass) =>
          keepSelected || data.lockedCourseCodes.includes(subclass.courseCode)),
        semester1Limit,
        semester2Limit,
        considerPrerequisites,
        mode,
        maxResults: 5,
        nodeLimit: nodeLimit === "unlimited" ? Infinity : Number(nodeLimit),
        strictFixed: true,
      });
    } catch (error) {
      worker.terminate();
      workerRef.current = null;
      setSearching(false);
      setNotice(`Smart Select could not start: ${error.message}`);
    }
  }

  function handleModeChange(nextMode) {
    setMode(nextMode);
  }

  return (
    <section
      className="smart-select"
      aria-labelledby="smart-select-title"
    >
      <div className="smart-select-heading">
        <div className="smart-select-heading-title">
          <h2 id="smart-select-title">Smart select</h2>
          <HelpHint label="Smart select help">
            Courses without hearted subclasses use all available choices; otherwise only
            hearted choices are considered. Priority follows wishlist order. Balanced also
            rewards fewer campus days and penalises idle gaps. Compact ignores wishlist order.
          </HelpHint>
        </div>
      </div>
      <div id="smart-select-content" className="smart-select-content">
        <form className="smart-select-form" onSubmit={handleSubmit}>
          <div className="smart-select-mode">
            <span className="smart-select-mode-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <path d="M3 5h14M3 12h18M3 19h14" />
                <circle cx="8" cy="5" r="2.2" fill="var(--action-background)" />
                <circle cx="15" cy="12" r="2.2" fill="var(--action-background)" />
                <circle cx="10" cy="19" r="2.2" fill="var(--action-background)" />
              </svg>
            </span>
            <div className="smart-select-mode-options" role="group" aria-label="Smart select mode">
              {[
                ["priority", "Priority"],
                ["balanced", "Balanced"],
                ["compact", "Compact"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => handleModeChange(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="smart-select-limits">
            <span className="smart-select-limits-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <path d="m9 3-2 18M17 3l-2 18M4 9h17M3 15h17" />
              </svg>
            </span>
            <div className="smart-select-limit-fields">
              <div className="smart-select-field smart-select-field-semester-1">
                <label className="smart-select-stepper-label" htmlFor={`${controlId}-semester-1`}>
                  <span className="visually-hidden">Maximum courses in </span>Sem 1
                </label>
                <span className="smart-select-stepper">
                  <button
                    type="button"
                    aria-label="Decrease Semester 1 course limit"
                    disabled={Number(semester1Limit) <= 0}
                    onClick={() =>
                      stepLimit(setSemester1Limit, setSemester1Step, semester1Limit, -1)
                    }
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M3 8h10" />
                    </svg>
                  </button>
                  <input
                    type="number"
                    id={`${controlId}-semester-1`}
                    min="0"
                    max="12"
                    step="1"
                    inputMode="numeric"
                    data-step-direction={semester1Step.direction}
                    data-step-revision={semester1Step.revision % 2}
                    value={semester1Limit}
                    onChange={(event) => updateLimit(setSemester1Limit, event.target.value)}
                    onBlur={() => {
                      if (semester1Limit === "") setSemester1Limit("0");
                    }}
                  />
                  <button
                    type="button"
                    aria-label="Increase Semester 1 course limit"
                    disabled={Number(semester1Limit) >= 12}
                    onClick={() =>
                      stepLimit(setSemester1Limit, setSemester1Step, semester1Limit, 1)
                    }
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M8 3v10M3 8h10" />
                    </svg>
                  </button>
                </span>
              </div>
              <div className="smart-select-field smart-select-field-semester-2">
                <label className="smart-select-stepper-label" htmlFor={`${controlId}-semester-2`}>
                  <span className="visually-hidden">Maximum courses in </span>Sem 2
                </label>
                <span className="smart-select-stepper">
                  <button
                    type="button"
                    aria-label="Decrease Semester 2 course limit"
                    disabled={Number(semester2Limit) <= 0}
                    onClick={() =>
                      stepLimit(setSemester2Limit, setSemester2Step, semester2Limit, -1)
                    }
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M3 8h10" />
                    </svg>
                  </button>
                  <input
                    type="number"
                    id={`${controlId}-semester-2`}
                    min="0"
                    max="12"
                    step="1"
                    inputMode="numeric"
                    data-step-direction={semester2Step.direction}
                    data-step-revision={semester2Step.revision % 2}
                    value={semester2Limit}
                    onChange={(event) => updateLimit(setSemester2Limit, event.target.value)}
                    onBlur={() => {
                      if (semester2Limit === "") setSemester2Limit("0");
                    }}
                  />
                  <button
                    type="button"
                    aria-label="Increase Semester 2 course limit"
                    disabled={Number(semester2Limit) >= 12}
                    onClick={() =>
                      stepLimit(setSemester2Limit, setSemester2Step, semester2Limit, 1)
                    }
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M8 3v10M3 8h10" />
                    </svg>
                  </button>
                </span>
              </div>
            </div>
          </div>
          <label className="smart-select-check">
            <input
              className="smart-select-switch-input"
              type="checkbox"
              checked={considerPrerequisites}
              onChange={(event) => setConsiderPrerequisites(event.target.checked)}
            />
            <span className="smart-select-switch" aria-hidden="true">
              <span className="smart-select-switch-thumb" />
            </span>
            <span className="smart-select-check-label">Consider pre-requisites</span>
          </label>
          <div className="smart-select-check-group">
            <label className="smart-select-check">
              <input className="smart-select-switch-input" type="checkbox" checked={keepSelected}
                onChange={(event) => setKeepSelected(event.target.checked)} />
              <span className="smart-select-switch" aria-hidden="true"><span className="smart-select-switch-thumb" /></span>
              <span className="smart-select-check-label">Keep selected subclasses</span>
            </label>
            <HelpHint label="Keep selected subclasses help">
              On: all selected subclasses are fixed in every combination. Off: unlocked
              selections may be replaced or removed. Locked subclasses in Selected are always
              fixed. Fixed selections count towards limits, requirement credits and timetable
              conflicts.
            </HelpHint>
          </div>
          <details className="smart-select-advanced">
            <summary>Advanced search</summary>
            <div className="smart-select-advanced-fields">
              <label htmlFor={`${controlId}-steps`}>Search steps</label>
              <HelpHint label="Search steps help">
                Unlimited search can take a long time. You can cancel it.
              </HelpHint>
              <select id={`${controlId}-steps`} value={nodeLimit} onChange={(event) => setNodeLimit(event.target.value)}>
                <option value="200000">200,000 (default)</option>
                <option value="400000">400,000</option>
                <option value="unlimited">Unlimited</option>
              </select>
            </div>
          </details>
          <div className="smart-select-actions">
            {searching ? (
              <>
                <p role="status">Searching for combinations…</p>
                <button type="button" className="smart-select-submit" onClick={() => {
                  workerRef.current?.terminate();
                  workerRef.current = null;
                  setSearching(false);
                  setNotice("Search cancelled.");
                }}>Cancel search</button>
              </>
            ) : (
              <button type="submit" className="smart-select-submit" aria-label="Go! Find combinations" disabled={disabled}
                title={disabled ? "Import a timetable first" : undefined}>
                Go!
              </button>
            )}
          </div>
        </form>
        {notice && <p role="alert">{notice}</p>}
        {results && (
          <section className="smart-select-results" aria-label="Smart Select results">
            {results.truncated && <p role="status">Search limit reached. These are the best combinations found, not necessarily the best overall.</p>}
            {results.fixedError && <p role="alert">{results.fixedError} {keepSelected ? "Turn off Keep selected subclasses and unlock or remove conflicting selections," : "Unlock or remove conflicting selections,"} or adjust the limits or blocked times.</p>}
            {!results.fixedError && results.results.length === 0 && (
              <p role="status">{results.truncated ? "No combination was found before the limit." : "No valid combinations found. Check your wishlist, limits, and blocked times."}</p>
            )}
            {results.results.length > 0 && (
              <>
                <div className="smart-select-results-heading">
                  <strong>Combinations</strong>
                  <span>{results.results.length} found</span>
                </div>
                <p className="smart-select-results-hint">Preview on the timetable, then apply your choice.</p>
                <ol className="smart-select-result-list">
                  {results.results.map((result, index) => (
                    <li className={`smart-select-result${previewIndex === index ? " smart-select-result-previewing" : ""}`}
                      key={result.selections.map((item) => item.subClassId).join("|")}>
                      <div className="smart-select-result-heading">
                        <strong>Combination {index + 1}</strong>
                        <span>{result.selections.length} {result.selections.length === 1 ? "course" : "courses"}</span>
                      </div>
                      <ul className="smart-select-result-courses">
                        {result.selections.map((item) => (
                          <li key={item.subClassId}>
                            <span className="smart-select-result-course" title={item.courseCode}>{item.courseCode}</span>
                            <strong className="smart-select-result-section">{item.subclass.classCode}</strong>
                            <OfferingTags offeredSemesters={[item.semester]} />
                          </li>
                        ))}
                      </ul>
                      <div className="smart-select-result-actions">
                        <button type="button" aria-pressed={previewIndex === index}
                          aria-label={`${previewIndex === index ? "Stop previewing" : "Preview"} combination ${index + 1}`}
                          onClick={() => {
                            if (previewIndex === index) {
                              setPreviewIndex(null);
                              onPreviewPlan(null);
                            } else {
                              setPreviewIndex(index);
                              onPreviewPlan(result.selections.map((item) => item.subclass));
                            }
                          }}>{previewIndex === index ? "Stop preview" : "Preview"}</button>
                        <button type="button" aria-label={`Apply combination ${index + 1}`} onClick={() => {
                          if (window.confirm(keepSelected
                            ? "Apply this combination? All selected subclasses will be kept."
                            : "Apply this combination? Unlocked selections may be replaced or removed. Locked selections will be kept.")) {
                            onApplyPlan(result.selections);
                          }
                        }}>Apply</button>
                      </div>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </section>
        )}
      </div>
    </section>
  );
}

export default SmartSelect;
