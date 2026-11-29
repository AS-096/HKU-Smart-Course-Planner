// A course taken for a requirement must not push that requirement past the credits it
// still needs: a requirement with 6 unfilled credits can absorb one 6-credit course, not
// two. The audit report states that need per requirement and per sub-requirement, so this
// turns it into, for each course code, the credit groups it can be counted against.
//
// A course listed under a sub-requirement counts towards both the sub-requirement and its
// parent requirement, so its chain holds both. A course listed only on the requirement
// itself is limited by the requirement alone.

function creditGroup(id, creditsNeeded) {
  const credits = Number(creditsNeeded);
  return id && Number.isFinite(credits) && credits > 0 ? { id, credits } : null;
}

/**
 * Map each wishlist course code to the credit groups it can satisfy.
 *
 * @param {object[]} requirements Parsed audit requirements.
 * @returns {Map<string, { id: string, credits: number }[][]>} For each course, one chain
 *   per requirement (sub-requirement) it appears in. Courses with no entry have no limit.
 */
export function buildRequirementOptions(requirements) {
  const chainsByCourse = new Map();

  function addChain(courseCode, chain) {
    if (!courseCode) return;

    const chains = chainsByCourse.get(courseCode) ?? new Map();
    // The same course listed twice for one group leads to the same plan, so keep one chain.
    chains.set(chain.map((group) => group.id).join("|"), chain);
    chainsByCourse.set(courseCode, chains);
  }

  for (const requirement of Array.isArray(requirements) ? requirements : []) {
    const requirementGroup = creditGroup(requirement.id, requirement.creditsNeeded);
    const subrequirements = Array.isArray(requirement.subrequirements)
      ? requirement.subrequirements
      : [];

    for (const subrequirement of subrequirements) {
      const subGroup = creditGroup(subrequirement.id, subrequirement.creditsNeeded);
      const chain = [subGroup, requirementGroup].filter(Boolean);
      // Neither level has credits left to fill, so there is nothing to enforce here.
      if (chain.length === 0) continue;

      for (const code of Array.isArray(subrequirement.courses) ? subrequirement.courses : []) {
        addChain(code, chain);
      }
    }

    if (!requirementGroup) continue;

    // The requirement's course list is the union of its sub-requirements, so only the
    // courses that belong to no sub-requirement are left to cap on their own.
    const inSubrequirement = new Set(
      subrequirements.flatMap((subrequirement) =>
        Array.isArray(subrequirement.courses) ? subrequirement.courses : [],
      ),
    );
    for (const code of Array.isArray(requirement.courses) ? requirement.courses : []) {
      if (!inSubrequirement.has(code)) addChain(code, [requirementGroup]);
    }
  }

  const options = new Map();
  for (const [courseCode, chains] of chainsByCourse) {
    options.set(courseCode, [...chains.values()]);
  }
  return options;
}

export function withRequirementOptions(courses, auditRequirements, manualRequirements) {
  const audit = auditRequirements === null ? null : buildRequirementOptions(auditRequirements);
  const manual = buildRequirementOptions(manualRequirements);
  return courses.map((course) => {
    const auditOptions = audit ? (audit.get(course.courseCode) ?? []) : (course.requirementOptions ?? []);
    const options = [...auditOptions, ...(manual.get(course.courseCode) ?? [])];
    return { ...course, requirementOptions: options };
  });
}

export default buildRequirementOptions;
