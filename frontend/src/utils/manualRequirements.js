import { COURSE_CREDITS, courseCredits } from "./smartSelect.js";

export function manualRequirementCreditStep(courses, coursesByCode) {
  return courses.length > 0 && courses.every((code) => courseCredits(coursesByCode.get(code)) === 3)
    ? 3
    : COURSE_CREDITS;
}

export function prepareManualRequirement({ id, name, creditsNeeded, courses }, groups, coursesByCode = new Map()) {
  const usedNames = new Set(groups.filter((group) => group.id !== id)
    .map((group) => group.name.trim().toLowerCase()));
  let number = 1;
  while (usedNames.has(`group ${number}`)) number++;
  return {
    id,
    name: name.trim() || `Group ${number}`,
    creditsNeeded: Math.min(creditsNeeded, courses.reduce((total, code) => total + courseCredits(coursesByCode.get(code)), 0)),
    courses,
  };
}
