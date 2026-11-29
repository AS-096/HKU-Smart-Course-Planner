function clockTime(value) {
  return String(value ?? "").slice(0, 5);
}

// Describe a subclass's weekly sessions, for example "Mon 09:30-10:20, Wed 11:30-12:20".
export function describeSessions(sessions) {
  if (!Array.isArray(sessions) || sessions.length === 0) {
    return "No scheduled time";
  }

  return sessions
    .map((session) => `${session.weekday} ${clockTime(session.timeStart)}-${clockTime(session.timeEnd)}`)
    .join(", ");
}

export default describeSessions;
