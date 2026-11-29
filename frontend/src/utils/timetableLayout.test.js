import assert from "node:assert/strict";
import test from "node:test";
import { blockPlacement, timeSlots, timetableEndMinutes } from "./timetableLayout.js";

test("timetable ends at 11 PM while retaining the 10:30 PM row", () => {
  assert.equal(timeSlots.length, 29);
  assert.equal(timeSlots.at(-1).id, "22:30");
  assert.equal(timetableEndMinutes, 23 * 60);
});

test("a class ending at 10:50 PM fits in the final timetable row", () => {
  assert.deepEqual(
    blockPlacement({
      day: "Wednesday",
      startTime: "18:00",
      endTime: "22:50",
    }),
    { gridColumn: 4, gridRow: "20 / span 10" },
  );
});
