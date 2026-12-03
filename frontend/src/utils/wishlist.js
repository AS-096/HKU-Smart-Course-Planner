export function wishlistItemCount(courses, wishlistedSubclasses) {
  const courseCodesWithSubclasses = new Set(
    wishlistedSubclasses.map((subclass) => subclass.courseCode),
  );
  return wishlistedSubclasses.length +
    courses.filter((course) => !courseCodesWithSubclasses.has(course.courseCode)).length;
}

export function smartSelectCandidates(courses, subclasses, wishlistedSubclasses) {
  const courseCodes = new Set(courses.map((course) => course.courseCode));
  const specifiedCourseCodes = new Set(
    wishlistedSubclasses.map((subclass) => subclass.courseCode),
  );
  const wishlistedIds = new Set(wishlistedSubclasses.map((subclass) => subclass.subClassId));
  return subclasses.filter((subclass) =>
    courseCodes.has(subclass.courseCode) &&
    (!specifiedCourseCodes.has(subclass.courseCode) ||
      wishlistedIds.has(subclass.subClassId)),
  );
}

function keepSelectedAutomaticEntries(wishlistedSubclasses, selectedSubclasses) {
  const selectedIds = new Set(selectedSubclasses.map((subclass) => subclass.subClassId));
  return wishlistedSubclasses.filter((subclass) =>
    !subclass.smartSelectAdded || selectedIds.has(subclass.subClassId),
  );
}

export function wishlistAfterSmartSelect(wishlistedSubclasses, selectedSubclasses) {
  const next = keepSelectedAutomaticEntries(wishlistedSubclasses, selectedSubclasses);
  for (const subclass of selectedSubclasses) {
    if (next.some((item) => item.subClassId === subclass.subClassId)) continue;
    const courseHasChoices = next.some((item) => item.courseCode === subclass.courseCode);
    next.push(courseHasChoices ? subclass : { ...subclass, smartSelectAdded: true });
  }
  return next;
}

export function wishlistAfterManualSelection(wishlistedSubclasses, selectedSubclasses, additions) {
  const next = keepSelectedAutomaticEntries(wishlistedSubclasses, selectedSubclasses);
  for (const subclass of additions) {
    if (!next.some((item) => item.subClassId === subclass.subClassId)) next.push(subclass);
  }
  return next;
}
