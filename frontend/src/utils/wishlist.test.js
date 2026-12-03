import assert from "node:assert/strict";
import test from "node:test";
import { selectCoursesForPlan } from "./smartSelect.js";
import {
  smartSelectCandidates,
  wishlistAfterManualSelection,
  wishlistAfterSmartSelect,
  wishlistItemCount,
} from "./wishlist.js";

function subclass(courseCode, classCode, weekday) {
  return {
    courseCode,
    classCode,
    subClassId: `${courseCode}-${classCode}`,
    semester: "1",
    sessions: [{ weekday, timeStart: "09:00", timeEnd: "10:00" }],
  };
}

test("counts specified subclasses and courses without specified subclasses", () => {
  const courses = [{ courseCode: "A" }, { courseCode: "B" }, { courseCode: "C" }];
  const a = subclass("A", "1A", "Mon");
  const b1 = subclass("B", "1A", "Tue");
  const b2 = subclass("B", "1B", "Wed");
  assert.equal(wishlistItemCount(courses, []), 3);
  assert.equal(wishlistItemCount(courses, [a, b1, b2]), 4);
  assert.equal(wishlistItemCount(courses, [a]), 3);
  assert.equal(wishlistItemCount([], []), 0);
});

test("Smart Select considers every unspecified alternative but only specified alternatives", () => {
  const courses = [{ courseCode: "A" }, { courseCode: "B" }];
  const a1 = subclass("A", "1A", "Mon");
  const a2 = subclass("A", "1B", "Tue");
  const b1 = subclass("B", "1A", "Mon");
  const b2 = subclass("B", "1B", "Wed");
  const other = subclass("C", "1A", "Fri");
  const catalog = [a1, a2, b1, b2, other];

  const candidates = smartSelectCandidates(courses, catalog, [b1]);
  assert.deepEqual(candidates, [a1, a2, b1]);
  const plan = selectCoursesForPlan({ courses, subclasses: candidates });
  assert.deepEqual(plan.selections.map((selection) => selection.subClassId), [
    a2.subClassId, b1.subClassId,
  ]);
  assert.deepEqual(smartSelectCandidates(courses, catalog, []), [a1, a2, b1, b2]);
});

test("removing a Smart Select choice restores a course-only wishlist but keeps explicit choices", () => {
  const a = subclass("A", "1A", "Mon");
  const b = subclass("B", "1A", "Tue");
  const automatic = wishlistAfterSmartSelect([b], [a, b]);
  assert.deepEqual(automatic, [b, { ...a, smartSelectAdded: true }]);
  assert.deepEqual(wishlistAfterManualSelection(automatic, [], []), [b]);
  assert.deepEqual(wishlistAfterSmartSelect(automatic, [b]), [b]);
});

test("replacing automatic selections preserves explicit alternatives and tracks new automatic choices", () => {
  const a1 = subclass("A", "1A", "Mon");
  const a2 = subclass("A", "1B", "Tue");
  const b1 = subclass("B", "1A", "Wed");
  const b2 = subclass("B", "1B", "Thu");
  const automatic = wishlistAfterSmartSelect([], [a1, b1]);
  const withExplicit = [...automatic, a2];
  assert.deepEqual(wishlistAfterSmartSelect(withExplicit, [a2, b2]), [
    a2, { ...b2, smartSelectAdded: true },
  ]);
  assert.deepEqual(wishlistAfterManualSelection(automatic, [a2], [a2]), [a2]);
});
