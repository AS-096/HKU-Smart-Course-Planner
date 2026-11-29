function AvailabilityFilters({ filters, setFilters, itemName, showNotOffered = false }) {
  const pluralName = itemName === "subclass" ? "subclasses" : "courses";
  const options = [
    { key: "semester1", caption: "Sem 1", label: `Show ${pluralName} offered in semester 1` },
    { key: "semester2", caption: "Sem 2", label: `Show ${pluralName} offered in semester 2` },
  ];
  if (showNotOffered) {
    options.push({ key: "notOffered", caption: "N/A", label: `Show ${pluralName} not offered this year` });
  }
  options.push({ key: "selected", caption: "Added", label: `Show only added ${pluralName}` });
  if (itemName === "subclass") {
    options.push({ key: "blocked", caption: "Crash", label: "Show subclasses that conflict with a selected class or blocked time" });
  }

  return (
    <div className="course-filter-bar">
      <svg className="course-filter-icon" aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
        <path d="M4 5h16l-6.5 7.5v5L10.5 19v-6.5L4 5Z" />
      </svg>
      <div className="course-filter-options" role="group" aria-label={`${itemName === "course" ? "Course" : "Subclass"} filters`}>
        {options.map(({ key, caption, label }) => (
          <button
            key={key}
            type="button"
            className={`course-filter-button course-filter-${key}`}
            aria-label={label}
            aria-pressed={filters[key]}
            onClick={() => setFilters((current) => ({ ...current, [key]: !current[key] }))}
          >
            <span className="course-filter-tag">{caption}</span>
          </button>
        ))}
      </div>
      <button
        type="button"
        className="picker-icon-toggle course-filter-lock"
        aria-label={`Keep ${itemName} filters when changing semester`}
        aria-pressed={filters.locked}
        title={filters.locked ? "Unlock filters" : "Lock filters when changing semester"}
        onClick={() => setFilters((current) => ({ ...current, locked: !current.locked }))}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="10" width="14" height="11" rx="2" />
          <path d={filters.locked ? "M8 10V7a4 4 0 0 1 8 0v3" : "M8 10V7a4 4 0 0 1 7.5-2"} />
        </svg>
      </button>
    </div>
  );
}

export default AvailabilityFilters;
