import assert from "node:assert/strict";
import test from "node:test";
import { manualRequirementCreditStep, prepareManualRequirement } from "./manualRequirements.js";

test("caps credits to group courses only when preparing the saved group", () => {
  const input = { id: null, name: "  Electives  ", creditsNeeded: 24, courses: ["A", "B"] };
  assert.deepEqual(prepareManualRequirement(input, []), { ...input, name: "Electives", creditsNeeded: 12 });
  assert.equal(input.creditsNeeded, 24);
  assert.equal(prepareManualRequirement({ ...input, creditsNeeded: 7 }, []).creditsNeeded, 7);
  const coursesByCode = new Map([["A", { credits: 3 }], ["B", { credits: 12 }]]);
  assert.equal(prepareManualRequirement(input, [], coursesByCode).creditsNeeded, 15);
});

test("unnamed groups use the first available number, excluding the group being edited", () => {
  const groups = [{ id: "a", name: "Group 1" }, { id: "b", name: "group 2" }, { id: "c", name: "Group 4" }];
  const draft = { id: null, name: " ", creditsNeeded: 6, courses: ["A"] };
  assert.equal(prepareManualRequirement(draft, groups).name, "Group 3");
  assert.equal(prepareManualRequirement({ ...draft, id: "b" }, groups).name, "Group 2");
});

test("allows three-credit steps only when every selected course has three credits", () => {
  const courses = new Map([["A", { credits: 3 }], ["B", { credits: 3 }], ["C", { credits: 6 }]]);
  assert.equal(manualRequirementCreditStep(["A"], courses), 3);
  assert.equal(manualRequirementCreditStep(["A", "B"], courses), 3);
  assert.equal(manualRequirementCreditStep(["A", "C"], courses), 6);
  assert.equal(manualRequirementCreditStep([], courses), 6);
  assert.equal(manualRequirementCreditStep(["A", "unknown"], courses), 6);
});
