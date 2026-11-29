import assert from "node:assert/strict";
import test from "node:test";
import { buildRequirementOptions, withRequirementOptions } from "./requirementCredits.js";

function requirement(id, creditsNeeded, courses, subrequirements = []) {
  return { id, name: id, creditsNeeded, courses, subrequirements };
}

function subrequirement(id, creditsNeeded, courses) {
  return { id, name: id, creditsNeeded, courses };
}

test("combines manual and audit requirements as alternative credit chains for existing courses", () => {
  const courses = [{ courseCode: "A" }, { courseCode: "B" }];
  const audit = [requirement("audit", 6, ["A"])];
  const manual = [requirement("manual", 12, ["A", "B"])];
  const result = withRequirementOptions(courses, audit, manual);
  assert.deepEqual(result[0].requirementOptions, [[{ id: "audit", credits: 6 }], [{ id: "manual", credits: 12 }]]);
  assert.deepEqual(result[1].requirementOptions, [[{ id: "manual", credits: 12 }]]);
  assert.equal(courses[0].requirementOptions, undefined);
});

test("a course in a sub-requirement counts towards the sub-requirement and its parent", () => {
  const options = buildRequirementOptions([
    requirement("req", 18, ["A"], [subrequirement("req-sub", 6, ["A"])]),
  ]);

  assert.deepEqual(options.get("A"), [
    [
      { id: "req-sub", credits: 6 },
      { id: "req", credits: 18 },
    ],
  ]);
});

test("a course listed only on the requirement is capped by the requirement alone", () => {
  const options = buildRequirementOptions([
    requirement("req", 12, ["A", "B"], [subrequirement("req-sub", 6, ["B"])]),
  ]);

  assert.deepEqual(options.get("A"), [[{ id: "req", credits: 12 }]]);
  assert.deepEqual(options.get("B"), [
    [
      { id: "req-sub", credits: 6 },
      { id: "req", credits: 12 },
    ],
  ]);
});

test("a course shared by two requirements can be counted towards either", () => {
  const options = buildRequirementOptions([
    requirement("first", 6, ["A"]),
    requirement("second", 12, ["A"]),
  ]);

  assert.deepEqual(options.get("A"), [
    [{ id: "first", credits: 6 }],
    [{ id: "second", credits: 12 }],
  ]);
});

test("groups with no credits left are left unconstrained", () => {
  const options = buildRequirementOptions([
    requirement("done", 0, ["A"]),
    requirement("open", 0, ["B"], [subrequirement("open-sub", 6, ["B"])]),
  ]);

  assert.equal(options.has("A"), false);
  // Only the sub-requirement still needs credits, so only it caps the course.
  assert.deepEqual(options.get("B"), [[{ id: "open-sub", credits: 6 }]]);
});

test("the same course listed twice for one group yields a single chain", () => {
  const options = buildRequirementOptions([
    requirement("req", 6, ["A"], [
      subrequirement("req-sub", 6, ["A", "A"]),
      subrequirement("req-sub-2", 6, ["A"]),
    ]),
  ]);

  assert.deepEqual(options.get("A"), [
    [
      { id: "req-sub", credits: 6 },
      { id: "req", credits: 6 },
    ],
    [
      { id: "req-sub-2", credits: 6 },
      { id: "req", credits: 6 },
    ],
  ]);
});

test("handles missing or malformed requirement data", () => {
  assert.equal(buildRequirementOptions(undefined).size, 0);
  assert.equal(buildRequirementOptions(null).size, 0);
  assert.equal(buildRequirementOptions([{ id: "req" }]).size, 0);
});
