import assert from "node:assert/strict";
import test from "node:test";
import { createTimetableIcs } from "./calendarExport.js";
import { defaultSchoolDates, readSchoolDates, validateSchoolDates, writeSchoolDates } from "./schoolDates.js";

const now = new Date("2026-01-01T00:00:00Z");
const course = { name: "COMP1001", subclass: "1A", day: "Monday", startTime: "09:00", endTime: "10:00", venue: "A" };
const blocked = { name: "Personal", dayOfWeek: "Monday", startTime: "23:00", endTime: "24:00" };
const events = (ics) => ics.replace(/\r\n /g, "").split("BEGIN:VEVENT\r\n").slice(1).map((part) => part.split("END:VEVENT")[0]);

test("calendar dates and no-school ranges apply only to classes and include semester endpoints", () => {
  const dates = defaultSchoolDates();
  dates["1"] = {
    start: "2026-09-01", end: "2026-09-28",
    noSchool: [
      { start: "2026-09-07", end: "2026-09-14" },
      { start: "2026-09-14", end: "2026-09-14" },
      { start: "2026-09-28", end: "2026-10-05" },
    ],
  };
  const [classEvent, personalEvent] = events(createTimetableIcs([course], "1", [blocked], dates, now));
  assert.match(classEvent, /DTSTART;TZID=Asia\/Hong_Kong:20260907T090000/);
  assert.match(classEvent, /RRULE:FREQ=WEEKLY;UNTIL=20260928T155959Z/);
  assert.match(classEvent, /EXDATE;TZID=Asia\/Hong_Kong:20260907T090000,20260914T090000,20260928T090000/);
  assert.doesNotMatch(personalEvent, /EXDATE/);
  assert.match(personalEvent, /DTEND;TZID=Asia\/Hong_Kong:20260908T000000/);
});

test("exports semester 2 independently and omits weekdays outside a short semester", () => {
  const dates = defaultSchoolDates();
  dates["2"] = { start: "2027-01-20", end: "2027-01-22", noSchool: [{ start: "2027-01-21", end: "2027-01-21" }] };
  const result = events(createTimetableIcs([course, { ...course, day: "Thursday" }], "2", [], dates, now));
  assert.equal(result.length, 1);
  assert.match(result[0], /DTSTART;TZID=Asia\/Hong_Kong:20270121T090000/);
  assert.match(result[0], /EXDATE;TZID=Asia\/Hong_Kong:20270121T090000/);
  assert.match(result[0], /UNTIL=20270122T155959Z/);
});

test("folds long UTF-8 calendar lines and preserves escaped text", () => {
  const dates = defaultSchoolDates();
  dates["1"].noSchool = [{ start: dates["1"].start, end: dates["1"].end }];
  const ics = createTimetableIcs([{ ...course, venue: `${"教室".repeat(30)}, A;B` }], "1", [], dates, now);
  assert.ok(ics.split("\r\n").every((line) => Buffer.byteLength(line, "utf8") <= 75));
  const [event] = events(ics);
  assert.ok(event.includes(`LOCATION:${"教室".repeat(30)}\\, A\\;B`));
  assert.match(event, /20261130T090000/);
});

test("school dates persist and invalid dates or storage errors are surfaced", () => {
  const data = new Map();
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const dates = readSchoolDates(storage);
  dates["1"].start = "2026-09-02";
  writeSchoolDates(storage, dates);
  assert.deepEqual(readSchoolDates(storage), dates);
  dates["1"].noSchool.push({ start: "2026-02-30", end: "2026-03-01" });
  assert.match(validateSchoolDates(dates), /invalid no-school/);
  assert.throws(() => writeSchoolDates(storage, dates), /invalid no-school/);
  assert.throws(() => createTimetableIcs([course], "1", [], dates, now), /invalid no-school/);
  assert.throws(() => readSchoolDates({ getItem() { throw new Error("unavailable"); } }), /unavailable/);
  dates["1"].noSchool.pop();
  dates["2"].end = "2027-01-17";
  assert.match(validateSchoolDates(dates), /Semester 2/);
});
