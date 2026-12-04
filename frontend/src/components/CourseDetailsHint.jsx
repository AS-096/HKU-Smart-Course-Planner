import { createPortal } from "react-dom";
import { useState } from "react";
import getOfferingLabel from "../utils/offeringLabel";
import { COURSE_CREDITS } from "../utils/smartSelect";
import HelpHint from "./HelpHint";

function formatGroups(groups) {
  return Array.isArray(groups)
    ? groups.filter(Array.isArray).map((group) => {
      const alternatives = group.filter(Boolean);
      return alternatives.length > 1
        ? `(${alternatives.join(" or ")})`
        : alternatives[0] || "";
    }).filter(Boolean)
    : [];
}

function CourseDetailsHint({ course, courseCode }) {
  const [isOpen, setIsOpen] = useState(false);

  const code = course?.courseCode ?? courseCode ?? "Unknown";
  if (!course) {
    return (
      <HelpHint label={`Course details for ${code}`} icon="info">
        Unknown
      </HelpHint>
    );
  }

  const prerequisiteGroups = formatGroups(course.prerequisiteGroups);
  const corequisiteGroups = typeof course.corequisite === "string"
    ? [course.corequisite].filter(Boolean)
    : formatGroups(course.corequisite);
  const mutuallyExclusiveCourses = Array.isArray(course.mutuallyExclusiveCourses)
    ? course.mutuallyExclusiveCourses.filter(Boolean)
    : [];

  const renderContent = (showEmptyRelations = false) => (
    <div className="course-details-content">
      <strong className="instructor-hint-title">{code}</strong>
      <span className="course-hint-name">{course.courseName || "Name unavailable."}</span>
      <span className="course-hint-section">
        <strong>Offered:</strong> {course.availabilityKnown === false ? "Unknown until timetable import" : getOfferingLabel(course.offeredSemesters)}
      </span>
      <span className="course-hint-section">
        <strong>Credits:</strong>{" "}{course.credits ?? COURSE_CREDITS}
      </span>
      {(showEmptyRelations || course.relationsUnknown || prerequisiteGroups.length > 0) && (
        <span className="course-hint-section">
          <strong>Prerequisites:</strong>{" "}
          {course.relationsUnknown ? "Unavailable: this course was added from the timetable and is not in the catalog." :
            prerequisiteGroups.length > 0 ? prerequisiteGroups.join(" and ") : "None listed"}
        </span>
      )}
      {(showEmptyRelations || course.relationsUnknown || corequisiteGroups.length > 0) && (
        <span className="course-hint-section">
          <strong>Corequisites:</strong>{" "}
          {course.relationsUnknown ? "Unavailable: this course was added from the timetable and is not in the catalog." :
            corequisiteGroups.length > 0 ? corequisiteGroups.join(" and ") : "Not available"}
        </span>
      )}
      {(showEmptyRelations || course.relationsUnknown || mutuallyExclusiveCourses.length > 0) && (
        <span className="course-hint-section">
          <strong>Mutually exclusive with:</strong>{" "}
          {course.relationsUnknown ? "Unavailable: this course was added from the timetable and is not in the catalog." : mutuallyExclusiveCourses.length > 0
            ? mutuallyExclusiveCourses.join(", ")
            : "None listed"}
        </span>
      )}
      <span className="course-hint-description">
        <strong>Description</strong>
        {course.courseDescription || "No description available."}
      </span>
    </div>
  );
  const content = renderContent();

  return (
    <>
      <span
        onClickCapture={(e) => {
          e.stopPropagation();
          setIsOpen(true);
        }}
        style={{ display: "inline-block", cursor: "pointer" }}
      >
        <HelpHint
          label={`Course details for ${code}`}
          icon="info"
          popoverClassName="course-details-popover"
          suppressPopover={isOpen}
        >
          {content}
        </HelpHint>
      </span>

      {isOpen && (
        createPortal(
          <div className="course-modal-overlay" onClick={() => setIsOpen(false)}>
            <div className="course-modal-box modal-surface" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="panel-close-button course-modal-close"
                aria-label="Close course details"
                onClick={() => setIsOpen(false)}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              </button>
              {renderContent(true)}
            </div>
          </div>,
          document.body,
        )
      )}
    </>
  );
}

export default CourseDetailsHint;