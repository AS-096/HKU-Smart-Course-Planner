export const SCHOOL_DATES_STORAGE_KEY = "course-planner-school-dates";

export function defaultSchoolDates() {
  return {
    "1": {
      start: "2026-09-01", end: "2026-11-30",
      noSchool: [{ start: "2026-10-12", end: "2026-10-16" }, { start: "2026-10-19", end: "2026-10-19" }],
    },
    "2": {
      start: "2027-01-18", end: "2027-04-30",
      noSchool: [{ start: "2027-02-08", end: "2027-02-12" }, { start: "2027-03-08", end: "2027-03-12" }],
    },
  };
}

function isDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1000-01-01") return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateSchoolDates(dates) {
  for (const semester of ["1", "2"]) {
    const config = dates?.[semester];
    if (!config || !isDate(config.start) || !isDate(config.end) || config.start > config.end) {
      return `Semester ${semester} needs valid start and end dates, with the end on or after the start.`;
    }
    if (!Array.isArray(config.noSchool) || config.noSchool.some((range) =>
      !range || !isDate(range.start) || !isDate(range.end) || range.start > range.end)) {
      return `Semester ${semester} has an invalid no-school date range.`;
    }
  }
  return "";
}

export function readSchoolDates(storage) {
  const saved = storage.getItem(SCHOOL_DATES_STORAGE_KEY);
  if (saved === null) return defaultSchoolDates();
  const dates = JSON.parse(saved);
  const error = validateSchoolDates(dates);
  if (error) throw new Error(error);
  return dates;
}

export function writeSchoolDates(storage, dates) {
  const error = validateSchoolDates(dates);
  if (error) throw new Error(error);
  storage.setItem(SCHOOL_DATES_STORAGE_KEY, JSON.stringify(dates));
}
