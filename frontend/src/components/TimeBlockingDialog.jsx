import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { WEEKDAYS } from "../utils/timeBlocking";
import { timeSlots, timetableEndMinutes } from "../utils/timetableLayout";
import { timeToMinutes } from "../utils/time";
import HelpHint from "./HelpHint";

function clockTime(minutes) {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function TimePicker({ label, value, options, onChange }) {
  const [hour, minute] = value.split(":");
  const hours = [...new Set(options.map((time) => time.slice(0, 2)))];
  const minutes = options
    .filter((time) => time.slice(0, 2) === hour)
    .map((time) => time.slice(3, 5));

  function changeHour(nextHour) {
    const availableMinutes = options
      .filter((time) => time.slice(0, 2) === nextHour)
      .map((time) => time.slice(3, 5));
    const nextMinute = availableMinutes.includes(minute) ? minute : availableMinutes[0];
    onChange(`${nextHour}:${nextMinute}`);
  }

  return (
    <div className="time-block-time-picker" role="group" aria-label={label}>
      <span className="time-block-visually-hidden">{label}</span>
      <div className="time-block-time-selects">
        <label>
          <span className="time-block-visually-hidden">{label} hour</span>
          <select
            aria-label={`${label} hour`}
            value={hour}
            onChange={(event) => changeHour(event.target.value)}
          >
            {hours.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <span className="time-block-time-separator">:</span>
        <label>
          <span className="time-block-visually-hidden">{label} minute</span>
          <select
            aria-label={`${label} minute`}
            value={minute}
            onChange={(event) => onChange(`${hour}:${event.target.value}`)}
          >
            {minutes.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
      </div>
    </div>
  );
}

function TimeBlockingDialog({
  blockedTime,
  editIndex,
  error,
  notice,
  onClose,
  onSave,
  onRemove,
}) {
  const dialogRef = useRef(null);
  const [dayOfWeek, setDayOfWeek] = useState(blockedTime.dayOfWeek);
  const [semester, setSemester] = useState(String(blockedTime.semester || "1"));
  const [startTime, setStartTime] = useState(blockedTime.startTime);
  const [endTime, setEndTime] = useState(blockedTime.endTime);
  const [name, setName] = useState(blockedTime.name || "");
  const [description, setDescription] = useState(blockedTime.description || "");
  const [includeInExport, setIncludeInExport] = useState(blockedTime.includeInExport !== false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  const availableStartTimes = timeSlots.map((slot) => slot.id);

  const endMinutes = timeToMinutes(startTime);
  const availableEndTimes = [
    ...timeSlots.map((slot) => slot.id),
    clockTime(timetableEndMinutes),
  ].filter((time) => timeToMinutes(time) > endMinutes);

  function handleStartTimeChange(nextStartTime) {
    setStartTime(nextStartTime);
    if (timeToMinutes(endTime) <= timeToMinutes(nextStartTime)) {
      setEndTime(clockTime(Math.min(timeToMinutes(nextStartTime) + 60, timetableEndMinutes)));
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    const saved = onSave(
      {
        dayOfWeek,
        semester,
        startTime,
        endTime,
        name: name.trim() || "Blocked",
        description: description.trim(),
        includeInExport,
      },
      editIndex,
    );
    if (saved) onClose();
  }

  function handleRemove() {
    onRemove(editIndex);
    onClose();
  }

  return createPortal(
    <dialog
      ref={dialogRef}
      className={`time-block-dialog modal-surface${editIndex !== null ? " time-block-dialog-editing" : ""}`}
      aria-labelledby="time-block-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form className="time-block-dialog-form" onSubmit={handleSubmit}>
        <div className="time-block-dialog-heading">
          <div>
            <div className="time-block-dialog-title-group">
              <h2 id="time-block-dialog-title">
                {editIndex === null ? "Add blocked time" : "Edit blocked time"}
              </h2>
              <HelpHint label="Blocked time help" showOnFocus={false}>
                Add a custom block to keep this time free in your schedule.
              </HelpHint>
            </div>
          </div>
          <button type="button" className="panel-close-button time-block-close" onClick={onClose} aria-label="Close">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div className="time-block-dialog-fields">
          <label className="time-block-name-field">
            <span className="time-block-visually-hidden">Name</span>
            <input
              autoFocus
              aria-label="Name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={60} placeholder="Name it"
            />
          </label>
          <div className="time-block-choice">
            <div className="time-block-segmented time-block-semester-toggle" role="group" aria-label="Semester">
              {["1", "2"].map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={semester === item}
                  onClick={() => setSemester(item)}
                >
                  Sem {item}
                </button>
              ))}
            </div>
          </div>
          <div className="time-block-choice time-block-weekday-choice">
            <svg
              className="time-block-calendar-icon"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <rect x="3.5" y="5" width="17" height="16" rx="2" />
              <path d="M7.5 3v4M16.5 3v4M3.5 9.5h17" />
            </svg>
            <div className="time-block-segmented" role="group" aria-label="Weekday">
              {WEEKDAYS.map((day) => (
                <button
                  key={day}
                  type="button"
                  aria-pressed={dayOfWeek === day}
                  onClick={() => setDayOfWeek(day)}
                >
                  {day.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>
          <div className="time-block-time-range">
            <svg
              className="time-block-clock-icon"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            <TimePicker
              label="Start time"
              value={startTime}
              options={availableStartTimes}
              onChange={handleStartTimeChange}
            />
            <span className="time-block-range-separator" aria-hidden="true">~</span>
            <TimePicker
              label="End time"
              value={endTime}
              options={availableEndTimes}
              onChange={setEndTime}
            />
          </div>
          <label className="time-block-description">
            <span className="time-block-visually-hidden">Short description</span>
            <textarea
              placeholder="Add a short description..."
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={160}
              rows={3}
            />
          </label>
          <label className="time-block-export-choice smart-select-check">
            <input
              className="smart-select-switch-input"
              type="checkbox"
              checked={includeInExport}
              onChange={(event) => setIncludeInExport(event.target.checked)}
            />
            <span className="smart-select-switch" aria-hidden="true">
              <span className="smart-select-switch-thumb" />
            </span>
            <span className="smart-select-check-label">Include in timetable image export</span>
          </label>
        </div>

        {error && <p className="time-block-dialog-error" role="alert">{error}</p>}
        {!error && notice && (
          <p className="time-block-dialog-notice" role="status">{notice}</p>
        )}

        <div className="time-block-dialog-actions">
          {editIndex !== null && (
            <button
              type="button"
              className="time-block-delete"
              onClick={handleRemove}
              aria-label="Remove blocked time"
              title="Remove blocked time"
            >
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" />
              </svg>
              <span>Remove</span>
            </button>
          )}
          <button
            type="submit"
            className="time-block-save"
            aria-label={editIndex === null ? "Add blocked time" : "Save changes"}
            title={editIndex === null ? "Add blocked time" : "Save changes"}
          >
            {editIndex === null ? (
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M5 4h12l3 3v13H4V4h1Z" />
                <path d="M8 4v6h8V4M8 20v-6h8v6" />
              </svg>
            )}
            <span>{editIndex === null ? "Add" : "Save"}</span>
          </button>
        </div>
      </form>
    </dialog>,
    document.body,
  );
}

export default TimeBlockingDialog;
