import { timeToMinutes } from "./time.js";

export const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

// These clock times use 24-hour numbers so morning and night stay different.
export const timeSlots = [
  "08:30", "09:00", "09:30", "10:00", "10:30",
  "11:00", "11:30", "12:00", "12:30", "13:00",
  "13:30", "14:00", "14:30", "15:00", "15:30",
  "16:00", "16:30", "17:00", "17:30", "18:00",
  "18:30", "19:00", "19:30", "20:00", "20:30",
  "21:00", "21:30", "22:00", "22:30",
].map((id) => {
  const [hour, minute] = id.split(":").map(Number);
  const minutes = hour * 60 + minute;
  const period = hour < 12 ? "AM" : "PM";
  const hour12 = hour % 12 || 12;

  return {
    id,
    minutes,
    label: minute === 0 ? `${hour12}${period}` : "",
  };
});

export const timetableEndMinutes = timeSlots[timeSlots.length - 1].minutes + 30;

// Match the grid placement rules used by both the timetable and its export.
export function blockPlacement(course) {
  const startMinutes = timeToMinutes(course.startTime);
  const endMinutes = timeToMinutes(course.endTime);
  const endMinute = endMinutes % 60;
  const displayEndMinutes = [20, 50].includes(endMinute) ? endMinutes + 10 : endMinutes;
  const startIndex = timeSlots.findIndex((slot) => slot.minutes === startMinutes);
  const slotSpan = (displayEndMinutes - startMinutes) / 30;
  const dayIndex = weekdays.indexOf(course.day);

  if (
    dayIndex < 0 ||
    startIndex < 0 ||
    !Number.isInteger(slotSpan) ||
    slotSpan < 1 ||
    startIndex + slotSpan > timeSlots.length
  ) {
    return null;
  }

  return { gridColumn: dayIndex + 2, gridRow: `${startIndex + 1} / span ${slotSpan}` };
}
