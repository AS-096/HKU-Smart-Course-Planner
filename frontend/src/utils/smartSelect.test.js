import assert from "node:assert/strict";
import test from "node:test";
import blocksClash from "./blocksClash.js";
import { selectCoursesForPlan, wishlistScores } from "./smartSelect.js";
import { withRequirementOptions } from "./requirementCredits.js";

function session(weekday, timeStart, timeEnd) {
  return { weekday, timeStart, timeEnd };
}

function subclass(courseCode, { semester = "1", classCode = "1A", sessions } = {}) {
  const slot = [...courseCode].reduce((sum, character) => sum + character.charCodeAt(0), 0) % 50;
  const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri"][Math.floor(slot / 10)];
  const startHour = 8 + (slot % 10);

  return {
    subClassId: `${courseCode}-${semester}-${classCode}`,
    courseCode,
    semester,
    classCode,
    sessions: sessions ?? [
      session(
        weekday,
        `${String(startHour).padStart(2, "0")}:00`,
        `${String(startHour + 1).padStart(2, "0")}:00`,
      ),
    ],
  };
}

function course(courseCode) {
  return { courseCode, courseName: `Course ${courseCode}` };
}

test("ranks five distinct subclass combinations, including identical schedules", () => {
  const options = [
    subclass("A", { classCode: "1A", sessions: [session("Mon", "09:00", "10:00")] }),
    subclass("A", { classCode: "1B", sessions: [session("Mon", "09:00", "10:00")] }),
    subclass("B", { classCode: "1A", sessions: [session("Tue", "09:00", "10:00")] }),
    subclass("B", { classCode: "1B", sessions: [session("Tue", "09:00", "10:00")] }),
  ];
  const result = selectCoursesForPlan({
    courses: [course("A"), course("B")], subclasses: options,
    maxResults: 5, nodeLimit: Infinity, strictFixed: true,
  });
  assert.equal(result.results.length, 5);
  assert.deepEqual(result.results.map((item) => item.score), [3, 3, 3, 3, 2]);
  assert.equal(new Set(result.results.map((item) =>
    item.selections.map((selection) => selection.subClassId).join("|"))).size, 5);
  assert.equal(result.truncated, false);
});

test("reports a search limit and rejects conflicting fixed selections", () => {
  const options = [
    subclass("A", { sessions: [session("Mon", "09:00", "10:00")] }),
    subclass("B", { sessions: [session("Mon", "09:30", "10:30")] }),
  ];
  const input = { courses: [course("A"), course("B")], subclasses: options, maxResults: 5 };
  assert.equal(selectCoursesForPlan({ ...input, nodeLimit: 1 }).truncated, true);
  const fixed = selectCoursesForPlan({ ...input, lockedSubclasses: options, strictFixed: true });
  assert.equal(fixed.results.length, 0);
  assert.match(fixed.fixedError, /conflict/);
});

test("keeps fixed selections in every result and rejects limits they exceed", () => {
  const fixed = subclass("A", { sessions: [session("Mon", "09:00", "10:00")] });
  const alternative = subclass("A", { classCode: "1B", sessions: [session("Tue", "09:00", "10:00")] });
  const other = subclass("B", { sessions: [session("Wed", "09:00", "10:00")] });
  const input = {
    courses: [course("A"), course("B")], subclasses: [fixed, alternative, other],
    lockedSubclasses: [fixed], maxResults: 5, strictFixed: true,
  };
  const result = selectCoursesForPlan(input);
  assert.ok(result.results.length > 1);
  assert.ok(result.results.every((plan) =>
    plan.selections.some((selection) => selection.subClassId === fixed.subClassId)));
  const overLimit = selectCoursesForPlan({ ...input, semester1Limit: 0 });
  assert.equal(overLimit.results.length, 0);
  assert.match(overLimit.fixedError, /limits/);
});

