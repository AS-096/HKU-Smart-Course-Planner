import assert from "node:assert/strict";
import test from "node:test";
import { addAuditCourses } from "./auditSelections.js";

const catalog = [
  {
    courseCode: "COMP1001",
    courseName: "First course",
    offeredSemesters: ["1"],
    prerequisiteGroups: [["COMP1000"]],
  },
  { courseCode: "COMP1002", courseName: "Second course", offeredSemesters: ["2"] },
  { courseCode: "COMP1003", courseName: "Unavailable", offeredSemesters: [] },
];
const requirements = [{
  id: "major",
  creditsNeeded: 12,
  courses: ["COMP1001", "COMP1002"],
  subrequirements: [{
    id: "core",
    creditsNeeded: 6,
    courses: ["COMP1001", "COMP1002"],
  }],
}];

test("adds offered audit courses once with their requirement credit groups", () => {
  const choices = addAuditCourses(
    [],
    ["COMP1001", "COMP1001", "COMP1003", "UNKNOWN"],
    catalog,
    requirements,
  );
  assert.equal(choices.length, 1);
  assert.equal(choices[0].courseCode, "COMP1001");
  assert.equal(choices[0].fromAudit, true);
  assert.deepEqual(choices[0].requirementOptions, [[
    { id: "core", credits: 6 },
    { id: "major", credits: 12 },
  ]]);
  assert.deepEqual(choices[0].prerequisiteGroups, [["COMP1000"]]);
});

test("keeps manually selected courses and existing wishlist ordering and plan state", () => {
  const manual = { courseCode: "COMP1002", inPlan: true };
  const choices = addAuditCourses([manual], ["COMP1001", "COMP1002"], catalog, requirements);
  assert.equal(choices[0], manual);
  assert.equal(choices[1].courseCode, "COMP1001");
});

test("refreshes existing audit metadata and re-adds a removed course only on request", () => {
  const previous = {
    courseCode: "COMP1001",
    courseName: "Old name",
    fromAudit: true,
    inPlan: true,
  };
  const refreshed = addAuditCourses([previous], ["COMP1001"], catalog, requirements);
  assert.equal(refreshed[0].courseName, "First course");
  assert.equal(refreshed[0].inPlan, true);

  const removed = refreshed.filter((choice) => choice.courseCode !== "COMP1001");
  assert.deepEqual(addAuditCourses(removed, [], catalog, requirements), []);
  const readded = addAuditCourses(removed, ["COMP1001"], catalog, requirements);
  assert.equal(readded[0].courseCode, "COMP1001");
  assert.equal(readded[0].inPlan, false);
});
