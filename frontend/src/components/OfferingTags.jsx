import getOfferingLabel from "../utils/offeringLabel";

function OfferingTags({ offeredSemesters, isKnownCourse = true, availabilityKnown = true }) {
  const semesters = new Set((Array.isArray(offeredSemesters) ? offeredSemesters : []).map(String));
  const label = !availabilityKnown ? "Availability unknown until timetable import" : isKnownCourse ? getOfferingLabel(offeredSemesters) : "Unknown course";
  const tags = isKnownCourse
    ? ["1", "2"].filter((semester) => semesters.has(semester)).map((semester) => `S${semester}`)
    : [];
  const displayedTags = !availabilityKnown ? ["?"] : isKnownCourse ? (tags.length > 0 ? tags : ["N/A"]) : ["Unknown"];

  return (
    <span className="offering-tags" role="img" aria-label={label} title={label}>
      {displayedTags.map((tag) => (
        <span
          className={`offering-tag${tags.length === 0 ? " offering-tag-muted" : tag === "S2" ? " offering-tag-semester-2" : tag === "S1" ? " offering-tag-semester-1" : ""}`}
          key={tag}
        >
          {tag}
        </span>
      ))}
    </span>
  );
}

export default OfferingTags;
