import assert from "node:assert/strict";
import test from "node:test";
import { formatCourseGroups, mergeCourseCatalog, normalizeCatalogCourse, normalizeCourseCatalog, parseCourseGroups, refreshCatalogChoices } from "./courseCatalog.js";

test("validates and normalizes imported courses without retaining timetable fields", () => {
  const [course] = normalizeCourseCatalog([{
    courseCode: "COMP 1001", courseName: " Test ", credits: 3,
    prerequisiteGroups: [["comp 1002", "COMP1003"]], corequisite: [["COMP1004"]],
    mutuallyExclusiveCourses: ["COMP1005"], offeredSemesters: ["1"], isOffered: true,
  }]);
  assert.equal(course.courseCode, "COMP1001");
  assert.equal(course.courseName, "Test");
  assert.deepEqual(course.prerequisiteGroups, [["COMP1002", "COMP1003"]]);
  assert.deepEqual(course.corequisite, [["COMP1004"]]);
  assert.equal("offeredSemesters" in course, false);
  assert.equal("isOffered" in course, false);
  assert.equal(course.courseDescription, null);
});

test("rejects malformed or duplicate imports before they can replace the catalog", () => {
  const course = { courseCode: "COMP1001", courseName: "Test" };
  assert.throws(() => normalizeCourseCatalog({}), /JSON array/);
  assert.throws(() => normalizeCourseCatalog([course, { ...course, courseCode: "comp 1001" }]), /Duplicate/);
  assert.throws(() => normalizeCourseCatalog([{ ...course, credits: -1 }]), /credits/);
  assert.throws(() => normalizeCourseCatalog([{ ...course, corequisite: [["COMP1002"], []] }]), /corequisites/);
  assert.throws(() => normalizeCourseCatalog([{ ...course, prerequisiteGroups: ["COMP1002"] }]), /prerequisites/);
});

test("merges matching codes and preserves unrelated courses", () => {
  const current = normalizeCourseCatalog([
    { courseCode: "COMP1001", courseName: "First" },
    { courseCode: "COMP1002", courseName: "Second" },
  ]);
  const incoming = normalizeCourseCatalog([
    { courseCode: "comp 1001", courseName: "Updated", credits: 3 },
    { courseCode: "COMP1003", courseName: "Third" },
  ]);
  const merged = mergeCourseCatalog(current, incoming);
  assert.deepEqual(merged.map((course) => course.courseCode), ["COMP1001", "COMP1002", "COMP1003"]);
  assert.equal(merged[0].courseName, "Updated");
  assert.equal(merged[0].credits, 3);
  assert.equal(merged[1], current[1]);
});

test("edits AND-of-OR requirements and defaults missing credits", () => {
  const parsed = parseCourseGroups("COMP1001 OR COMP1002\nCOMP1003");
  assert.deepEqual(parsed, [["COMP1001", "COMP1002"], ["COMP1003"]]);
  assert.equal(formatCourseGroups(parsed), "COMP1001 OR COMP1002\nCOMP1003");
  assert.throws(() => parseCourseGroups("COMP1001 OR "), /course code/);
  assert.equal(normalizeCatalogCourse({ courseCode: "NEW1000", courseName: "New" }).credits, 6);
});

test("refreshes saved choices when timetable-only courses are added or catalog courses removed", () => {
  const choices = [
    { courseCode: "NEW1000", relationsUnknown: true, inPlan: true, prerequisiteGroups: [] },
    { courseCode: "OLD1000", credits: 3, prerequisiteGroups: [["COMP1001"]], corequisite: "COMP1002" },
  ];
  const updated = refreshCatalogChoices(choices, [{
    courseCode: "NEW1000", credits: 3, prerequisiteGroups: [["COMP1003"]], offeredSemesters: ["1"],
  }], true);
  assert.equal(updated[0].relationsUnknown, false);
  assert.equal(updated[0].inPlan, true);
  assert.deepEqual(updated[0].prerequisiteGroups, [["COMP1003"]]);
  assert.equal(updated[1].isKnownCourse, false);
  assert.equal(updated[1].credits, 6);
  assert.deepEqual(updated[1].prerequisiteGroups, []);
  assert.equal(updated[1].corequisite, null);
});
