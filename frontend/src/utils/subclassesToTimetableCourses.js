// convert weekday abbreviations to full names in the timetable
const weekdayNames = {
  Mon: "Monday",
  Tue: "Tuesday",
  Wed: "Wednesday",
  Thu: "Thursday",
  Fri: "Friday",
};

// data structure conversion: convert the subclass data into a list of timetable courses
function subclassesToTimetableCourses(subclasses) {
  return subclasses.flatMap((subclass) =>
    subclass.sessions
      .filter((session) => weekdayNames[session.weekday])
      .map((session) => ({
        name: subclass.courseCode,
        subclass: subclass.classCode,
        day: weekdayNames[session.weekday],
        startTime: session.timeStart.slice(0, 5), // slice to get "HH:MM" format
        endTime: session.timeEnd.slice(0, 5),
        venue: session.venueName,
      })),
  );
}

export default subclassesToTimetableCourses;
