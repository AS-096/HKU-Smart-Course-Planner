import assert from "node:assert/strict";
import test from "node:test";
import {
  filterBlockedTimesForExport,
  hasOverlappingBlockedTimes,
  hasAvailableSubclassForSemesters,
  isValidBlockedTime,
  normalizeBlockedTimes,
  scheduleConflictsWithBlockedTimes,
  subclassConflictsWithBlockedTimes,
} from "./timeBlocking.js";

function subclass(weekday, timeStart, timeEnd, semester = "1", courseCode = "COMP2396") {
  return {
    courseCode,
    semester,
    sessions: [{ weekday, timeStart, timeEnd }],
  };
}

const wednesdayBlock = {
  dayOfWeek: "Wednesday",
  startTime: "14:30",
  endTime: "18:30",
};

test("includes saved blocks in image export by default and respects opt-outs", () => {
  const blockedTimes = [
    wednesdayBlock,
    { ...wednesdayBlock, includeInExport: true },
    { ...wednesdayBlock, includeInExport: false },
  ];

  assert.deepEqual(filterBlockedTimesForExport(blockedTimes), blockedTimes.slice(0, 2));
});

test("validates day values and increasing time ranges", () => {
  assert.equal(isValidBlockedTime(wednesdayBlock), true);
  assert.equal(isValidBlockedTime({ ...wednesdayBlock, semester: "2" }), true);
  assert.equal(isValidBlockedTime({ ...wednesdayBlock, semester: "3" }), false);
  assert.equal(
    isValidBlockedTime({ ...wednesdayBlock, startTime: "23:00", endTime: "24:00" }),
    true,
  );
  assert.equal(
    isValidBlockedTime({ ...wednesdayBlock, startTime: "24:00", endTime: "24:30" }),
    false,
  );
  assert.equal(isValidBlockedTime({ ...wednesdayBlock, dayOfWeek: "Funday" }), false);
  assert.equal(isValidBlockedTime({ ...wednesdayBlock, startTime: "18:30" }), false);
  assert.equal(isValidBlockedTime({ ...wednesdayBlock, startTime: "25:00" }), false);
  assert.equal(isValidBlockedTime({ ...wednesdayBlock, dayOfWeek: "Saturday" }), false);
});

test("blocked periods ending at midnight conflict with late sessions", () => {
  const lateBlock = { dayOfWeek: "Friday", startTime: "23:00", endTime: "24:00" };
  assert.equal(
    subclassConflictsWithBlockedTimes(
      subclass("Fri", "23:30:00", "23:59:00"),
      [lateBlock],
    ),
    true,
  );
});

test("rejects overlapping blocks on the same weekday but permits adjacent blocks", () => {
  const first = { dayOfWeek: "Monday", startTime: "09:30", endTime: "12:30" };
  assert.equal(
    hasOverlappingBlockedTimes([
      first,
      { dayOfWeek: "Monday", startTime: "12:00", endTime: "13:00" },
    ]),
    true,
  );
  assert.equal(
    hasOverlappingBlockedTimes([
      first,
      { dayOfWeek: "Monday", startTime: "12:30", endTime: "13:00" },
    ]),
    false,
  );
  assert.equal(
    hasOverlappingBlockedTimes([
      first,
      { dayOfWeek: "Tuesday", startTime: "10:00", endTime: "11:00" },
    ]),
    false,
  );
  assert.equal(
    hasOverlappingBlockedTimes([
      { ...first, semester: "1" },
      { ...first, semester: "2" },
    ]),
    false,
  );
});

test("normalizes previously saved weekend and overlapping blocks", () => {
  const normalized = normalizeBlockedTimes([
    { dayOfWeek: "Saturday", startTime: "09:30", endTime: "13:30" },
    { dayOfWeek: "Monday", startTime: "09:30", endTime: "12:30" },
    { dayOfWeek: "Monday", startTime: "11:30", endTime: "13:00" },
  ]);
  assert.equal(normalized.removedCount, 2);
  assert.deepEqual(normalized.blockedTimes, [
    { dayOfWeek: "Monday", startTime: "09:30", endTime: "12:30", semester: "1" },
  ]);
  assert.equal(normalized.migratedCount, 1);
});

