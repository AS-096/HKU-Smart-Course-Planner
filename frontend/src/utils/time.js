// Calculate the number of minutes since midnight from a given time string.
// Input: A time string such as "9:00 AM" or "09:00".
// Output: Minutes since midnight or NaN if the input is invalid.
export function timeToMinutes(time) {
  if (typeof time !== "string") return NaN;
  if (time.trim() === "24:00") return 1440;

  // Read the time using RegEx.
  // (\d{1,2}) Capture group 1, (\d{2}) Capture group 2, etc.
  // exec returns an array of matches
  // trim trims
  const match = /^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i.exec(time.trim());
  if (!match) return NaN;

  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const period = match[3]?.toUpperCase();

  if (minute > 59 || (period && (hour < 1 || hour > 12)) || (!period && hour > 23)) {
    return NaN;
  }

  if (period) {
    // Change the 12-hour clock into the 24-hour clock.
    hour = hour % 12;
    if (period === "PM") hour += 12;
  }

  return hour * 60 + minute;
}

// Reserve of timeToMinutes: Turn minutes back into a given time string.
// Input: Minutes since midnight
// Output: A time string such as "9:00 AM" or "09:00".
export function formatTime(minutes) {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const hour12 = hour % 12 || 12;
  const period = hour < 12 ? "AM" : "PM";

  return `${hour12}:${String(minute).padStart(2, "0")} ${period}`;
}