test("manual and audit groups cap existing wishlist courses as alternative assignments", () => {
  const manual = [{ id: "manual", creditsNeeded: 6, courses: ["A", "B"] }];
  const audit = [{ id: "audit", creditsNeeded: 6, courses: ["A"] }];
  const result = selectCoursesForPlan({
    courses: withRequirementOptions([course("A"), course("B"), course("C")], audit, manual),
    subclasses: [
      subclass("A", { sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("B", { sessions: [session("Mon", "11:00", "12:00")] }),
      subclass("C", { sessions: [session("Tue", "09:00", "10:00")] }),
    ],
  });
  assert.deepEqual(result.selections.map((item) => item.courseCode), ["A", "B", "C"]);
  assert.deepEqual(result.selections[0].requirementIds, ["audit"]);
  assert.deepEqual(result.selections[1].requirementIds, ["manual"]);
  const manualOnly = selectCoursesForPlan({
    courses: withRequirementOptions([course("A"), course("B")], [], manual),
    subclasses: [subclass("A"), subclass("B")],
  });
  assert.equal(manualOnly.selections.length, 1);
});

test("the i-th wishlist row scores n - i + 1", () => {
  assert.deepEqual(wishlistScores([course("A"), course("B"), course("C")]), [3, 2, 1]);
  assert.deepEqual(wishlistScores([]), []);
});

test("keeps every course when nothing clashes", () => {
  const result = selectCoursesForPlan({
    courses: [course("A"), course("B"), course("C")],
    subclasses: [
      subclass("A", { sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("B", { sessions: [session("Mon", "11:00", "12:00")] }),
      subclass("C", { sessions: [session("Tue", "09:00", "10:00")] }),
    ],
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["A", "B", "C"]);
  assert.equal(result.score, 6);
  assert.deepEqual(result.skipped, []);
});

test("respects the per-semester credit limit and keeps the top rows", () => {
  const result = selectCoursesForPlan({
    courses: [course("A"), course("B"), course("C")],
    subclasses: [
      subclass("A", { sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("B", { sessions: [session("Mon", "11:00", "12:00")] }),
      subclass("C", { sessions: [session("Tue", "09:00", "10:00")] }),
    ],
    semester1Limit: 12,
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["A", "B"]);
  assert.equal(result.score, 5);
  assert.deepEqual(result.skipped, ["C"]);
});

test("uses each course's credits for semester limits, including fixed and zero-credit courses", () => {
  const courses = [
    { ...course("A"), credits: 12 },
    { ...course("B"), credits: 3 },
    { ...course("C"), credits: 3 },
    { ...course("D"), credits: 0 },
  ];
  const subclasses = courses.map((item, index) => subclass(item.courseCode, {
    sessions: [session(["Mon", "Tue", "Wed", "Thu"][index], "09:00", "10:00")],
  }));
  const input = { courses, subclasses, semester1Limit: 6, semester2Limit: 0 };
  assert.deepEqual(selectCoursesForPlan(input).selections.map((item) => item.courseCode), ["B", "C", "D"]);
  const fixed = selectCoursesForPlan({ ...input, lockedSubclasses: [subclasses[0]], strictFixed: true });
  assert.match(fixed.fixedError, /limits/);
  assert.deepEqual(selectCoursesForPlan({ ...input, semester1Limit: 0 }).selections.map((item) => item.courseCode), ["D"]);
});

test("uses course credits for requirement caps and rejects invalid values", () => {
  const courses = [
    { ...course("A"), credits: 3, requirementOptions: [[{ id: "group", credits: 9 }]] },
    { ...course("B"), credits: 6, requirementOptions: [[{ id: "group", credits: 9 }]] },
  ];
  const subclasses = [subclass("A"), subclass("B")];
  assert.deepEqual(selectCoursesForPlan({ courses, subclasses }).selections.map((item) => item.courseCode), ["A", "B"]);
  assert.throws(() => selectCoursesForPlan({ courses: [{ ...course("A"), credits: -1 }], subclasses }), /Invalid credits/);
});

test("enforces corequisites only when enabled and allows same-semester alternatives", () => {
  const courses = [{ ...course("A"), corequisite: [["B", "C"], ["D"]] }, course("C"), course("D")];
  const subclasses = [subclass("A"), subclass("C"), subclass("D")];
  assert.deepEqual(selectCoursesForPlan({ courses: [courses[0]], subclasses }).selections.map((item) => item.courseCode), ["A"]);
  const missing = selectCoursesForPlan({ courses: [courses[0]], subclasses, considerCorequisites: true });
  assert.deepEqual(missing.selections, []);
  const together = selectCoursesForPlan({ courses, subclasses, considerCorequisites: true });
  assert.deepEqual(together.selections.map((item) => item.courseCode), ["A", "C", "D"]);
});

test("allows a nonreciprocal corequisite completed earlier or planned in semester 1", () => {
  const courses = [{ ...course("A"), corequisite: "B" }, course("B")];
  const subclasses = [subclass("A", { semester: "2" }), subclass("B", { semester: "1" })];
  const result = selectCoursesForPlan({ courses, subclasses, considerCorequisites: true });
  assert.deepEqual(result.selections.map((item) => item.courseCode), ["A", "B"]);
  const completed = selectCoursesForPlan({
    courses: [courses[0]], subclasses, considerCorequisites: true, completedCourses: [" B "],
  });
  assert.deepEqual(completed.selections.map((item) => item.courseCode), ["A"]);
});

test("reciprocal corequisites must be in the same semester, even if one is completed", () => {
  const courses = [{ ...course("A"), corequisite: [["B"]] }, { ...course("B"), corequisite: [["A"]] }];
  const a = subclass("A", { semester: "2" });
  const b1 = subclass("B", { semester: "1" });
  const b2 = subclass("B", { semester: "2" });
  const separate = selectCoursesForPlan({
    courses, subclasses: [a, b1], completedCourses: ["B"], considerCorequisites: true,
  });
  assert.deepEqual(separate.selections, []);
  const together = selectCoursesForPlan({ courses, subclasses: [a, b2], considerCorequisites: true });
  assert.deepEqual(together.selections.map((item) => item.courseCode), ["A", "B"]);
  const completedOnly = selectCoursesForPlan({
    courses: [courses[0]], corequisiteCatalog: courses, subclasses: [a],
    completedCourses: ["B"], considerCorequisites: true,
  });
  assert.deepEqual(completedOnly.selections, []);
});

test("enforces corequisites for fixed subclasses and rejects malformed groups", () => {
  const courses = [{ ...course("A"), corequisite: [["B"]] }, course("B")];
  const a = subclass("A");
  const b = subclass("B");
  const input = { courses: [courses[0]], subclasses: [a], lockedSubclasses: [a],
    considerCorequisites: true, strictFixed: true };
  assert.match(selectCoursesForPlan(input).fixedError, /unsatisfied corequisites/);
  const withRequired = selectCoursesForPlan({ ...input, courses, subclasses: [a, b] });
  assert.deepEqual(withRequired.selections.map((item) => item.courseCode), ["A", "B"]);
  assert.throws(() => selectCoursesForPlan({
    courses: [{ ...course("A"), corequisite: "B or C" }], subclasses: [a], considerCorequisites: true,
  }), /Invalid corequisite groups/);
});

test("drops a course whose only subclass clashes with a kept one", () => {
  const result = selectCoursesForPlan({
    courses: [course("A"), course("B")],
    subclasses: [
      subclass("A", { sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("B", { sessions: [session("Mon", "09:30", "10:30")] }),
    ],
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["A"]);
  assert.equal(result.score, 2);
});

test("takes two lower rows over one top row when they score more together", () => {
  const result = selectCoursesForPlan({
    courses: [course("A"), course("B"), course("C"), course("D"), course("E")],
    subclasses: [
      // A spans both B and C, so keeping its 5 points would block the pair worth 4 + 3.
      subclass("A", { sessions: [session("Mon", "09:30", "11:30")] }),
      subclass("B", { sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("C", { sessions: [session("Mon", "11:00", "12:00")] }),
    ],
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["B", "C"]);
  assert.equal(result.score, 7);
});

test("falls back to another subclass when the first one clashes", () => {
  const result = selectCoursesForPlan({
    courses: [course("A"), course("B")],
    subclasses: [
      subclass("A", { sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("B", { classCode: "1A", sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("B", { classCode: "1B", sessions: [session("Tue", "09:00", "10:00")] }),
    ],
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["A", "B"]);
  assert.equal(result.selections[1].subclass.classCode, "1B");
});

test("avoids subclasses without a usable timeslot", () => {
  const result = selectCoursesForPlan({
    courses: [course("A"), course("B")],
    subclasses: [
      subclass("A", { classCode: "1A", sessions: [] }),
      subclass("A", { classCode: "1B", sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("B", { sessions: [{ weekday: "Mon", timeStart: null, timeEnd: null }] }),
    ],
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["A"]);
  assert.equal(result.selections[0].subclass.classCode, "1B");
  assert.deepEqual(result.skipped, ["B"]);
});

test("keeps a locked course and its timetable blocks fixed", () => {
  const result = selectCoursesForPlan({
    courses: [course("A"), course("B"), course("C")],
    subclasses: [
      subclass("A", { sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("B", { sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("C", { sessions: [session("Tue", "09:00", "10:00")] }),
    ],
    lockedSubclasses: [{ courseCode: "B", subClassId: "B-1-1A" }],
    semester1Limit: 12,
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["B", "C"]);
  assert.deepEqual(result.skipped, ["A"]);
});

test("locked courses use one slot in their semester limit", () => {
  const result = selectCoursesForPlan({
    courses: [course("A"), course("B"), course("C")],
    subclasses: [
      subclass("A"),
      subclass("B"),
      subclass("C"),
    ],
    lockedSubclasses: [{ courseCode: "A", subClassId: "A-1-1A" }],
    semester1Limit: 12,
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["A", "B"]);
  assert.equal(result.selections[0].subClassId, "A-1-1A");
  assert.deepEqual(result.skipped, ["C"]);
});

test("locked courses credit requirement fulfillment before selecting other courses", () => {
  const requirement = [[{ id: "req", credits: 6 }]];
  const result = selectCoursesForPlan({
    courses: [audited("A", requirement), audited("B", requirement), course("C")],
    subclasses: [subclass("A"), subclass("B"), subclass("C")],
    lockedSubclasses: [{ courseCode: "A", subClassId: "A-1-1A" }],
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["A", "C"]);
  assert.deepEqual(result.selections[0].requirementIds, ["req"]);
  assert.deepEqual(result.skipped, ["B"]);
});

test("treats semesters as independent timetables", () => {
  const result = selectCoursesForPlan({
    courses: [course("A"), course("B")],
    subclasses: [
      subclass("A", { semester: "1", sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("B", { semester: "2", sessions: [session("Mon", "09:00", "10:00")] }),
    ],
    semester1Limit: 6,
    semester2Limit: 6,
  });

  assert.deepEqual(
    result.selections.map((selection) => `${selection.courseCode}:${selection.semester}`),
    ["A:1", "B:2"],
  );
  assert.equal(result.score, 3);
});

test("skips subclasses that clash with unavailable times", () => {
  const result = selectCoursesForPlan({
    courses: [course("A"), course("B")],
    subclasses: [
      subclass("A", { sessions: [session("Mon", "10:00", "11:00")] }),
      subclass("B", { sessions: [session("Mon", "15:00", "16:00")] }),
    ],
    blockedTimes: [{ dayOfWeek: "Monday", startTime: "09:00", endTime: "12:00", semester: "1" }],
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["B"]);
});

test("selects a course at most once", () => {
  const result = selectCoursesForPlan({
    courses: [course("A")],
    subclasses: [
      subclass("A", { classCode: "1A", sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("A", { classCode: "1B", sessions: [session("Tue", "09:00", "10:00")] }),
    ],
  });

  assert.equal(result.selections.length, 1);
  assert.equal(result.score, 1);
});

test("keeps the lighter plan when the scores tie", () => {
  // A is worth 3; B + C are worth 2 + 1 = 3, so A alone wins on the tie-break.
  const result = selectCoursesForPlan({
    courses: [course("A"), course("B"), course("C")],
    subclasses: [
      subclass("A", { sessions: [session("Mon", "09:30", "11:30")] }),
      subclass("B", { sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("C", { sessions: [session("Mon", "11:00", "12:00")] }),
    ],
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["A"]);
  assert.equal(result.score, 3);
});

test("a zero limit keeps that semester empty", () => {
  const result = selectCoursesForPlan({
    courses: [course("A"), course("B")],
    subclasses: [
      subclass("A", { semester: "1", sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("B", { semester: "2", sessions: [session("Mon", "09:00", "10:00")] }),
    ],
    semester1Limit: 0,
    semester2Limit: 6,
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["B"]);
});

test("returns an empty plan for an empty wishlist", () => {
  const result = selectCoursesForPlan({ courses: [], subclasses: [] });
  assert.deepEqual(result, { selections: [], score: 0, skipped: [], results: [], truncated: false });
});

// The wishlist only carries requirement data for courses that came from an audit report.
function audited(courseCode, requirementOptions) {
  return { courseCode, courseName: `Course ${courseCode}`, requirementOptions };
}

test("never plans more courses than a requirement's remaining credits allow", () => {
  // One 6-credit course fills a requirement that still needs 6 credits.
  const options = [[{ id: "req", credits: 6 }]];
  const result = selectCoursesForPlan({
    courses: [audited("A", options), audited("B", options)],
    subclasses: [
      subclass("A", { sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("B", { sessions: [session("Tue", "09:00", "10:00")] }),
    ],
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["A"]);
  assert.equal(result.score, 2);
  assert.deepEqual(result.skipped, ["B"]);
});

test("fills a requirement up to its credits", () => {
  const options = [[{ id: "req", credits: 18 }]];
  const result = selectCoursesForPlan({
    courses: [audited("A", options), audited("B", options), audited("C", options), audited("D", options)],
    subclasses: [
      subclass("A", { sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("B", { sessions: [session("Mon", "11:00", "12:00")] }),
      subclass("C", { sessions: [session("Tue", "09:00", "10:00")] }),
      subclass("D", { sessions: [session("Tue", "11:00", "12:00")] }),
    ],
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["A", "B", "C"]);
  assert.equal(result.score, 9);
});

test("caps a sub-requirement separately from its parent requirement", () => {
  const inSub = [[{ id: "req-sub", credits: 6 }, { id: "req", credits: 18 }]];
  const result = selectCoursesForPlan({
    courses: [audited("A", inSub), audited("B", inSub), audited("C", inSub)],
    subclasses: [
      subclass("A", { sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("B", { sessions: [session("Mon", "11:00", "12:00")] }),
      subclass("C", { sessions: [session("Tue", "09:00", "10:00")] }),
    ],
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["A"]);
  assert.deepEqual(result.selections[0].requirementIds, ["req-sub", "req"]);
});

test("credits a cross-listed course to whichever requirement still has room", () => {
  const shared = [[{ id: "first", credits: 6 }], [{ id: "second", credits: 6 }]];
  const result = selectCoursesForPlan({
    courses: [audited("A", [[{ id: "first", credits: 6 }]]), audited("B", shared)],
    subclasses: [
      subclass("A", { sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("B", { sessions: [session("Tue", "09:00", "10:00")] }),
    ],
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["A", "B"]);
  assert.deepEqual(result.selections[1].requirementIds, ["second"]);
});

test("prefers a course that still fits over a higher row that does not", () => {
  const full = [[{ id: "full", credits: 6 }]];
  const roomy = [[{ id: "roomy", credits: 12 }]];
  const result = selectCoursesForPlan({
    courses: [audited("A", full), audited("B", full), audited("C", roomy)],
    subclasses: [
      subclass("A", { sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("B", { sessions: [session("Mon", "11:00", "12:00")] }),
      subclass("C", { sessions: [session("Tue", "09:00", "10:00")] }),
    ],
  });

  // A fills "full", so B is dropped, and C still fits in "roomy".
  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["A", "C"]);
  assert.equal(result.score, 4);
});

test("courses without requirement data are not capped", () => {
  const result = selectCoursesForPlan({
    courses: [course("A"), audited("B", [])],
    subclasses: [
      subclass("A", { sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("B", { sessions: [session("Tue", "09:00", "10:00")] }),
    ],
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["A", "B"]);
  assert.deepEqual(result.selections.map((selection) => selection.requirementIds), [[], []]);
});

// The catalog describes prerequisites as groups: every group must be met and any course
// inside a group meets it.
function withPrerequisites(courseCode, prerequisiteGroups) {
  return { courseCode, courseName: `Course ${courseCode}`, prerequisiteGroups };
}

test("only enforces prerequisites when asked to", () => {
  const result = selectCoursesForPlan({
    courses: [withPrerequisites("B", [["A"]])],
    subclasses: [
      subclass("B", { semester: "1", sessions: [session("Mon", "09:00", "10:00")] }),
    ],
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["B"]);
});

test("a course whose prerequisites were completed earlier can be taken in semester 1", () => {
  const result = selectCoursesForPlan({
    courses: [withPrerequisites("B", [["COMP1001"]])],
    subclasses: [
      subclass("B", { semester: "1", sessions: [session("Mon", "09:00", "10:00")] }),
    ],
    considerPrerequisites: true,
    completedCourses: [" comp1001 "],
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["B"]);
});

test("a semester 1 course unlocks a dependant placed higher in the wishlist", () => {
  const result = selectCoursesForPlan({
    courses: [withPrerequisites("B", [["A"]]), course("A")],
    subclasses: [
      subclass("B", { semester: "2", sessions: [session("Tue", "09:00", "10:00")] }),
      subclass("A", { semester: "1", sessions: [session("Mon", "09:00", "10:00")] }),
    ],
    considerPrerequisites: true,
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["B", "A"]);
  assert.equal(result.score, 3);
  assert.deepEqual(result.skipped, []);
});

test("a semester 1 course cannot meet another semester 1 prerequisite", () => {
  const result = selectCoursesForPlan({
    courses: [withPrerequisites("B", [["A"]]), course("A")],
    subclasses: [
      subclass("B", { semester: "1", sessions: [session("Tue", "09:00", "10:00")] }),
      subclass("A", { semester: "1", sessions: [session("Mon", "09:00", "10:00")] }),
    ],
    considerPrerequisites: true,
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["A"]);
  assert.deepEqual(result.skipped, ["B"]);
});

test("a semester 2 course cannot unlock another semester 2 course", () => {
  const result = selectCoursesForPlan({
    courses: [withPrerequisites("B", [["A"]]), course("A")],
    subclasses: [
      subclass("B", { semester: "2", sessions: [session("Tue", "09:00", "10:00")] }),
      subclass("A", { semester: "2", sessions: [session("Mon", "09:00", "10:00")] }),
    ],
    considerPrerequisites: true,
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["A"]);
  assert.deepEqual(result.skipped, ["B"]);
});

test("meets every prerequisite group and accepts any course within a group", () => {
  const courses = [
    withPrerequisites("C", [["A", "B"]]),
    withPrerequisites("D", [["A"], ["E"]]),
  ];
  const subclasses = [
    subclass("C", { semester: "1", sessions: [session("Mon", "09:00", "10:00")] }),
    subclass("D", { semester: "1", sessions: [session("Tue", "09:00", "10:00")] }),
  ];
  const partiallyMet = selectCoursesForPlan({
    courses,
    subclasses,
    considerPrerequisites: true,
    completedCourses: ["B", "A"],
  });
  // C is met through B, while D still needs E.
  assert.deepEqual(
    partiallyMet.selections.map((selection) => selection.courseCode),
    ["C"],
  );

  const allMet = selectCoursesForPlan({
    courses,
    subclasses,
    considerPrerequisites: true,
    completedCourses: ["B", "A", "E"],
  });
  assert.deepEqual(
    allMet.selections.map((selection) => selection.courseCode),
    ["C", "D"],
  );
});

test("keeps a locked course even when its prerequisites are not met", () => {
  const result = selectCoursesForPlan({
    courses: [withPrerequisites("B", [["A"]])],
    subclasses: [
      subclass("B", { semester: "2", sessions: [session("Tue", "09:00", "10:00")] }),
    ],
    lockedSubclasses: [{ courseCode: "B", subClassId: "B-2-1A" }],
    considerPrerequisites: true,
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["B"]);
});

test("a locked semester 1 course still unlocks a semester 2 dependant", () => {
  const result = selectCoursesForPlan({
    courses: [withPrerequisites("B", [["A"]]), course("A")],
    subclasses: [
      subclass("B", { semester: "2", sessions: [session("Tue", "09:00", "10:00")] }),
      subclass("A", { semester: "1", sessions: [session("Mon", "09:00", "10:00")] }),
    ],
    lockedSubclasses: [{ courseCode: "A", subClassId: "A-1-1A" }],
    considerPrerequisites: true,
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["B", "A"]);
  assert.deepEqual(result.skipped, []);
});

// A spans two days and clashes with B on Monday; B and C sit back-to-back on Monday.
function scheduleModeWishlist() {
  return {
    courses: [course("A"), course("B"), course("C")],
    subclasses: [
      subclass("A", {
        semester: "1",
        sessions: [
          session("Mon", "09:00", "10:00"),
          session("Tue", "09:00", "10:00"),
        ],
      }),
      subclass("B", { semester: "1", sessions: [session("Mon", "09:00", "10:00")] }),
      subclass("C", { semester: "1", sessions: [session("Mon", "10:00", "11:00")] }),
    ],
  };
}

test("priority is the default and keeps the highest wishlist rows", () => {
  const defaultResult = selectCoursesForPlan(scheduleModeWishlist());
  assert.deepEqual(
    defaultResult.selections.map((selection) => selection.courseCode),
    ["A", "C"],
  );
  assert.equal(defaultResult.score, 4);

  const priority = selectCoursesForPlan({ ...scheduleModeWishlist(), mode: "priority" });
  assert.deepEqual(
    priority.selections.map((selection) => selection.courseCode),
    ["A", "C"],
  );
});

test("balanced trades wishlist value for fewer campus days", () => {
  const result = selectCoursesForPlan({ ...scheduleModeWishlist(), mode: "balanced" });

  // B + C scores less than A + C but uses one weekday instead of two.
  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["B", "C"]);
  assert.equal(result.score, 3);
});

test("balanced prefers the subclass that leaves less idle time", () => {
  const courses = [course("A"), course("B")];
  const subclasses = [
    subclass("A", { semester: "1", sessions: [session("Mon", "09:00", "10:00")] }),
    subclass("B", { semester: "1", classCode: "1A", sessions: [session("Mon", "12:00", "13:00")] }),
    subclass("B", { semester: "1", classCode: "1B", sessions: [session("Mon", "10:00", "11:00")] }),
  ];

  const priority = selectCoursesForPlan({ courses, subclasses });
  assert.equal(priority.selections[1].subclass.classCode, "1A");

  const balanced = selectCoursesForPlan({ courses, subclasses, mode: "balanced" });
  assert.equal(balanced.selections[1].subclass.classCode, "1B");
});

test("compact ignores wishlist order and packs lower rows onto one day", () => {
  const result = selectCoursesForPlan({ ...scheduleModeWishlist(), mode: "compact" });

  // A + C has the same course count as B + C but stays on campus for two days.
  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["B", "C"]);
  assert.equal(result.score, 3);
});

test("balanced keeps a course when it is the only feasible plan", () => {
  const result = selectCoursesForPlan({
    courses: [course("A")],
    subclasses: [
      subclass("A", { semester: "1", sessions: [session("Mon", "09:00", "10:00")] }),
    ],
    mode: "balanced",
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["A"]);
});

test("schedule modes still enforce prerequisites", () => {
  const result = selectCoursesForPlan({
    courses: [withPrerequisites("B", [["A"]]), course("A")],
    subclasses: [
      subclass("B", { semester: "1", sessions: [session("Tue", "09:00", "10:00")] }),
      subclass("A", { semester: "1", sessions: [session("Mon", "09:00", "10:00")] }),
    ],
    considerPrerequisites: true,
    mode: "compact",
  });

  assert.deepEqual(result.selections.map((selection) => selection.courseCode), ["A"]);
  assert.deepEqual(result.skipped, ["B"]);
});

// A tiny deterministic generator keeps the comparison below reproducible.
function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

function randomWishlist(seed, courseCount, subclassesPerCourse) {
  const random = seededRandom(seed);
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  const courses = [];
  const subclasses = [];

  for (let courseIndex = 0; courseIndex < courseCount; courseIndex += 1) {
    const courseCode = `C${courseIndex}`;
    courses.push(course(courseCode));

    for (let optionIndex = 0; optionIndex < subclassesPerCourse; optionIndex += 1) {
      const startHour = 8 + Math.floor(random() * 10);
      const length = 1 + Math.floor(random() * 3);
      subclasses.push(
        subclass(courseCode, {
          semester: random() < 0.5 ? "1" : "2",
          classCode: `${optionIndex + 1}A`,
          sessions: [
            session(
              days[Math.floor(random() * days.length)],
              `${String(startHour).padStart(2, "0")}:00`,
              `${String(startHour + length).padStart(2, "0")}:00`,
            ),
          ],
        }),
      );
    }
  }

  return { courses, subclasses };
}

// Exhaustive reference: try every combination of subclasses and skips.
function exhaustiveBest({ courses, subclasses, semester1Limit = 30, semester2Limit = 30 }) {
  const limits = { "1": semester1Limit, "2": semester2Limit };
  const scores = wishlistScores(courses);
  const options = courses.map((item) =>
    subclasses
      .filter((option) => option.courseCode === item.courseCode)
      .map((option) => ({
        semester: String(option.semester),
        blocks: option.sessions.map((item2) => ({
          day: { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday" }[item2.weekday],
          startTime: item2.timeStart,
          endTime: item2.timeEnd,
        })),
      })),
  );
  const chosen = { "1": [], "2": [] };
  const counts = { "1": 0, "2": 0 };
  let best = { score: 0, count: 0 };

  function walk(index, score, count) {
    if (score > best.score || (score === best.score && count < best.count)) {
      best = { score, count };
    }
    if (index >= courses.length) return;

    for (const option of options[index]) {
      const { semester, blocks } = option;
      const credits = courses[index].credits ?? 6;
      if (counts[semester] + credits > limits[semester]) continue;
      if (blocks.some((block) => chosen[semester].some((planned) => blocksClash(block, planned)))) {
        continue;
      }

      counts[semester] += credits;
      chosen[semester].push(...blocks);
      walk(index + 1, score + scores[index], count + 1);
      chosen[semester].length -= blocks.length;
      counts[semester] -= credits;
    }

    walk(index + 1, score, count);
  }

  walk(0, 0, 0);
  return best;
}

test("matches an exhaustive search on random wishlists", () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const wishlist = randomWishlist(seed, 4, 2);
    const limits = { semester1Limit: 12, semester2Limit: 12 };

    const result = selectCoursesForPlan({ ...wishlist, ...limits });
    const expected = exhaustiveBest({ ...wishlist, ...limits });

    assert.deepEqual(
      { score: result.score, count: result.selections.length },
      expected,
      `wishlist seed ${seed}`,
    );
  }
});

test("matches exhaustive search with mixed course credit values", () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const wishlist = randomWishlist(seed, 4, 2);
    wishlist.courses = wishlist.courses.map((item, index) => ({
      ...item, credits: [0, 3, 6, 12][(seed + index) % 4],
    }));
    const limits = { semester1Limit: 9, semester2Limit: 12 };
    const result = selectCoursesForPlan({ ...wishlist, ...limits });
    const expected = exhaustiveBest({ ...wishlist, ...limits });
    assert.deepEqual({ score: result.score, count: result.selections.length }, expected, `wishlist seed ${seed}`);
  }
});
