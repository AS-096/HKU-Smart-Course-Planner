import assert from "node:assert/strict";
import test from "node:test";
import {
  filterSubclassesByBlockedTimes,
  hasAvailableSubclassForSemesters,
  scheduleConflictsWithBlockedTimes,
} from "./timeBlocking.js";

test("blocked periods flow from subclass search into a safe planned timetable", () => {
  const blockedTimes = [
    { dayOfWeek: "Wednesday", startTime: "14:30", endTime: "18:30" },
  ];
  const subclasses = [
    {
      subClassId: 1,
      courseCode: "COMP2396",
      semester: "1",
      sessions: [{ weekday: "Wed", timeStart: "15:30:00", timeEnd: "17:20:00" }],
    },
    {
      subClassId: 2,
      courseCode: "COMP2396",
      semester: "1",
      sessions: [{ weekday: "Tue", timeStart: "15:30:00", timeEnd: "17:20:00" }],
    },
    {
      subClassId: 3,
      courseCode: "COMP1001",
      semester: "1",
      sessions: [{ weekday: "Mon", timeStart: "10:00:00", timeEnd: "11:00:00" }],
    },
  ];
  const course = { courseCode: "COMP2396" };

  const availableOptions = filterSubclassesByBlockedTimes(subclasses, blockedTimes);
  assert.deepEqual(availableOptions.map((item) => item.subClassId), [2, 3]);
  assert.equal(
    hasAvailableSubclassForSemesters(course, availableOptions, ["1"], blockedTimes),
    true,
  );

  const planned = filterSubclassesByBlockedTimes(
    [subclasses[0], subclasses[2]],
    blockedTimes,
  );
  assert.deepEqual(planned.map((item) => item.courseCode), ["COMP1001"]);
  assert.equal(scheduleConflictsWithBlockedTimes(planned, blockedTimes), false);
});
