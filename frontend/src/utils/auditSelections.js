// syncs courses from a degree-audit result into the selected course.
import { buildRequirementOptions } from "./requirementCredits.js";

function normaliseCourseCode(code) {
  return String(code).replace(/\s+/g, "").toUpperCase();
}

export function addAuditCourses(choices, courseCodes, catalog, requirements) {
  const courseMap = new Map(
    catalog.map((course) => [normaliseCourseCode(course.courseCode), course]),
  );
  const requirementsByCourse = buildRequirementOptions(requirements);
  const selectedCodes = new Set(courseCodes);
  const existingCodes = new Set(choices.map((choice) => normaliseCourseCode(choice.courseCode)));
  const updatedChoices = choices.map((choice) => {
    if (!choice.fromAudit || !selectedCodes.has(normaliseCourseCode(choice.courseCode))) {
      return choice;
    }

    const code = normaliseCourseCode(choice.courseCode);
    const course = courseMap.get(code);
    return {
      ...choice,
      ...course,
      courseName: course?.courseName || `Course ${choice.courseCode}`,
      offeredSemesters: course?.offeredSemesters || [],
      isKnownCourse: Boolean(course),
      requirementOptions: requirementsByCourse.get(code) ?? [],
      prerequisiteGroups: course?.prerequisiteGroups ?? [],
    };
  });

  for (const code of selectedCodes) {
    const course = courseMap.get(code);
    if (
      existingCodes.has(code) ||
      !course ||
      (course.availabilityKnown !== false &&
        (!Array.isArray(course.offeredSemesters) || course.offeredSemesters.length === 0))
    ) continue;

    updatedChoices.push({
      ...course,
      courseCode: code,
      courseName: course.courseName,
      offeredSemesters: course.offeredSemesters,
      isKnownCourse: true,
      inPlan: false,
      fromAudit: true,
      requirementOptions: requirementsByCourse.get(code) ?? [],
      prerequisiteGroups: course.prerequisiteGroups ?? [],
    });
    existingCodes.add(code);
  }

  return updatedChoices;
}
