import { COURSE_CREDITS } from "./smartSelect.js";

export function prepareManualRequirement({ id, name, creditsNeeded, courses }, groups) {
  const usedNames = new Set(groups.filter((group) => group.id !== id)
    .map((group) => group.name.trim().toLowerCase()));
  let number = 1;
  while (usedNames.has(`group ${number}`)) number++;
  return {
    id,
    name: name.trim() || `Group ${number}`,
    creditsNeeded: Math.min(creditsNeeded, courses.length * COURSE_CREDITS),
    courses,
  };
}
