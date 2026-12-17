import assert from "node:assert/strict";
import test from "node:test";
import {
  BLOCKED_TIMES_STORAGE_KEY,
  PLANNER_STATE_STORAGE_KEY,
  emptyPlannerState,
  readBlockedTimes,
  readPlannerState,
  writeBlockedTimes,
  writePlannerState,
} from "./plannerStorage.js";

function createStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

test("defaults when there are no saved selections or blocked times", () => {
  const storage = createStorage();
  assert.deepEqual(readPlannerState(storage), emptyPlannerState());
  assert.equal(readBlockedTimes(storage), null);
});

test("round-trips compact choices, wishlisted and selected subclasses, locks and wishlist order", () => {
  const storage = createStorage();
  const selections = {
    courseChoices: [
      {
        courseCode: "COMP1001",
        courseName: "Intro",
        credits: 6,
        inPlan: true,
        requirementOptions: [{ id: "major" }],
      },
      { courseCode: "COMP1002", inPlan: false, fromAudit: true },
    ],
    selectedSubclasses: [{ subClassId: 123, courseCode: "COMP1001", semester: "1", classCode: "A", sessions: [{ day: "Monday" }] }],
    wishlistedSubclasses: [{ subClassId: 123, courseCode: "COMP1001", semester: "1", classCode: "A", sessions: [{ day: "Monday" }], smartSelectAdded: true }],
    lockedCourseCodes: new Set(["COMP1001"]),
    completedCourseCodes: ["COMP1000"],
    manualRequirements: [{ id: "manual-1", name: "Electives", creditsNeeded: 12, courses: ["COMP1001"] }],
    auditRequirements: null,
  };
  writePlannerState(storage, selections);
  const stored = JSON.parse(storage.getItem(PLANNER_STATE_STORAGE_KEY));
  assert.equal(stored.version, 2);
  assert.equal(stored.courseChoices[0].courseName, undefined);
  assert.equal(stored.selectedSubclasses[0].sessions, undefined);
  assert.deepEqual(readPlannerState(storage), {
    courseChoices: [
      { courseCode: "COMP1001", inPlan: true, requirementOptions: [{ id: "major" }] },
      { courseCode: "COMP1002", inPlan: false, fromAudit: true },
    ],
    selectedSubclasses: [{ subClassId: 123, courseCode: "COMP1001", semester: "1", classCode: "A" }],
    wishlistedSubclasses: [{ subClassId: 123, courseCode: "COMP1001", semester: "1", classCode: "A", smartSelectAdded: true }],
    lockedCourseCodes: ["COMP1001"],
    completedCourseCodes: ["COMP1000"],
    manualRequirements: [{ id: "manual-1", name: "Electives", creditsNeeded: 12, courses: ["COMP1001"] }],
    auditRequirements: null,
  });
});

test("migrates legacy v1 localStorage format to compact v2 in place", () => {
  const storage = createStorage();
  storage.setItem(PLANNER_STATE_STORAGE_KEY, JSON.stringify({
    courseChoices: [{ courseCode: "COMP2119", courseName: "Data Structures", credits: 6, inPlan: true }],
    selectedSubclasses: [{ subClassId: 456, courseCode: "COMP2119", semester: 2, classCode: "B", sessions: [{ day: "Tuesday" }] }],
    wishlistedSubclasses: [{ subClassId: 456, courseCode: "COMP2119", sessions: [{ day: "Tuesday" }] }],
    lockedCourseCodes: ["COMP2119"],
  }));

  const migrated = readPlannerState(storage);
  assert.deepEqual(migrated, {
    courseChoices: [{ courseCode: "COMP2119", inPlan: true }],
    selectedSubclasses: [{ subClassId: 456, courseCode: "COMP2119", semester: "2", classCode: "B" }],
    wishlistedSubclasses: [{ subClassId: 456, courseCode: "COMP2119" }],
    lockedCourseCodes: ["COMP2119"],
    completedCourseCodes: [],
    manualRequirements: [],
    auditRequirements: null,
  });
  const saved = JSON.parse(storage.getItem(PLANNER_STATE_STORAGE_KEY));
  assert.equal(saved.version, 2);
  assert.equal(saved.courseChoices[0].courseName, undefined);
  assert.equal(saved.selectedSubclasses[0].sessions, undefined);
});

test("defaults missing completed courses to an empty list", () => {
  const storage = createStorage();
  storage.setItem(PLANNER_STATE_STORAGE_KEY, JSON.stringify({
    courseChoices: [],
    selectedSubclasses: [],
    lockedCourseCodes: [],
  }));
  assert.deepEqual(readPlannerState(storage).completedCourseCodes, []);
});

test("rejects an invalid automatic wishlist marker", () => {
  const storage = createStorage();
  storage.setItem(PLANNER_STATE_STORAGE_KEY, JSON.stringify({
    courseChoices: [],
    selectedSubclasses: [],
    wishlistedSubclasses: [{ courseCode: "COMP1001", subClassId: 123, smartSelectAdded: "yes" }],
    lockedCourseCodes: [],
  }));
  assert.throws(() => readPlannerState(storage), /invalid/);
});

test("rejects malformed or invalid saved selections without overwriting them", () => {
  const storage = createStorage();
  for (const saved of ["{", "[]", JSON.stringify({
    courseChoices: [null],
    selectedSubclasses: [],
    lockedCourseCodes: [],
  })]) {
    storage.setItem(PLANNER_STATE_STORAGE_KEY, saved);
    assert.throws(() => readPlannerState(storage));
    assert.equal(storage.getItem(PLANNER_STATE_STORAGE_KEY), saved);
  }
});

test("round-trips blocked times and preserves migration and removal counts", () => {
  const storage = createStorage();
  const block = { dayOfWeek: "Monday", startTime: "09:00", endTime: "10:00" };
  writeBlockedTimes(storage, [block, { ...block, dayOfWeek: "Saturday" }]);
  assert.deepEqual(readBlockedTimes(storage), {
    blockedTimes: [{ ...block, semester: "1" }],
    migratedCount: 1,
    removedCount: 1,
  });
});

test("rejects malformed blocked times and propagates storage failures", () => {
  const storage = createStorage();
  for (const saved of ["{", "{}"]) {
    storage.setItem(BLOCKED_TIMES_STORAGE_KEY, saved);
    assert.throws(() => readBlockedTimes(storage));
    assert.equal(storage.getItem(BLOCKED_TIMES_STORAGE_KEY), saved);
  }

  const failure = new Error("storage unavailable");
  const unavailable = {
    getItem: () => { throw failure; },
    setItem: () => { throw failure; },
  };
  assert.throws(() => readPlannerState(unavailable), failure);
  assert.throws(() => readBlockedTimes(unavailable), failure);
  assert.throws(() => writePlannerState(unavailable, emptyPlannerState()), failure);
  assert.throws(() => writeBlockedTimes(unavailable, []), failure);
});
