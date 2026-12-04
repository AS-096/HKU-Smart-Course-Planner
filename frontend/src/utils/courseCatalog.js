import { COURSE_CREDITS } from "./smartSelect.js";
import { normalizeCourseCode } from "./timetableImport.js";

function courseCode(value, field) {
  if (typeof value !== "string" || !/^[a-z0-9]+(?:\s+\d{4}(?:fy)?)?$/i.test(value.trim())) {
    throw new Error(`${field} must be a course code.`);
  }
  return normalizeCourseCode(value);
}

function groups(value, field) {
  if (!Array.isArray(value) || !value.every((group) => Array.isArray(group) && group.length > 0)) {
    throw new Error(`${field} must be an array of nonempty alternative groups.`);
  }
  return value.map((group) => group.map((code) => courseCode(code, field)));
}

export function normalizeCatalogCourse(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Each course must be an object.");
  }
  const code = courseCode(value.courseCode, "Course code");
  if (typeof value.courseName !== "string" || !value.courseName.trim()) {
    throw new Error(`${code}: course name is required.`);
  }
  const credits = value.credits ?? COURSE_CREDITS;
  if (typeof credits !== "number" || !Number.isFinite(credits) || credits < 0) {
    throw new Error(`${code}: credits must be a nonnegative number.`);
  }
  if (value.courseDescription != null && typeof value.courseDescription !== "string") {
    throw new Error(`${code}: description must be text or null.`);
  }
  const prerequisiteGroups = groups(value.prerequisiteGroups ?? [], `${code} prerequisites`);
  const corequisite = value.corequisite == null || value.corequisite === ""
    ? null
    : typeof value.corequisite === "string"
      ? courseCode(value.corequisite, `${code} corequisite`)
      : groups(value.corequisite, `${code} corequisites`);
  const exclusions = value.mutuallyExclusiveCourses ?? [];
  if (!Array.isArray(exclusions)) throw new Error(`${code}: mutually exclusive courses must be an array.`);
  const {
    offeredSemesters, isOffered, availabilityKnown, relationsUnknown, isKnownCourse,
    inPlan, fromAudit, requirementOptions, satisfactionScore, ...other
  } = value;
  return {
    ...other,
    courseCode: value.courseCode.replace(/\s+/g, ""),
    courseName: value.courseName.trim(),
    courseDescription: value.courseDescription ?? null,
    credits,
    corequisite,
    prerequisiteGroups,
    mutuallyExclusiveCourses: exclusions.map((item) => courseCode(item, `${code} exclusions`)),
  };
}

export function normalizeCourseCatalog(value) {
  if (!Array.isArray(value)) throw new Error("The course catalog must be a JSON array.");
  const seen = new Set();
  return value.map((item) => {
    const course = normalizeCatalogCourse(item);
    const code = normalizeCourseCode(course.courseCode);
    if (seen.has(code)) throw new Error(`Duplicate course code: ${code}.`);
    seen.add(code);
    return course;
  });
}

export function mergeCourseCatalog(current, incoming) {
  const updates = new Map(incoming.map((course) => [normalizeCourseCode(course.courseCode), course]));
  const result = current.map((course) => {
    const code = normalizeCourseCode(course.courseCode);
    const update = updates.get(code);
    if (!update) return course;
    updates.delete(code);
    return { ...update, courseCode: course.courseCode };
  });
  return [...result, ...updates.values()];
}

export function refreshCatalogChoices(choices, courses, availabilityKnown) {
  const byCode = new Map(courses.map((course) => [normalizeCourseCode(course.courseCode), course]));
  return choices.map((choice) => {
    const course = byCode.get(normalizeCourseCode(choice.courseCode));
    if (course) {
      return { ...choice, ...course, isKnownCourse: true, relationsUnknown: Boolean(course.relationsUnknown) };
    }
    return {
      ...choice, isKnownCourse: false, relationsUnknown: true, credits: COURSE_CREDITS,
      prerequisiteGroups: [], corequisite: null, mutuallyExclusiveCourses: [],
      offeredSemesters: [], availabilityKnown,
    };
  });
}

export function parseCourseGroups(text) {
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
    .map((line) => line.split(/\s*\bor\b\s*/i).map((code) => courseCode(code, "Requirement")));
}

export function formatCourseGroups(value) {
  if (typeof value === "string") return value;
  return Array.isArray(value) ? value.map((group) => group.join(" OR ")).join("\n") : "";
}
