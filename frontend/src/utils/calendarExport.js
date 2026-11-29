import { timeToMinutes } from "./time.js";
import { validateSchoolDates } from "./schoolDates.js";

const DAY_INDEX = { Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5 };
const DAY_MS = 86400000;

function escapeText(value) {
  return String(value ?? "").replace(/\\/g, "\\\\").replace(/[;,]/g, "\\$&")
    .replace(/\r\n|\r|\n/g, "\\n");
}

function dateString(date) {
  return date.toISOString().slice(0, 10).replace(/-/g, "");
}

function clock(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}${String(minutes % 60).padStart(2, "0")}00`;
}

function foldLine(line) {
  const encoder = new TextEncoder();
  const parts = [];
  let part = "";
  let bytes = 0;
  for (const character of line) {
    const length = encoder.encode(character).length;
    if (bytes + length > 75) {
      parts.push(part);
      part = " ";
      bytes = 1;
    }
    part += character;
    bytes += length;
  }
  parts.push(part);
  return parts.join("\r\n");
}

export function createTimetableIcs(courses, semester, blockedTimes, schoolDates, now = new Date()) {
  const error = validateSchoolDates(schoolDates);
  if (error) throw new Error(error);
  const config = schoolDates[semester];
  if (!config) throw new Error("Unknown semester.");
  const startDate = new Date(`${config.start}T00:00:00Z`);
  const endDate = new Date(`${config.end}T00:00:00Z`);
  const until = new Date(endDate.getTime() + 16 * 60 * 60 * 1000 - 1000)
    .toISOString().replace(/[-:]/g, "").replace(".000", "");
  const dtstamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const blocks = [
    ...courses.map((course) => ({ ...course, isBlocked: false })),
    ...blockedTimes.map((block) => ({
      name: block.name || "Blocked time", subclass: "", venue: block.description || "",
      day: block.dayOfWeek, startTime: block.startTime, endTime: block.endTime, isBlocked: true,
    })),
  ];
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HKU Course Planner//EN",
    "BEGIN:VTIMEZONE", "TZID:Asia/Hong_Kong", "BEGIN:STANDARD",
    "TZOFFSETFROM:+0800", "TZOFFSETTO:+0800", "TZNAME:HKT",
    "DTSTART:19700101T000000", "END:STANDARD", "END:VTIMEZONE",
  ];

  blocks.forEach((block, index) => {
    const weekday = DAY_INDEX[block.day];
    if (!weekday) throw new Error(`Unsupported calendar day: ${block.day}.`);
    const startMinutes = timeToMinutes(block.startTime);
    const endMinutes = timeToMinutes(block.endTime);
    if (!Number.isFinite(startMinutes) || !Number.isFinite(endMinutes) || startMinutes >= endMinutes) {
      throw new Error(`Invalid calendar time for ${block.name}.`);
    }
    const first = new Date(startDate.getTime() + ((weekday - startDate.getUTCDay() + 7) % 7) * DAY_MS);
    if (first > endDate) return;
    const start = `${dateString(first)}T${clock(startMinutes)}`;
    const endDay = endMinutes === 1440 ? new Date(first.getTime() + DAY_MS) : first;
    const end = `${dateString(endDay)}T${clock(endMinutes % 1440)}`;
    const location = escapeText(block.venue);
    lines.push("BEGIN:VEVENT", `UID:event-${index}-${now.getTime()}@courseplanner`, `DTSTAMP:${dtstamp}`,
      `SUMMARY:${escapeText(`${block.name} ${block.subclass || ""}`.trim())}`);
    if (location) lines.push(`LOCATION:${location}`);
    lines.push(`DTSTART;TZID=Asia/Hong_Kong:${start}`, `DTEND;TZID=Asia/Hong_Kong:${end}`,
      `RRULE:FREQ=WEEKLY;UNTIL=${until}`);
    if (!block.isBlocked) {
      const exceptions = [];
      for (let date = first.getTime(); date <= endDate.getTime(); date += 7 * DAY_MS) {
        const iso = new Date(date).toISOString().slice(0, 10);
        if (config.noSchool.some((range) => range.start <= iso && iso <= range.end)) {
          exceptions.push(`${iso.replace(/-/g, "")}T${clock(startMinutes)}`);
        }
      }
      if (exceptions.length) lines.push(`EXDATE;TZID=Asia/Hong_Kong:${exceptions.join(",")}`);
    }
    lines.push("END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}
