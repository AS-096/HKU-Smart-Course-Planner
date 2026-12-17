// handles browser localStorage for planner state and blocked times
import { normalizeBlockedTimes } from "./timeBlocking.js";

export const PLANNER_STATE_STORAGE_KEY = "course-planner-selections";
export const BLOCKED_TIMES_STORAGE_KEY = "course-planner-blocked-times";
export const PLANNER_STATE_VERSION = 2;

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

function compactCourseChoice(choice) {
  const compact = { courseCode: choice.courseCode };
  if (typeof choice.inPlan === "boolean") compact.inPlan = choice.inPlan;
  if (typeof choice.fromAudit === "boolean") compact.fromAudit = choice.fromAudit;
  if (Array.isArray(choice.requirementOptions)) {
    compact.requirementOptions = choice.requirementOptions;
  }
  if (typeof choice.satisfactionScore === "number") {
    compact.satisfactionScore = choice.satisfactionScore;
  }
  return compact;
}

function compactSubclass(subclass, { includeSmartSelect = false } = {}) {
  const compact = {
    subClassId: subclass.subClassId,
    courseCode: subclass.courseCode,
  };
  if (subclass.semester !== undefined && subclass.semester !== null) {
    compact.semester = String(subclass.semester);
  }
  if (typeof subclass.classCode === "string" && subclass.classCode) {
    compact.classCode = subclass.classCode;
  }
  if (includeSmartSelect && subclass.smartSelectAdded !== undefined) {
    compact.smartSelectAdded = subclass.smartSelectAdded;
  }
  return compact;
}

function serializePlannerState({
  courseChoices,
  selectedSubclasses,
  wishlistedSubclasses = [],
  lockedCourseCodes,
  completedCourseCodes = [],
  manualRequirements = [],
  auditRequirements = null,
}) {
  return {
    version: PLANNER_STATE_VERSION,
    courseChoices: courseChoices.map(compactCourseChoice),
    selectedSubclasses: selectedSubclasses.map((subclass) => compactSubclass(subclass)),
    wishlistedSubclasses: wishlistedSubclasses.map((subclass) =>
      compactSubclass(subclass, { includeSmartSelect: true }),
    ),
    lockedCourseCodes: [...lockedCourseCodes],
    completedCourseCodes,
    manualRequirements,
    auditRequirements,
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

  const state = {
    courseChoices: parsed.courseChoices.map(compactCourseChoice),
    selectedSubclasses: parsed.selectedSubclasses.map((subclass) => compactSubclass(subclass)),
    wishlistedSubclasses: wishlistedSubclasses.map((subclass) =>
      compactSubclass(subclass, { includeSmartSelect: true }),
    ),
    lockedCourseCodes: parsed.lockedCourseCodes,
    completedCourseCodes,
    manualRequirements,
    auditRequirements,
  };

  // Migrate legacy v1 payloads (which stored full catalog & session objects) to compact v2.
  if (parsed.version !== PLANNER_STATE_VERSION) {
    try {
      storage.setItem(PLANNER_STATE_STORAGE_KEY, JSON.stringify(serializePlannerState(state)));
    } catch {
      // Ignore quota/read-only errors during best-effort migration.
    }
  }

  return state;
}

export function writePlannerState(storage, state) {
  storage.setItem(PLANNER_STATE_STORAGE_KEY, JSON.stringify(serializePlannerState(state)));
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
