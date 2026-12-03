import { memo, useMemo, useRef, useState } from "react";
import CourseDetailsHint from "./CourseDetailsHint";
import HelpHint from "./HelpHint";

const STATUS_LABELS = {
  OK: "Complete",
  NO: "Unfulfilled",
  IP: "In progress",
};

function normaliseCourseCode(text) {
  return String(text ?? "").replace(/\s+/g, "").toUpperCase();
}

// Audit report titles separate lines with <br>, so rebuild those breaks before flattening.
function elementText(element, separator = " ") {
  if (!element) return "";
  const clone = element.cloneNode(true);
  clone.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
  return clone.textContent
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(separator);
}

function statusOf(element) {
  const classes = Array.from(element?.classList ?? []);
  // Requirements use `Status_OK`, the inner status badge uses `statusOK` — accept both.
  const match = classes.map((name) => name.match(/^status_?([a-z]+)$/i)).find(Boolean);
  return match ? match[1].toUpperCase() : "";
}

// Requirement titles spell their credits out in brackets ("(18 credits)", "(6-12 credits)").
// That number is shown as its own "need x credits" tag instead.
const CREDIT_NOTE = /\(\s*[^()]*\bcredits?\b[^()]*\)/gi;

function cleanTitle(title) {
  return title
    .replace(CREDIT_NOTE, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+([,;:])/g, "$1")
    .replace(/[\s,;:-]+$/, "")
    .trim();
}

