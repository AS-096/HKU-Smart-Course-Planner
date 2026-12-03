import describeSessions from "../utils/sessionLabel";
import OfferingTags from "./OfferingTags";
import HelpHint from "./HelpHint";

function SelectedSubclasses({ subclasses, lockedCourseCodes, onLockToggle, onRemove }) {
  return (
    <section className="subclass-picker selected-subclasses" aria-labelledby="selected-subclasses-title">
      <div className="subclass-picker-heading">
        <div className="picker-heading-title">
          <h2 id="selected-subclasses-title">Selected</h2>
          <HelpHint label="Selected help">
            Only selected subclasses appear on the timetable. New selections are locked by
            default; locks protect them from Smart Select, not manual changes. Removing a
            selection normally keeps it in the wishlist. If Smart Select chose it for a
            course with no specified subclasses, removing it restores the course-only wishlist.
          </HelpHint>
        </div>
        <span className="selection-count">{subclasses.length} selected</span>
      </div>
      <div className="subclass-options" role="group" aria-label="Selected subclasses">
        {subclasses.length === 0 && <p className="picker-empty">No subclasses selected yet.</p>}
        {subclasses.map((subclass) => {
          const locked = lockedCourseCodes.has(subclass.courseCode);
          return (
            <div className="subclass-option selected-subclass-row" key={subclass.subClassId}>
              <span className="subclass-option-details">
                <strong>{subclass.courseCode} <span>{subclass.classCode}</span></strong>
                <span className="subclass-time">{describeSessions(subclass.sessions)}</span>
              </span>
              <OfferingTags offeredSemesters={[subclass.semester]} />
              <button type="button" className="wishlist-lock-toggle"
                aria-label={`${locked ? "Unlock" : "Lock"} ${subclass.courseCode} ${subclass.classCode}`}
                aria-pressed={locked} onClick={() => onLockToggle(subclass.courseCode)}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="4.5" y="10" width="15" height="11" rx="2" />
                  <path d={locked ? "M8 10V7a4 4 0 0 1 8 0v3" : "M8 10V7a4 4 0 0 1 7.5-2"} />
                </svg>
              </button>
              <button type="button" className="wishlist-lock-toggle"
                aria-label={`Remove ${subclass.courseCode} ${subclass.classCode} from selected`}
                onClick={() => onRemove(subclass)}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v6m4-6v6" />
                </svg>
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default SelectedSubclasses;
