// Component to display a single course block in the timetable grid.
// Preview blocks are hover-only ghosts, so they stay out of the accessibility tree.
function CourseBlock({
  name,
  subclass,
  day,
  startTime,
  endTime,
  venue,
  gridColumn,
  gridRow,
  presenceKey,
  presencePhase,
  presenceToken,
  onPresenceAnimationEnd,
  isPreview = false,
  clashes = false,
  isBlocked = false,
  onClick,
}) {
  function handleAnimationEnd(event) {
    if (event.target !== event.currentTarget) {
      return;
    }

    const expectedAnimation =
      presencePhase === "entering" ? "course-block-fade-in" : "course-block-fade-out";
    if (event.animationName === expectedAnimation) {
      onPresenceAnimationEnd(presenceKey, presencePhase, presenceToken);
    }
  }

  const venueLabel = venue ? `, ${venue}` : "";
  const clashClass = clashes ? " course-block-clash" : "";
  const blockedClass = isBlocked ? " course-block-unavailable" : "";
  const blockLabel = `${name}${subclass ? ` (${subclass})` : ""}, ${day}, ${startTime} to ${endTime}${venueLabel}`;

  return (
    <div
      className={`course-block${presencePhase ? ` course-block-${presencePhase}` : ""}${isPreview ? " course-block-preview" : ""}${clashClass}${blockedClass}`}
      role={isPreview ? undefined : isBlocked ? "button" : "group"}
      aria-hidden={isPreview ? "true" : undefined}
      aria-label={isPreview ? undefined : blockLabel}
      tabIndex={isBlocked ? 0 : undefined}
      style={{ gridColumn, gridRow }}
      onAnimationEnd={presencePhase ? handleAnimationEnd : undefined}
      onClick={isBlocked ? onClick : undefined}
      onKeyDown={isBlocked ? (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onClick();
      } : undefined}
    >
      <strong className="course-block-name">{name}{subclass ? ` ${subclass}` : ""}</strong>
      <span className="course-block-time">
        {startTime} - {endTime}
      </span>
      {venue && <span className="course-block-venue">{venue}</span>}
    </div>
  );
}

export default CourseBlock;
