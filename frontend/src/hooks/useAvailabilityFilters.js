import { useEffect, useState } from "react";

function defaultFilters(semester) {
  return {
    semester1: semester === "1",
    semester2: semester === "2",
    selected: false,
    blocked: true,
    notOffered: false,
  };
}

function useAvailabilityFilters(semester, { initiallyShowBothAndLock = false } = {}) {
  const [filters, setFilters] = useState(() => ({
    ...defaultFilters(semester),
    ...(initiallyShowBothAndLock ? { semester1: true, semester2: true } : {}),
    locked: initiallyShowBothAndLock,
  }));

  useEffect(() => {
    // A locked selection stays independent of the timetable semester.
    setFilters((current) => (current.locked ? current : { ...defaultFilters(semester), locked: false }));
  }, [semester]);

  return [filters, setFilters];
}

export default useAvailabilityFilters;
