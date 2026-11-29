import { useId, useState } from "react";
import HelpHint from "./HelpHint";
import "../styles/picker.css";

function SmartSelect({ isExpanded, isCompactLayout, onToggleExpanded, onSmartSelect, disabled = false }) {
  const controlId = useId();
  const [semester1Limit, setSemester1Limit] = useState("5");
  const [semester2Limit, setSemester2Limit] = useState("5");
  const [mode, setMode] = useState("priority");
  const [considerPrerequisites, setConsiderPrerequisites] = useState(false);
  const [semester1Step, setSemester1Step] = useState({ direction: 0, revision: 0 });
  const [semester2Step, setSemester2Step] = useState({ direction: 0, revision: 0 });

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

    onSmartSelect({
      semester1Limit,
      semester2Limit,
      considerPrerequisites,
      mode,
    });
  }

  function handleModeChange(nextMode) {
    setMode(nextMode);
  }

  return (
    <section
      className={`smart-select${isCompactLayout ? (isExpanded ? " smart-select-expanded" : " smart-select-collapsed") : ""}`}
      aria-labelledby="smart-select-title"
    >
      <div className="smart-select-heading">
        <div className="smart-select-heading-title">
          <h2 id="smart-select-title">
            <button
              type="button"
              className="wishlist-panel-toggle wishlist-panel-toggle-bottom"
              disabled={!isCompactLayout}
              aria-expanded={isExpanded}
              aria-controls="smart-select-content"
              onClick={onToggleExpanded}
            >
              <svg aria-hidden="true" viewBox="0 0 16 16" fill="none">
                <path d="m4 6 4 4 4-4" />
              </svg>
              Smart select
            </button>
          </h2>
          <HelpHint label="Smart select help">
            Priority follows the wishlist order. Balanced also rewards fewer campus days and
            penalises idle gaps between classes. Compact does the same without the wishlist
            order.
          </HelpHint>
        </div>
      </div>
      <div id="smart-select-content" className="smart-select-content" hidden={!isExpanded}>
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
          <button type="submit" className="smart-select-submit" disabled={disabled}
            title={disabled ? "Import a timetable first" : undefined}>
            Go!
          </button>
        </form>
      </div>
    </section>
  );
}

export default SmartSelect;
