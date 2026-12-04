import { COURSE_CREDITS } from "./smartSelect.js";

const DAYS = [
  ["MON", "Mon"], ["TUE", "Tue"], ["WED", "Wed"], ["THU", "Thu"],
  ["FRI", "Fri"], ["SAT", "Sat"], ["SUN", "Sun"],
];
const REQUIRED = ["TERM", "ACAD_CAREER", "COURSE CODE", "CLASS SECTION", "VENUE",
  "START TIME", "END TIME", "COURSE TITLE", ...DAYS.map(([day]) => day)];

export function normalizeCourseCode(value) {
  return String(value ?? "").replace(/\s+/g, "").toUpperCase();
}

function text(value) {
  if (value && typeof value === "object" && !(value instanceof Date)) {
    if ("result" in value) return text(value.result);
    if ("text" in value) return String(value.text).trim();
    if (Array.isArray(value.richText)) return value.richText.map((part) => part.text).join("").trim();
  }
  return String(value ?? "").trim();
}

function time(value) {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return [value.getUTCHours(), value.getUTCMinutes(), value.getUTCSeconds()]
      .map((part) => String(part).padStart(2, "0")).join(":");
  }
  if (typeof value === "number" && value >= 0 && value < 1) {
    const seconds = Math.round(value * 86400);
    if (seconds >= 86400) return null;
    return [Math.floor(seconds / 3600), Math.floor(seconds % 3600 / 60), seconds % 60]
      .map((part) => String(part).padStart(2, "0")).join(":");
  }
  const match = text(value).match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59 || Number(match[3] || 0) > 59) return null;
  return [match[1], match[2], match[3] || "00"].map((part) => part.padStart(2, "0")).join(":");
}

export function parseTimetableRows(rows) {
  if (!rows.length) throw new Error("The timetable is empty.");
  const headers = rows[0].map((value) => text(value).toUpperCase());
  const missing = REQUIRED.filter((column) => !headers.includes(column));
  if (missing.length) throw new Error(`Missing timetable columns: ${missing.join(", ")}.`);
  const index = Object.fromEntries(headers.map((header, i) => [header, i]));
  const value = (row, column) => row[index[column]];
  const years = new Set();
  const subclasses = new Map();
  const titles = new Map();
  const titleRows = new Map();
  const sessionRows = new WeakMap();
  const sessionVenues = new WeakMap();
  const warnings = { invalidRows: 0, missingTimes: 0, conflictingSessions: 0, conflictingTitles: 0, unsupportedTerms: 0 };
  const warningDetails = Object.fromEntries(Object.keys(warnings).map((key) => [key, []]));
  function warn(type, detail) {
    warnings[type]++;
    warningDetails[type].push(detail);
  }
  let matchedRows = 0;

  for (let index = 1; index < rows.length; index++) {
    const row = rows[index];
    const rowNumber = index + 1;
    const termText = text(value(row, "TERM"));
    if (!termText) continue;
    const term = termText.match(/^(\d{4}-\d{2,4})\s+Sem\s+([12])$/i);
    const code = normalizeCourseCode(value(row, "COURSE CODE"));
    const section = text(value(row, "CLASS SECTION"));
    const context = { row: rowNumber, term: termText, courseCode: code, classCode: section };
    if (!term) {
      warn("unsupportedTerms", { ...context, description: `Unsupported term: ${termText}` });
      continue;
    }
    years.add(term[1]);
    matchedRows++;
    if (!code || !section) {
      warn("invalidRows", { ...context, description: `Missing ${!code && !section ? "course code and class section" : !code ? "course code" : "class section"}.` });
      continue;
    }
    const title = text(value(row, "COURSE TITLE"));
    if (title && titles.has(code) && titles.get(code) !== title) {
      warn("conflictingTitles", { ...context, relatedRow: titleRows.get(code),
        description: `Title "${title}" differs from "${titles.get(code)}".` });
    } else if (title && !titles.has(code)) {
      titles.set(code, title);
      titleRows.set(code, rowNumber);
    }
    const key = JSON.stringify([term[1], term[2], code, section]);
    if (!subclasses.has(key)) {
      subclasses.set(key, {
        subClassId: key, courseCode: code, semester: term[2], classCode: section,
        instructors: [], sessions: [],
      });
    }
    const subclass = subclasses.get(key);
    for (const instructor of text(value(row, "INSTRUCTOR")).split(";").map((item) => item.trim()).filter(Boolean)) {
      if (!subclass.instructors.includes(instructor)) subclass.instructors.push(instructor);
    }
    const days = DAYS.filter(([day]) => text(value(row, day)).toUpperCase() === day);
    if (!days.length) continue;
    const start = time(value(row, "START TIME"));
    const end = time(value(row, "END TIME"));
    if (!start || !end || end <= start) {
      const startValue = start || text(value(row, "START TIME")) || "(blank)";
      const endValue = end || text(value(row, "END TIME")) || "(blank)";
      warn("missingTimes", { ...context,
        description: `${days.map(([, day]) => day).join(", ")}: start ${startValue}, end ${endValue}.` });
      continue;
    }
    const venueName = text(value(row, "VENUE"));
    for (const [, weekday] of days) {
      const previous = subclass.sessions.find((session) => session.weekday === weekday && session.timeStart === start);
      if (previous) {
        if (previous.timeEnd !== end) {
          warn("conflictingSessions", { ...context, relatedRow: sessionRows.get(previous),
            description: `${weekday} ${start}: end ${end}, venue ${venueName || "(blank)"}; previous end ${previous.timeEnd}, venue ${previous.venueName || "(blank)"}.` });
          if (!previous.venueName && venueName) {
            previous.venueName = venueName;
            previous.timeEnd = end;
            sessionRows.set(previous, rowNumber);
            sessionVenues.set(previous, [venueName]);
          }
        } else if (venueName) {
          const venues = sessionVenues.get(previous);
          if (!venues.includes(venueName)) {
            venues.push(venueName);
            previous.venueName = venues.join(" / ");
          }
        }
      } else {
        const session = { weekday, timeStart: start, timeEnd: end, venueName,
          building: null, floor: null, room: null };
        subclass.sessions.push(session);
        sessionRows.set(session, rowNumber);
        sessionVenues.set(session, venueName ? [venueName] : []);
      }
    }
  }
  if (years.size > 1) throw new Error("The workbook contains multiple academic years; import one year at a time.");
  if (!matchedRows || !subclasses.size) throw new Error("No usable Semester 1 or 2 subclasses were found.");
  return { year: [...years][0], titles: Object.fromEntries(titles), subclasses: [...subclasses.values()], warnings, warningDetails };
}