// The audit totals "Still Needs" credits for whatever is not yet fulfilled.
function creditsStillNeeded(element, selector) {
  const value = Number.parseFloat(element?.querySelector(selector)?.textContent ?? "");
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function formatCredits(value) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

// Required courses are kept in the same groups the audit uses: one entry per requirement,
// with the outstanding course options of each sub-requirement inside it.
function parseRequirements(doc, completedCodes) {
  const requirements = [];
  // Audit exports wrap their groups in #auditRequirements; older ones list them directly.
  const requirementElements = doc.querySelectorAll("#auditRequirements .requirement");
  const requirementList = requirementElements.length > 0
    ? requirementElements
    : doc.querySelectorAll(".requirement");

  requirementList.forEach((element, requirementIndex) => {
    const name = cleanTitle(elementText(element.querySelector(".reqTitle"), "\n").split("\n")[0]);
    if (!name) return;

    const requirementId = `${element.getAttribute("rname") || "requirement"}-${requirementIndex}`;
    const subrequirements = [];

    element.querySelectorAll(".subrequirement").forEach((subElement, subIndex) => {
      const subCourses = [];

      // Only a "select from" list holds courses that can still be taken; courses already
      // completed or in progress are excluded so they never reach the wishlist.
      subElement.querySelectorAll(".selectcourses .course").forEach((courseElement) => {
        const code = normaliseCourseCode(courseElement.textContent);
        if (code && !completedCodes.has(code) && !subCourses.includes(code)) {
          subCourses.push(code);
        }
      });

      subrequirements.push({
        id: `${requirementId}-${subIndex}`,
        name: cleanTitle(elementText(subElement.querySelector(".subreqTitle"))),
        status: statusOf(subElement.querySelector(".subreqPretext .status")),
        creditsNeeded: creditsStillNeeded(subElement, "table.subreqNeeds .hours.number"),
        courses: subCourses,
      });
    });

    const courses = [];
    subrequirements.forEach((sub) => {
      sub.courses.forEach((code) => {
        if (!courses.includes(code)) courses.push(code);
      });
    });

    // Skip rows that carry no course options and no requirement text (disclaimers, credit
    // totals, free electives): there is nothing to list or tick for them.
    if (courses.length === 0 && !subrequirements.some((sub) => sub.name)) return;

    requirements.push({
      id: requirementId,
      name,
      status: statusOf(element),
      creditsNeeded: creditsStillNeeded(element, "table.requirementTotals tr.reqNeeds .hours.number"),
      courses,
      // A sub-requirement without outstanding options cannot be ticked, so leave it out.
      subrequirements: subrequirements.filter((sub) => sub.courses.length > 0),
    });
  });

  return requirements;
}

// Every course starts ticked, so an upload still puts all outstanding required courses on
// the wishlist until the student switches a course, a sub-requirement or a requirement off.
function allCourseCodes(requirements) {
  return new Set(requirements.flatMap((requirement) => requirement.courses));
}

function courseCodesWithStatus(courses, status) {
  return [...new Set(
    courses
      .filter((course) => course.status === status)
      .map((course) => normaliseCourseCode(course.courseCode)),
  )];
}

function StatusTag({ status, credits }) {
  const label = STATUS_LABELS[status];
  const creditsLabel = credits
    ? `need ${formatCredits(credits)} credit${credits === 1 ? "" : "s"}`
    : "";
  if (!label && !creditsLabel) return null;

  return (
    <span className={`audit-status audit-status-${(status || "no").toLowerCase()}`}>
      {label && creditsLabel ? `${label} · ${creditsLabel}` : label || creditsLabel}
    </span>
  );
}

function AuditCourseList({ title, titleId, courses, emptyMessage }) {
  return (
    <section className="audit-course-history" aria-labelledby={titleId}>
      <h3 id={titleId}>{title}</h3>
      <div className="audit-course-history-list">
        {courses.length > 0 ? (
          <ul>
            {courses.map((code) => <li key={code}>{code}</li>)}
          </ul>
        ) : (
          <p>{emptyMessage}</p>
        )}
      </div>
    </section>
  );
}

function PickerWizard({ onAuditData, onAuditCoursesChange, activeCourseCodes, courseCatalog = [] }) {
  const [isDragging, setIsDragging] = useState(false);
  const [parsedData, setParsedData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);
  const selectedCourses = useMemo(
    () => new Set(activeCourseCodes.map(normaliseCourseCode)),
    [activeCourseCodes],
  );

  // Every catalog course keyed by code, so a missing code can be told apart from a course
  // that exists but has no offerings this year.
  const catalogByCourse = useMemo(() => {
    const courses = new Map();
    courseCatalog.forEach((course) => {
      courses.set(normaliseCourseCode(course.courseCode), course);
    });
    return courses;
  }, [courseCatalog]);

  function offeringStatus(courseCode) {
    if (!catalogByCourse.has(courseCode)) return "unknown";
    if (catalogByCourse.get(courseCode)?.availabilityKnown === false) return "pending";
    const semesters = catalogByCourse.get(courseCode)?.offeredSemesters ?? [];
    return Array.isArray(semesters) && semesters.length > 0 ? "offered" : "notOffered";
  }

  function isOffered(courseCode) {
    return ["offered", "pending"].includes(offeringStatus(courseCode));
  }

  function parseAuditHTML(htmlString) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlString, "text/html");

    // The title can also contain a Request Audit button outside the centered student details.
    const titleDiv = doc.querySelector(".auditTitle");
    const titleContent = titleDiv?.querySelector('[align="center"]') ?? titleDiv;
    const programInfo = elementText(titleContent, "\n").split("\n").filter(Boolean);

    // Extract Courses
    const takenCourseRows = doc.querySelectorAll(".takenCourse");
    const courses = [];
    const completedCodes = new Set();//complete course set

    takenCourseRows.forEach((row) => {
      const term = row.querySelector(".term")?.textContent.trim();
      const courseCode = row.querySelector(".course")?.textContent.trim();
      const credit = row.querySelector(".credit")?.textContent.trim();
      const grade = row.querySelector(".grade")?.textContent.trim();
      const condition = row.querySelector(".ccode")?.textContent.trim(); // E.g., "IP" for In Progress
      
      // Match the catalog format by removing whitespace from course codes.
      const cleanCourseCode = courseCode?.replace(/\s+/g, '');

      if (cleanCourseCode) {
        completedCodes.add(cleanCourseCode);
        courses.push({
          term,
          courseCode: cleanCourseCode,
          credit: Number(credit),
          grade,
          status: condition === "IP" ? "In Progress" : "Completed",
        });
      }
    });

    //Extract Required / Pending Courses, grouped by requirement and sub-requirement
    const requirements = parseRequirements(doc, completedCodes);

    if (courses.length === 0) {
      throw new Error("Could not find any courses in this file. Make sure it contains valid HKU Audit HTML.");
    }

    return {
      program: programInfo.length > 1 ? programInfo[1] : "Unknown Program",
      courses,
      requirements,
    };
  }

  function handleFile(file) {
    if (isLoading) return;
    setError("");
    if (!file) return;

    if (file.type !== "text/html" && !/\.(html|mht)$/i.test(file.name)) {
      setError("Please upload a valid .html or .mht file.");
      return;
    }

    setIsLoading(true);
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const result = parseAuditHTML(e.target.result);
        await onAuditData({
          ...result,
          selectedCourseCodes: [...allCourseCodes(result.requirements)],
        });
        setParsedData(result);
      } catch (err) {
        setError(err.message);
        if (fileInputRef.current) fileInputRef.current.value = "";
      } finally {
        setIsLoading(false);
      }
    };
    reader.onerror = () => {
      setError("Failed to read the file.");
      setIsLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    };
    reader.readAsText(file);
  }

  function resetUpload() {
    setParsedData(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function toggleCourse(courseCode) {
    onAuditCoursesChange([courseCode], !selectedCourses.has(courseCode), parsedData.requirements);
  }

  // A requirement or sub-requirement checkbox turns all of its own courses on or off.
  function toggleCourses(courseCodes) {
    const allSelected =
      courseCodes.length > 0 && courseCodes.every((code) => selectedCourses.has(code));

    onAuditCoursesChange(courseCodes, !allSelected, parsedData.requirements);
  }

  function onDragOver(e) {
    e.preventDefault();
    setIsDragging(true);
  }

  function onDragLeave(e) {
    e.preventDefault();
    setIsDragging(false);
  }

  function onDrop(e) {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFile(e.dataTransfer.files[0]);
    }
  }

  const completedCourseCodes = parsedData
    ? courseCodesWithStatus(parsedData.courses, "Completed").sort()
    : [];
  const inProgressCourseCodes = parsedData
    ? courseCodesWithStatus(parsedData.courses, "In Progress").sort()
    : [];
  const suggestedCourseCount = parsedData ? allCourseCodes(parsedData.requirements).size : 0;

  return (
    <section className="picker-wizard" aria-labelledby="picker-wizard-title">
      <div className="picker-wizard-heading">
        <div>
          <div className="picker-wizard-title-group">
            <h2 id="picker-wizard-title">Picker Wizard</h2>
            <HelpHint label="Picker Wizard help: how to get your audit"
              popoverClassName="audit-help-popover" describeOnFocus={false} focusPopoverOnTab>
              <strong>Get your degree audit</strong>
              <span className="audit-help-steps" role="list" tabIndex={0} aria-label="How to get your degree audit">
                <span role="listitem">1. Go to <a href="https://sweb.hku.hk/student/servlet/degree_audit_stud/main"
                  target="_blank" rel="noopener noreferrer">HKU Degree Audit</a>.</span>
                <span role="listitem">2. Log in with your HKU credentials.</span>
                <span role="listitem">3. Click “Degree Audit Report”.</span>
                <span role="listitem">4. Click “Run Audit”.</span>
                <span role="listitem">5. Make sure Format is “HTML Audit”, then click “Run Audit”.</span>
                <span role="listitem">6. Click “View Audit”.</span>
                <span role="listitem">7. On mobile Chrome, open the three-dot menu and download the page as an .mht file.
                  On a computer, press Ctrl+S or Cmd+S and save the HTML.</span>
              </span>
              <span className="audit-help-footer">Upload the saved file here to find outstanding required courses.</span>
            </HelpHint>
          </div>
        </div>
        {parsedData && (
          <button type="button" className="reset-upload-button" onClick={resetUpload}>
            Upload a different file
          </button>
        )}
      </div>

      {!parsedData ? (
        <div
          className={`upload-zone ${isDragging ? "upload-zone-active" : ""}`}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          onClick={() => { if (!isLoading) fileInputRef.current?.click(); }}
          role="button"
          aria-disabled={isLoading}
          tabIndex={isLoading ? -1 : 0}
          onKeyDown={(e) => {
            if (!isLoading && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
        >
          <input
            type="file"
            ref={fileInputRef}
            disabled={isLoading}
            accept=".html,.mht,text/html,application/x-mimearchive"
            onChange={(e) => handleFile(e.target.files[0])}
            hidden
          />
          <div className="upload-content">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#39704a", marginBottom: "0.5rem" }}>
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
              <polyline points="17 8 12 3 7 8"></polyline>
              <line x1="12" y1="3" x2="12" y2="15"></line>
            </svg>
            <strong>Degree Audit Report Here</strong> {isLoading ? "Loading audit..." : "Click or drag and drop"}
            <span className="upload-hint">audit HTML (.html or .mht)</span>
          </div>
        </div>
      ) : (
        <div className="audit-results">
          <div className="audit-success">
            <div className="audit-summary">
              <span className="audit-summary-label">Program</span>
              <strong className="audit-program">{parsedData.program}</strong>
              <div className="audit-summary-counts">
                <span><strong>{completedCourseCodes.length}</strong> completed courses</span>
                <span><strong>{inProgressCourseCodes.length}</strong> courses in progress</span>
                <span><strong>{suggestedCourseCount}</strong> suggested courses</span>
              </div>
            </div>
          </div>

          {parsedData.requirements.length > 0 && (
            <div className="audit-requirements">
              <h3>Required courses</h3>
              <ul className="audit-requirement-list">
                {parsedData.requirements.map((requirement) => {
                  const offeredInRequirement = requirement.courses.filter((code) =>
                    isOffered(code),
                  );
                  const selectedCount = offeredInRequirement.filter((code) =>
                    selectedCourses.has(code),
                  ).length;
                  const allSelected =
                    offeredInRequirement.length > 0 &&
                    selectedCount === offeredInRequirement.length;

                  return (
                    <li
                      className={`audit-requirement${requirement.courses.length > 0 ? " audit-requirement-with-courses" : ""}`}
                      key={requirement.id}
                    >
                      <label className="audit-requirement-header">
                        <input
                          type="checkbox"
                          checked={allSelected}
                          disabled={offeredInRequirement.length === 0}
                          aria-label={`Put ${requirement.name} courses on the wishlist`}
                          ref={(input) => {
                            if (input) input.indeterminate = selectedCount > 0 && !allSelected;
                          }}
                          onChange={() => toggleCourses(offeredInRequirement)}
                        />
                        <span className="audit-header-content">
                          <span className="audit-requirement-name">{requirement.name}</span>{" "}
                          <StatusTag
                            status={requirement.status}
                            credits={requirement.creditsNeeded}
                          />
                        </span>
                      </label>

                      {requirement.courses.length > 0 && (
                        <div className="audit-subrequirement-panel">
                          <ul className="audit-subrequirement-list">
                            {requirement.subrequirements.map((sub) => {
                              const offeredInSub = sub.courses.filter((code) => isOffered(code));
                              const subSelectedCount = offeredInSub.filter((code) =>
                                selectedCourses.has(code),
                              ).length;
                              const subAllSelected =
                                offeredInSub.length > 0 && subSelectedCount === offeredInSub.length;

                              return (
                                <li className="audit-subrequirement" key={sub.id}>
                                  <label className="audit-subrequirement-header">
                                    <input
                                      type="checkbox"
                                      checked={subAllSelected}
                                      disabled={offeredInSub.length === 0}
                                      aria-label={`Put ${sub.name || requirement.name} courses on the wishlist`}
                                      ref={(input) => {
                                        if (input) {
                                          input.indeterminate =
                                            subSelectedCount > 0 && !subAllSelected;
                                        }
                                      }}
                                      onChange={() => toggleCourses(offeredInSub)}
                                    />
                                    <span className="audit-header-content">
                                      <span className="audit-subrequirement-name">
                                        {sub.name || requirement.name}
                                      </span>
                                      <StatusTag status={sub.status} credits={sub.creditsNeeded} />
                                    </span>
                                  </label>
                                  <p className="audit-course-codes" style={{ "--course-count": sub.courses.length }}>
                                    {sub.courses.map((code) => {
                                      const status = offeringStatus(code);
                                      const isSelected = selectedCourses.has(code);

                                      if (status !== "offered" && status !== "pending") {
                                        return (
                                          <span
                                            className="audit-course-option audit-course-option-unoffered"
                                            key={code}
                                            title={
                                              status === "unknown"
                                                ? "Unknown"
                                                : "Not offered in either semester"
                                            }
                                          >
                                            <CourseDetailsHint
                                              course={catalogByCourse?.get(code)}
                                              courseCode={code}
                                            />
                                            <button
                                              type="button"
                                              className="audit-course-code"
                                              disabled
                                            >
                                              {code}
                                            </button>
                                          </span>
                                        );
                                      }

                                      return (
                                        <span
                                          className={`audit-course-option${isSelected ? " audit-course-option-on" : ""}`}
                                          key={code}
                                        >
                                          <CourseDetailsHint
                                            course={catalogByCourse?.get(code)}
                                            courseCode={code}
                                          />
                                          <button
                                            type="button"
                                            className="audit-course-code"
                                            aria-pressed={isSelected}
                                            title={`Toggle ${code} on the wishlist`}
                                            onClick={() => toggleCourse(code)}
                                          >
                                            {code}
                                          </button>
                                        </span>
                                      );
                                    })}
                                  </p>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <AuditCourseList
            title="Completed courses"
            titleId="audit-completed-title"
            courses={completedCourseCodes}
            emptyMessage="No completed courses found in this audit."
          />
          <AuditCourseList
            title="Courses in progress"
            titleId="audit-in-progress-title"
            courses={inProgressCourseCodes}
            emptyMessage="No courses in progress found in this audit."
          />
        </div>
      )}

      {error && <p className="picker-error" role="alert" style={{ marginTop: "1rem" }}>{error}</p>}
    </section>
  );
}

export default memo(PickerWizard);
