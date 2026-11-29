import { timeToMinutes } from "./time.js";

// Two timetable blocks clash when they share a weekday and their times overlap.
// Abutting times (one ends exactly when the next starts) do not count as a clash.
export function blocksClash(left, right) {
  return (
    left.day === right.day &&
    timeToMinutes(left.startTime) < timeToMinutes(right.endTime) &&
    timeToMinutes(right.startTime) < timeToMinutes(left.endTime)
  );
}

export default blocksClash;