export async function parseTimetableFile(file) {
  if (!/\.xlsx$/i.test(file.name)) throw new Error("Please choose an .xlsx timetable.");
  const { default: ExcelJS } = await import("exceljs/dist/exceljs.min.js");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const worksheet = workbook.getWorksheet("timetable") || workbook.worksheets[0];
  if (!worksheet) throw new Error("The workbook contains no worksheets.");
  const rows = [];
  worksheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    const cells = [];
    for (let column = 1; column <= row.cellCount; column++) cells.push(row.getCell(column).value);
    rows[rowNumber - 1] = cells;
  });
  return parseTimetableRows(rows);
}

export function mergeTimetable(catalog, timetable) {
  const courses = new Map(catalog.map((course) => [course.courseCode, { ...course,
    offeredSemesters: [], availabilityKnown: Boolean(timetable) }]));
  if (!timetable) return { courses: [...courses.values()], subclasses: [], unknownCount: 0 };
  let unknownCount = 0;
  for (const subclass of timetable.subclasses) {
    let course = courses.get(subclass.courseCode);
    if (!course) {
      unknownCount++;
      course = { courseCode: subclass.courseCode, courseName: timetable.titles[subclass.courseCode] || subclass.courseCode,
        courseDescription: null, credits: COURSE_CREDITS, corequisite: null, prerequisiteGroups: [],
        mutuallyExclusiveCourses: [], relationsUnknown: true, offeredSemesters: [], availabilityKnown: true };
      courses.set(subclass.courseCode, course);
    }

    if (!course.offeredSemesters.includes(subclass.semester)) course.offeredSemesters.push(subclass.semester);
  }
  for (const course of courses.values()) {
    if (timetable.titles[course.courseCode]) course.courseName = timetable.titles[course.courseCode];
    course.offeredSemesters.sort();
  }
  return {
    courses: [...courses.values()].sort((a, b) => a.courseCode.localeCompare(b.courseCode)),
    subclasses: timetable.subclasses.map((subclass) => ({
      ...subclass, courseName: courses.get(subclass.courseCode).courseName,
      courseDescription: courses.get(subclass.courseCode).courseDescription,
    })),
    unknownCount,
  };
}

export function reconcileSubclasses(saved, subclasses) {
  const byId = new Map(subclasses.map((subclass) => [subclass.subClassId, subclass]));
  const byLegacyKey = new Map(subclasses.map((subclass) =>
    [JSON.stringify([subclass.courseCode, String(subclass.semester), subclass.classCode]), subclass]));
  return saved.map((old) =>
    byId.get(old.subClassId) ||
    ((typeof old.subClassId === "number" || /^\d+$/.test(String(old.subClassId)))
      ? byLegacyKey.get(JSON.stringify([old.courseCode, String(old.semester), old.classCode]))
      : null)).filter(Boolean);
}
