import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { blockPlacement, timeSlots, weekdays } from "../utils/timetableLayout";
import { filterBlockedTimesForExport } from "../utils/timeBlocking";
import { createTimetableIcs } from "../utils/calendarExport";

function escapeXml(value) {
  return String(value ?? "").replace(/[<>&"']/g, (character) => ({
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    '"': "&quot;",
    "'": "&apos;",
  })[character]);
}

function createTimetableSvg(courses, semester, blockedTimes) {
  const outerPadding = 24;
  const timeColumnWidth = 86;
  const dayColumnWidth = 216;
  const headerHeight = 96;
  const titleHeight = 48;
  const slotHeight = 38;
  const width = timeColumnWidth + dayColumnWidth * weekdays.length;
  const height = headerHeight + slotHeight * timeSlots.length;
  const canvasWidth = width + outerPadding * 2;
  const canvasHeight = height + outerPadding * 2;
  const gridLines = [
    ...Array.from({ length: weekdays.length + 1 }, (_, index) => {
      const x = timeColumnWidth + dayColumnWidth * index;
      return `<line x1="${x}" y1="${titleHeight}" x2="${x}" y2="${height}" />`;
    }),
    ...Array.from({ length: timeSlots.length + 1 }, (_, index) => {
      const y = headerHeight + slotHeight * index;
      return `<line x1="0" y1="${y}" x2="${width}" y2="${y}" />`;
    }),
    `<line x1="0" y1="${titleHeight}" x2="${width}" y2="${titleHeight}" />`,
  ].join("");

  const dayLabels = weekdays.map((day, index) =>
    `<text class="day" x="${timeColumnWidth + dayColumnWidth * index + dayColumnWidth / 2}" y="${titleHeight + 31}" text-anchor="middle">${day}</text>`,
  ).join("");
  const timeLabels = timeSlots.map((slot, index) => {
    if (!slot.label) return "";
    return `<text class="time" x="${timeColumnWidth / 2}" y="${headerHeight + slotHeight * index + slotHeight / 2 + 5}" text-anchor="middle">${slot.label}</text>`;
  }).join("");

  const exportBlocks = [
    ...courses.map((course) => ({ ...course, isBlocked: false })),
    ...blockedTimes.map((blockedTime) => ({
      ...blockedTime,
      day: blockedTime.dayOfWeek,
      name: blockedTime.name || "Blocked time",
      subclass: "",
      venue: blockedTime.description || "",
      isBlocked: true,
    })),
  ];
  
  const courseBlocks = exportBlocks.map((course, courseIndex) => {
    const placement = blockPlacement(course);
    if (!placement) return "";

    const column = placement.gridColumn - 2;
    const [startRow, span] = placement.gridRow.match(/\d+/g).map(Number);
    const x = timeColumnWidth + column * dayColumnWidth + 5;
    const y = headerHeight + (startRow - 1) * slotHeight + 4;
    const blockWidth = dayColumnWidth - 10;
    const blockHeight = span * slotHeight - 8;
    const clipId = `course-${courseIndex}`;
    const blockClass = course.isBlocked ? "blocked" : "course";
    const nameClass = course.isBlocked ? "blocked-name" : "name";
    const detailClass = course.isBlocked ? "blocked-detail" : "detail";
    const name = `${course.name} ${course.subclass}`.trim();
    const startTime = escapeXml(course.startTime);
    const endTime = escapeXml(course.endTime);
    const venue = escapeXml(course.venue);
    const details = blockHeight >= 66
      ? `<text class="${detailClass}" x="${x + 9}" y="${y + 42}" clip-path="url(#${clipId})">${startTime} – ${endTime}</text>`
      : "";
    const venueLabel = venue && blockHeight >= 66
      ? `<text class="${detailClass}" x="${x + 9}" y="${y + 59}" clip-path="url(#${clipId})">${venue}</text>`
      : "";

    return `<g>
      <defs><clipPath id="${clipId}"><rect x="${x + 8}" y="${y + 4}" width="${blockWidth - 16}" height="${blockHeight - 8}" /></clipPath></defs>
      <rect class="${blockClass}" x="${x}" y="${y}" width="${blockWidth}" height="${blockHeight}" rx="8" />
      <text class="${nameClass}" x="${x + 9}" y="${y + 23}" clip-path="url(#${clipId})">${escapeXml(name)}</text>
      ${details}${venueLabel}
    </g>`;
  }).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasWidth}" height="${canvasHeight}" viewBox="0 0 ${canvasWidth} ${canvasHeight}">
    <style>
      text { font-family: Arial, sans-serif; }
      .background { fill: #f4f6f4; }
      .table { fill: #ffffff; stroke: #d5ddd7; stroke-width: 1.5; }
      .table-outline { fill: none; stroke: #d5ddd7; stroke-width: 1.5; }
      .grid { stroke: #d5ddd7; stroke-width: 1; }
      .day { fill: #14532d; font-size: 20px; font-weight: 700; }
      .time { fill: #174c30; font-size: 16px; font-weight: 700; }
      .title { fill: #123d26; font-size: 24px; font-weight: 700; }
      .course { fill: #e3f1df; stroke: #b2d190; stroke-width: 1; }
      .name { fill: #23543b; font-size: 16px; font-weight: 700; }
      .detail { fill: #23543b; font-size: 14px; }
      .blocked { fill: #fff3d6; stroke: #d3a64d; stroke-width: 1.5; stroke-dasharray: 5 3; }
      .blocked-name { fill: #765111; font-size: 16px; font-weight: 700; }
      .blocked-detail { fill: #765111; font-size: 14px; }
    </style>
    <rect class="background" width="${canvasWidth}" height="${canvasHeight}" />
    <defs>
      <clipPath id="timetable-table-clip">
        <rect y="${titleHeight}" width="${width}" height="${height - titleHeight}" rx="14" />
      </clipPath>
    </defs>
    <g transform="translate(${outerPadding} ${outerPadding})">
      <text class="title" x="16" y="31">Semester ${escapeXml(semester)} timetable</text>
      <g clip-path="url(#timetable-table-clip)">
        <rect class="table" y="${titleHeight}" width="${width}" height="${height - titleHeight}" />
        <text class="day" x="${timeColumnWidth / 2}" y="${titleHeight + 31}" text-anchor="middle">Time</text>
        ${dayLabels}${timeLabels}
        <g class="grid" fill="none">${gridLines}</g>
        ${courseBlocks}
      </g>
      <rect class="table-outline" y="${titleHeight}" width="${width}" height="${height - titleHeight}" rx="14" pointer-events="none" />
    </g>
  </svg>`;
}

async function downloadTimetableImage(courses, semester, blockedTimes) {
  const svgUrl = URL.createObjectURL(
    new Blob([createTimetableSvg(courses, semester, blockedTimes)], { type: "image/svg+xml;charset=utf-8" }),
  );

  try {
    const image = new Image();
    image.src = svgUrl;
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("The timetable image could not be rendered."));
    });

    const canvas = document.createElement("canvas");
    const exportScale = 2;
    canvas.width = image.naturalWidth * exportScale;
    canvas.height = image.naturalHeight * exportScale;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot create the timetable image.");
    context.scale(exportScale, exportScale);
    context.drawImage(image, 0, 0);

    const png = await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("The timetable image could not be created."));
      }, "image/png");
    });
    
    const downloadUrl = URL.createObjectURL(png);
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = `course-planner-semester-${semester}.png`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

function downloadTimetableIcs(courses, semester, blockedTimes, schoolDates) {
  const icsString = createTimetableIcs(courses, semester, blockedTimes, schoolDates);
  const blob = new Blob([icsString], { type: "text/calendar;charset=utf-8" });
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = `course-planner-semester-${semester}.ics`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
}

function TimetableExportButton({ courses, blockedTimes = [], semester, schoolDates, compact = false }) {
  const [showDialog, setShowDialog] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [status, setStatus] = useState("idle");
  const statusTimer = useRef(null);
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (showDialog && dialog && !dialog.open) {
      dialog.showModal();
    } else if (!showDialog && dialog?.open) {
      dialog.close();
    }
  }, [showDialog]);

  useEffect(
    () => () => window.clearTimeout(statusTimer.current),
    [],
  );

  async function handleExportPng() {
    setIsExporting(true);
    setStatus("idle");
    window.clearTimeout(statusTimer.current);

    try {
      await downloadTimetableImage(courses, semester, filterBlockedTimesForExport(blockedTimes));
      setStatus("downloaded");
      setShowDialog(false);
      statusTimer.current = window.setTimeout(() => setStatus("idle"), 3200);
    } catch (error) {
      console.error("Failed to export timetable image:", error);
      setStatus("error");
      statusTimer.current = window.setTimeout(() => setStatus("idle"), 2400);
    } finally {
      setIsExporting(false);
    }
  }

  function handleExportIcs() {
    try {
      downloadTimetableIcs(courses, semester, filterBlockedTimesForExport(blockedTimes), schoolDates);
      setStatus("downloaded");
      setShowDialog(false);
      statusTimer.current = window.setTimeout(() => setStatus("idle"), 3200);
    } catch (error) {
      console.error("Failed to export timetable ICS:", error);
      setStatus("error");
      statusTimer.current = window.setTimeout(() => setStatus("idle"), 2400);
    }
  }

  const label = isExporting
    ? "Preparing export"
    : status === "downloaded"
      ? "Timetable exported successfully"
      : status === "error"
        ? "Timetable export failed"
        : "Export timetable";

  return (
    <>
      <button
        className={`timetable-export-button${compact ? " timetable-export-button-compact" : ""}${status !== "idle" ? ` timetable-export-${status}` : ""}`}
        type="button"
        onClick={() => setShowDialog(true)}
        disabled={isExporting}
        aria-live="polite"
        aria-busy={isExporting}
        aria-label={compact ? label : undefined}
        title={compact ? label : undefined}
      >
        <svg aria-hidden="true" viewBox="0 0 20 20" focusable="false">
          {status === "downloaded" ? (
            <path d="m4.5 10.5 3.7 3.7 7.3-8" />
          ) : status === "error" ? (
            <path d="m5.5 5.5 9 9m0-9-9 9" />
          ) : (
            <path d="M10 2.5v9m0 0 3.5-3.5M10 11.5 6.5 8M3.5 12.5v4h13v-4" />
          )}
        </svg>
        {!compact && (isExporting
          ? "Preparing export..."
          : status === "downloaded"
            ? "Downloaded"
            : status === "error"
              ? "Export failed"
              : "Export timetable")}
      </button>

      {showDialog && createPortal(
        <dialog
          ref={dialogRef}
          className="time-block-dialog modal-surface"
          aria-labelledby="export-dialog-title"
          onCancel={(event) => {
            event.preventDefault();
            setShowDialog(false);
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) setShowDialog(false);
          }}
        >
          <div className="time-block-dialog-form">
            <div className="time-block-dialog-heading">
              <h2 id="export-dialog-title">Export Timetable</h2>
              <button 
                type="button" 
                className="panel-close-button time-block-close" 
                onClick={() => setShowDialog(false)} 
                aria-label="Close"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
            
            <p className="time-block-dialog-notice" style={{ margin: "0.25rem 0 1rem" }}>
              Choose how you would like to export your Semester {semester} timetable. 
              The calendar file can be imported directly into Google Calendar, Outlook, or Apple Calendar.
            </p>
            <p className="time-block-dialog-notice">
              Calendar export uses saved school dates from Settings. Check that they match your academic year.
              {!schoolDates && " Save valid school dates in Settings before exporting a calendar."}
            </p>
            
            <div className="time-block-dialog-actions" style={{ justifyContent: "flex-start", gap: "0.75rem" }}>
              <button
                type="button"
                className="time-block-save"
                onClick={handleExportPng}
                disabled={isExporting}
              >
                <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" stroke="currentColor" strokeWidth="1.7">
                  <path d="M10 2.5v9m0 0 3.5-3.5M10 11.5 6.5 8M3.5 12.5v4h13v-4" />
                </svg>
                <span>Image (.png)</span>
              </button>
              
              <button
                type="button"
                className="time-block-save"
                onClick={handleExportIcs}
                disabled={isExporting || !schoolDates}
              >
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
                  <rect x="3.5" y="5" width="17" height="16" rx="2" />
                  <path d="M7.5 3v4M16.5 3v4M3.5 9.5h17" />
                </svg>
                <span>Calendar (.ics)</span>
              </button>
            </div>
          </div>
        </dialog>,
        document.body
      )}
    </>
  );
}

export default TimetableExportButton;
