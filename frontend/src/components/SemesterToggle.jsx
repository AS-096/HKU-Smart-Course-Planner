function SemesterToggle({ semester, onChange }) {
  return (
    <div className="semester-view-control">
      <div
        className={`semester-toggle${semester === "2" ? " semester-toggle-semester-2" : ""}`}
        role="group"
        aria-label="Timetable semester"
      >
        {["1", "2"].map((option) => (
          <button
            key={option}
            type="button"
            className={semester === option ? "semester-toggle-active" : ""}
            aria-pressed={semester === option}
            onClick={() => onChange(option)}
          >
            Semester {option}
          </button>
        ))}
      </div>
    </div>
  );
}

export default SemesterToggle;
