import assert from "node:assert/strict";
import test from "node:test";
import subclassesToTimetableCourses from "./subclassesToTimetableCourses.js";

test("only converts Monday-to-Friday sessions into timetable entries", () => {
  const entries = subclassesToTimetableCourses([
    {
      courseCode: "COMP1001",
      classCode: "1A",
      sessions: [
        { weekday: "Mon", timeStart: "09:30:00", timeEnd: "10:20:00" },
        { weekday: "Sat", timeStart: "09:30:00", timeEnd: "10:20:00" },
        { weekday: "Sun", timeStart: "09:30:00", timeEnd: "10:20:00" },
      ],
    },
  ]);

  assert.equal(entries.length, 1);
  assert.equal(entries[0].day, "Monday");
});
