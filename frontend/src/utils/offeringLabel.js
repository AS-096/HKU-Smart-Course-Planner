// Describe which semesters a course is offered in, for picker and wishlist rows.
function getOfferingLabel(offeredSemesters) {
  const semesters = new Set((Array.isArray(offeredSemesters) ? offeredSemesters : []).map(String));
  if (semesters.has("1") && semesters.has("2")) return "Semester 1 & 2";
  if (semesters.has("1")) return "Semester 1";
  if (semesters.has("2")) return "Semester 2";
  return "Not offered this year";
}

export default getOfferingLabel;
