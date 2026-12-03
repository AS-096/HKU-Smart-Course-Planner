// handles browser localStorage for planner state and blocked times
import { normalizeBlockedTimes } from "./timeBlocking.js";

export const PLANNER_STATE_STORAGE_KEY = "course-planner-selections";
export const BLOCKED_TIMES_STORAGE_KEY = "course-planner-blocked-times";

export function emptyPlannerState() {
  return {
    courseChoices: [],
    selectedSubclasses: [],
    wishlistedSubclasses: [],
    lockedCourseCodes: [],
    completedCourseCodes: [],
    manualRequirements: [],
    auditRequirements: null,
  };
}

export function readPlannerState(storage) {
  const saved = storage.getItem(PLANNER_STATE_STORAGE_KEY);
  if (saved === null) return emptyPlannerState();

  const parsed = JSON.parse(saved);
  const completedCourseCodes = parsed?.completedCourseCodes ?? [];
  const wishlistedSubclasses = parsed?.wishlistedSubclasses ?? [];
  const manualRequirements = parsed?.manualRequirements ?? [];
  const auditRequirements = parsed?.auditRequirements ?? null;
  if (
    !parsed ||
    typeof parsed !== "object" ||
    !Array.isArray(parsed.courseChoices) ||
    !parsed.courseChoices.every(
      (course) => course && typeof course.courseCode === "string",
    ) ||
    !Array.isArray(parsed.selectedSubclasses) ||
    !parsed.selectedSubclasses.every(
      (subclass) =>
        subclass &&
        typeof subclass.courseCode === "string" &&
        (typeof subclass.subClassId === "string" || typeof subclass.subClassId === "number"),
    ) ||
    !Array.isArray(wishlistedSubclasses) ||
    !wishlistedSubclasses.every(
      (subclass) => subclass && typeof subclass.courseCode === "string" &&
        (typeof subclass.subClassId === "string" || typeof subclass.subClassId === "number") &&
        (subclass.smartSelectAdded === undefined || typeof subclass.smartSelectAdded === "boolean"),
    ) ||
    !Array.isArray(parsed.lockedCourseCodes) ||
    !parsed.lockedCourseCodes.every((courseCode) => typeof courseCode === "string") ||
    !Array.isArray(completedCourseCodes) ||
    !completedCourseCodes.every((courseCode) => typeof courseCode === "string") ||
    !Array.isArray(manualRequirements) ||
    !manualRequirements.every((group) =>
      group && typeof group.id === "string" && typeof group.name === "string" &&
      Number.isFinite(group.creditsNeeded) && group.creditsNeeded > 0 &&
      Array.isArray(group.courses) && group.courses.every((code) => typeof code === "string")) ||
    (auditRequirements !== null && !Array.isArray(auditRequirements))
  ) {
    throw new Error("Saved course selections are invalid.");
  }

  return {
    courseChoices: parsed.courseChoices,
    selectedSubclasses: parsed.selectedSubclasses,
    wishlistedSubclasses,
    lockedCourseCodes: parsed.lockedCourseCodes,
    completedCourseCodes,
    manualRequirements,
    auditRequirements,
  };
}

export function writePlannerState(
  storage,
  {
    courseChoices,
    selectedSubclasses,
    wishlistedSubclasses = [],
    lockedCourseCodes,
    completedCourseCodes = [],
    manualRequirements = [],
    auditRequirements = null,
  },
) {
  storage.setItem(PLANNER_STATE_STORAGE_KEY, JSON.stringify({
    courseChoices,
    selectedSubclasses,
    wishlistedSubclasses,
    lockedCourseCodes: [...lockedCourseCodes],
    completedCourseCodes,
    manualRequirements,
    auditRequirements,
  }));
}

export function readBlockedTimes(storage) {
  const saved = storage.getItem(BLOCKED_TIMES_STORAGE_KEY);
  if (saved === null) return null;

  const parsed = JSON.parse(saved);
  if (!Array.isArray(parsed)) {
    throw new Error("Saved unavailable times are invalid.");
  }
  return normalizeBlockedTimes(parsed);
}

export function writeBlockedTimes(storage, blockedTimes) {
  storage.setItem(BLOCKED_TIMES_STORAGE_KEY, JSON.stringify(blockedTimes));
}