test("blocked times only conflict with subclasses in their semester", () => {
  const semesterOneBlock = { ...wednesdayBlock, semester: "1" };
  assert.equal(
    subclassConflictsWithBlockedTimes(
      subclass("Wed", "15:30:00", "17:20:00", "1"),
      [semesterOneBlock],
    ),
    true,
  );
  assert.equal(
    subclassConflictsWithBlockedTimes(
      subclass("Wed", "15:30:00", "17:20:00", "2"),
      [semesterOneBlock],
    ),
    false,
  );
});

test("detects one blocked slot and a partial overlap", () => {
  assert.equal(
    subclassConflictsWithBlockedTimes(
      subclass("Wed", "15:30:00", "17:20:00"),
      [wednesdayBlock],
    ),
    true,
  );
  assert.equal(
    subclassConflictsWithBlockedTimes(
      subclass("Wed", "18:20:00", "19:00:00"),
      [wednesdayBlock],
    ),
    true,
  );
});

test("detects multiple valid blocks across multiple days", () => {
  const blockedTimes = [
    { dayOfWeek: "Monday", startTime: "09:30", endTime: "12:30" },
    wednesdayBlock,
    { dayOfWeek: "Friday", startTime: "09:30", endTime: "13:30" },
  ];

  assert.equal(
    subclassConflictsWithBlockedTimes(
      subclass("Mon", "10:00:00", "11:00:00"),
      blockedTimes,
    ),
    true,
  );
  assert.equal(
    subclassConflictsWithBlockedTimes(
      subclass("Fri", "12:30:00", "14:00:00"),
      blockedTimes,
    ),
    true,
  );
  assert.equal(
    subclassConflictsWithBlockedTimes(
      subclass("Mon", "13:00:00", "14:00:00"),
      [
        { dayOfWeek: "Monday", startTime: "09:30", endTime: "10:30" },
        { dayOfWeek: "Monday", startTime: "12:30", endTime: "13:30" },
      ],
    ),
    true,
  );
});

test("treats touching boundaries as available", () => {
  assert.equal(
    subclassConflictsWithBlockedTimes(
      subclass("Wed", "13:30:00", "14:30:00"),
      [wednesdayBlock],
    ),
    false,
  );
  assert.equal(
    subclassConflictsWithBlockedTimes(
      subclass("Wed", "18:30:00", "19:20:00"),
      [wednesdayBlock],
    ),
    false,
  );
});

test("detects complete overlap and permits unrelated times or days", () => {
  assert.equal(
    subclassConflictsWithBlockedTimes(
      subclass("Wed", "14:30:00", "18:30:00"),
      [wednesdayBlock],
    ),
    true,
  );
  assert.equal(
    subclassConflictsWithBlockedTimes(
      subclass("Wed", "09:00:00", "10:00:00"),
      [wednesdayBlock],
    ),
    false,
  );
  assert.equal(
    subclassConflictsWithBlockedTimes(
      subclass("Tue", "15:30:00", "17:20:00"),
      [wednesdayBlock],
    ),
    false,
  );
});

test("keeps a course searchable when at least one subclass fits", () => {
  const course = { courseCode: "COMP2396" };
  const subclasses = [
    subclass("Wed", "15:30:00", "17:20:00"),
    subclass("Tue", "15:30:00", "17:20:00", "1"),
  ];

  assert.equal(
    hasAvailableSubclassForSemesters(course, subclasses, ["1"], [wednesdayBlock]),
    true,
  );
  assert.equal(
    hasAvailableSubclassForSemesters(
      course,
      [subclasses[0]],
      ["1"],
      [wednesdayBlock],
    ),
    false,
  );
  assert.equal(
    hasAvailableSubclassForSemesters(course, subclasses, ["2"], [wednesdayBlock]),
    true,
  );
});

test("allows a schedule only when every selected subclass avoids blocked times", () => {
  const selected = [
    subclass("Tue", "10:00:00", "11:00:00", "1", "COMP1001"),
    subclass("Wed", "15:30:00", "17:20:00", "1", "COMP2396"),
  ];

  assert.equal(
    scheduleConflictsWithBlockedTimes(selected, [wednesdayBlock]),
    true,
  );
  assert.equal(
    scheduleConflictsWithBlockedTimes(
      selected.filter((item) => item.courseCode !== "COMP2396"),
      [wednesdayBlock],
    ),
    false,
  );
});
