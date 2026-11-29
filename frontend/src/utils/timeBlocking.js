import blocksClash from "./blocksClash.js";
import { timeToMinutes } from "./time.js";

export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
];

const SESSION_WEEKDAYS = {
  Mon: "Monday",
  Tue: "Tuesday",
  Wed: "Wednesday",
  Thu: "Thursday",
  Fri: "Friday",
};

export function isValidBlockedTime(blockedTime) {
  if (
    !blockedTime ||
    !WEEKDAYS.includes(blockedTime.dayOfWeek) ||
    (blockedTime.semester !== undefined && !["1", "2"].includes(String(blockedTime.semester))) ||
    typeof blockedTime.startTime !== "string" ||
    typeof blockedTime.endTime !== "string" ||
    !/^\d{2}:\d{2}$/.test(blockedTime.startTime) ||
    !/^\d{2}:\d{2}$/.test(blockedTime.endTime)
  ) {
    return false;
  }

  const start = timeToMinutes(blockedTime.startTime);
  const end = timeToMinutes(blockedTime.endTime);
  return Number.isFinite(start) && Number.isFinite(end) && start < end;
}

export function blockedTimesOverlap(left, right) {
  return (
    left.dayOfWeek === right.dayOfWeek &&
    String(left.semester ?? "1") === String(right.semester ?? "1") &&
    blocksClash(
      { day: left.dayOfWeek, startTime: left.startTime, endTime: left.endTime },
      { day: right.dayOfWeek, startTime: right.startTime, endTime: right.endTime },
    )
  );
}

export function hasOverlappingBlockedTimes(blockedTimes) {
  return blockedTimes.some((blockedTime, index) =>
    blockedTimes.slice(index + 1).some((other) => blockedTimesOverlap(blockedTime, other)),
  );
}

export function normalizeBlockedTimes(blockedTimes) {
  const validBlockedTimes = [];
  let migratedCount = 0;
  for (const blockedTime of blockedTimes) {
    const normalized = {
      ...blockedTime,
      semester: String(blockedTime?.semester ?? "1"),
    };
    if (!isValidBlockedTime(normalized)) continue;
    if (!validBlockedTimes.some((existing) => blockedTimesOverlap(existing, normalized))) {
      validBlockedTimes.push(normalized);
      if (blockedTime?.semester === undefined) migratedCount += 1;
    }
  }

  return {
    blockedTimes: validBlockedTimes,
    removedCount: blockedTimes.length - validBlockedTimes.length,
    migratedCount,
  };
}

export function filterBlockedTimesForExport(blockedTimes) {
  return blockedTimes.filter((blockedTime) => blockedTime.includeInExport !== false);
}

export function subclassConflictsWithBlockedTimes(subclass, blockedTimes) {
  if (!Array.isArray(subclass?.sessions) || !Array.isArray(blockedTimes)) return false;

  return subclass.sessions.some((session) => {
    const day = SESSION_WEEKDAYS[session.weekday];
    if (!day) return false;

    const sessionBlock = {
      day,
      startTime: String(session.timeStart ?? "").slice(0, 5),
      endTime: String(session.timeEnd ?? "").slice(0, 5),
    };

    return blockedTimes.some(
      (blockedTime) =>
        isValidBlockedTime(blockedTime) &&
        (
          blockedTime.semester === undefined ||
          String(blockedTime.semester) === String(subclass.semester)
        ) &&
        blocksClash(sessionBlock, {
          day: blockedTime.dayOfWeek,
          startTime: blockedTime.startTime,
          endTime: blockedTime.endTime,
        }),
    );
  });
}

export function filterSubclassesByBlockedTimes(
  subclasses,
  blockedTimes,
  selectedSubclassIds = new Set(),
) {
  return subclasses.filter(
    (subclass) =>
      !subclassConflictsWithBlockedTimes(subclass, blockedTimes) ||
      selectedSubclassIds.has(subclass.subClassId),
  );
}

export function scheduleConflictsWithBlockedTimes(subclasses, blockedTimes) {
  return subclasses.some((subclass) =>
    subclassConflictsWithBlockedTimes(subclass, blockedTimes),
  );
}

export function hasAvailableSubclassForSemesters(
  course,
  subclasses,
  semesterCodes,
  blockedTimes,
) {
  const applicableSubclasses = subclasses.filter(
    (subclass) =>
      subclass.courseCode === course.courseCode &&
      semesterCodes.includes(String(subclass.semester)),
  );

  return (
    applicableSubclasses.length === 0 ||
    applicableSubclasses.some(
      (subclass) => !subclassConflictsWithBlockedTimes(subclass, blockedTimes),
    )
  );
}
