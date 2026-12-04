import blocksClash from "./blocksClash.js";
import { subclassConflictsWithBlockedTimes } from "./timeBlocking.js";

/*
 * Smart select: pick the most valuable clash-free set of wishlist courses for a two-semester
 * plan.
 *
 * The problem
 * -----------
 * Row i (1-based) of a wishlist with n courses is worth n - i + 1 points, so the top row is
 * worth the most. A course can only be taken once, its sessions must not overlap another
 * chosen course's sessions in the same semester, and each semester stays within its credit
 * limit. Smart select returns the feasible set with the highest total score
 * for the chosen mode; Priority uses this wishlist score directly, while the other modes add
 * the schedule preferences described under "Modes" below.
 *
 * Why not a greedy pass
 * ---------------------
 * Working down the list and keeping whatever fits is not optimal: a course worth 5 that
 * occupies Monday 09:30-11:30 blocks a course worth 4 before it and one worth 3 after it,
 * and 4 + 3 = 7 beats 5. The choice made at one row changes what later rows can do, so
 * every row has to be considered both ways.
 *
 * How it works
 * ------------
 * 1. Every course is first expanded into "placements" (see buildPlacements): one per usable
 *    subclass, each carrying its semester plus the timetable blocks it occupies. Subclasses
 *    that hit an unavailable time, or whose semester has no room, are dropped up front.
 * 2. A depth-first search then walks the wishlist row by row. At each row it branches into
 *    "skip this course" and "take it through this subclass" for each of its placements, so
 *    every combination is covered exactly once.
 * 3. Plain exhaustive search would be exponential, so it is pruned with branch and bound.
 *    Rows are visited in descending score order, which makes the best wishlist score still
 *    reachable from any row easy to compute, and a branch is abandoned as soon as even its
 *    most optimistic completion cannot beat the best plan found so far. The schedule modes
 *    also add back the idle time already on the timetable, since filling a gap is the one
 *    way future courses can improve the schedule score.
 * 4. Single-result searches can stop at the theoretical maximum. Multi-result searches
 *    continue until the top results are established or the search limit is reached.
 *
 * Modes
 * -----
 * `mode` decides what a plan is worth:
 * - "priority" (the default) scores a plan by its wishlist rows alone, exactly as described
 *   above.
 * - "balanced" adds the same wishlist score to a schedule score: every campus day costs two
 *   wishlist points and every idle hour between classes on the same day costs one, so the
 *   search will trade a little wishlist value for a tighter timetable.
 * - "compact" drops the wishlist score and values every course equally, then adds the same
 *   schedule score, so it packs the timetable instead of following the wishlist order.
 *
 * The schedule score is never positive, so it can make a smaller plan win. An empty plan is
 * still the answer only when nothing fits; while any course fits, the search prefers a
 * non-empty plan.
 *
 * Requirement credit caps
 * -----------------------
 * Courses that came from a degree audit also carry the requirement groups they can satisfy
 * (see requirementCredits.js). A requirement with only 6 unfilled credits may absorb one
 * 6-credit course, never two, so the search tracks the credits credited to each group and
 * refuses any placement that would overshoot. A course listed under several requirements is
 * credited to exactly one of them, which is branched over like any other choice.
 *
 * Prerequisites
 * -------------
 * With `considerPrerequisites` on, a course may only be placed once every one of its
 * prerequisite groups is met. Semester 1 placements need the groups met by courses finished
 * before the plan (`completedCourses`); semester 2 placements may also count courses placed
 * in semester 1, so a semester 1 course unlocks a dependant even when the dependant sits
 * higher in the wishlist. Because that unlock only shows up part way through the walk,
 * candidate plans are checked when they are recorded rather than when a row is placed, and
 * the search keeps looking until a valid plan wins. Locked subclasses stay fixed as usual.
 *
 * The search is still exponential in the worst case, so a node budget caps the work on
 * pathological wishlists; the best plan found within that budget is returned.
 */

const SESSION_WEEKDAYS = {
  Mon: "Monday",
  Tue: "Tuesday",
  Wed: "Wednesday",
  Thu: "Thursday",
  Fri: "Friday",
};

// Very large wishlists could branch forever, so the search stops after this many nodes
// and keeps the best plan found so far.
const SEARCH_NODE_LIMIT = 200000;

export const COURSE_CREDITS = 6;

export function courseCredits(course) {
  const credits = course?.credits ?? COURSE_CREDITS;
  if (typeof credits !== "number" || !Number.isFinite(credits) || credits < 0) {
    throw new Error(`Invalid credits for course ${course?.courseCode ?? "unknown"}.`);
  }
  return credits;
}

// Schedule terms are scored in the same units as wishlist points, scaled up so idle time can
// be counted in whole minutes: one wishlist point is 60 units, so one idle hour costs one
// point. A campus day (a weekday with at least one class, per semester) costs two points,
// and Compact values every course at three points because it ignores wishlist order but
// should still prefer a fuller plan over a nearly empty one.
const WISHLIST_POINT_SCALE = 60;
const CAMPUS_DAY_PENALTY = 2 * WISHLIST_POINT_SCALE;
const IDLE_MINUTE_PENALTY = 1;
const COMPACT_COURSE_VALUE = 3 * WISHLIST_POINT_SCALE;

// The row at index i is worth n - i, i.e. n - i + 1 for its 1-based position.
export function wishlistScores(courses) {
  return courses.map((_course, index) => courses.length - index);
}

function timeToMinutes(time) {
  const [hours, minutes] = String(time).split(":").map(Number);
  return hours * 60 + minutes;
}

// The shape of a plan's timetable: how many weekdays carry at least one class and how much
// dead time sits between classes on the same day. Semesters are independent timetables, so
// their days are counted separately and added together. The search keeps this up to date as
// placements are pushed and popped, so it never has to re-scan the whole timetable.
function createScheduleState() {
  const intervalsByDay = { "1": new Map(), "2": new Map() };
  let campusDays = 0;
  let idleMinutes = 0;

  // Intervals on a day stay sorted by start time. Adding one only changes the gap it lands
  // in, and removing one only changes the gaps around it.
  function addBlock(semester, block) {
    const intervals = intervalsByDay[semester].get(block.day) ?? [];
    const start = timeToMinutes(block.startTime);
    const end = timeToMinutes(block.endTime);
    let index = 0;
    while (index < intervals.length && intervals[index].start <= start) index += 1;

    const previous = intervals[index - 1];
    const next = intervals[index];
    const oldGap = previous && next ? Math.max(0, next.start - previous.end) : 0;
    const leftGap = previous ? Math.max(0, start - previous.end) : 0;
    const rightGap = next ? Math.max(0, next.start - end) : 0;

    idleMinutes += leftGap + rightGap - oldGap;
    intervals.splice(index, 0, { start, end });
    intervalsByDay[semester].set(block.day, intervals);
    if (intervals.length === 1) campusDays += 1;

    return { semester, day: block.day, index };
  }

  function removeBlock(entry) {
    const intervals = intervalsByDay[entry.semester].get(entry.day);
    const removed = intervals[entry.index];
    const previous = intervals[entry.index - 1];
    const next = intervals[entry.index + 1];
    const leftGap = previous ? Math.max(0, removed.start - previous.end) : 0;
    const rightGap = next ? Math.max(0, next.start - removed.end) : 0;
    const newGap = previous && next ? Math.max(0, next.start - previous.end) : 0;

    idleMinutes -= leftGap + rightGap - newGap;
    intervals.splice(entry.index, 1);
    if (intervals.length === 0) {
      campusDays -= 1;
      intervalsByDay[entry.semester].delete(entry.day);
    }
  }

  return {
    addBlocks(semester, blocks) {
      // A locked subclass with an unusable semester is left out of the timetable anyway.
      if (!intervalsByDay[semester]) return [];
      return blocks.map((block) => addBlock(semester, block));
    },
    removeBlocks(entries) {
      // Undo in reverse so each stored index is still the one it was inserted at.
      for (let index = entries.length - 1; index >= 0; index -= 1) {
        removeBlock(entries[index]);
      }
    },
    metrics() {
      return { campusDays, idleMinutes };
    },
  };
}

// The schedule side of the objective. Both terms reduce the score, so a plan can only gain
// from filling a day or a gap that another course already paid for.
function scheduleScore({ campusDays, idleMinutes }) {
  return -CAMPUS_DAY_PENALTY * campusDays - IDLE_MINUTE_PENALTY * idleMinutes;
}

// Course codes reach the planner from the catalog and the audit report, which do not always
// agree on casing or spacing.
function normaliseCourseCode(code) {
  return String(code ?? "").replace(/\s+/g, "").toUpperCase();
}

// `prerequisiteGroups` holds one entry per group: every group must be met and any course
// inside a group meets it, so [["A", "B"], ["C"]] reads "A or B" and "C". Blank groups carry
// no requirement and are dropped, and a course without the field simply has no prerequisites.
function prerequisiteGroupsOf(course) {
  const groups = Array.isArray(course?.prerequisiteGroups) ? course.prerequisiteGroups : [];

  return groups
    .filter(Array.isArray)
    .map((group) => group.map(normaliseCourseCode).filter(Boolean))
    .filter((group) => group.length > 0);
}

function corequisiteGroupsOf(course) {
  const value = course?.corequisite;
  if (value === null || value === undefined || value === "") return [];

  const groups = typeof value === "string" ? [[value]] : value;
  if (!Array.isArray(groups) || !groups.every((group) =>
    Array.isArray(group) && group.length > 0 && group.every((code) =>
      typeof code === "string" && /^[a-z0-9]+(?:\s+\d{4}(?:fy)?)?$/i.test(code.trim()),
    ))) {
    throw new Error(`Invalid corequisite groups for course ${course?.courseCode ?? "unknown"}.`);
  }
  return groups.map((group) => group.map(normaliseCourseCode));
}

// Convert a subclass into the timetable blocks it fills. Sessions on a weekday the
// timetable does not show, or without a usable "HH:MM" time, are ignored, so a subclass
// whose sessions are all unusable ends up occupying nothing.
function sessionBlocks(subclass) {
  if (!Array.isArray(subclass?.sessions)) return [];

  return subclass.sessions.flatMap((session) => {
    const day = SESSION_WEEKDAYS[session?.weekday];
    const startTime = String(session?.timeStart ?? "").slice(0, 5);
    const endTime = String(session?.timeEnd ?? "").slice(0, 5);
    const hasTime = /^\d{2}:\d{2}$/.test(startTime) && /^\d{2}:\d{2}$/.test(endTime);

    return day && hasTime ? [{ day, startTime, endTime }] : [];
  });
}

// Only the other courses already placed in the same semester can conflict with a new block.
function clashesWithPlannedBlocks(blocks, plannedBlocks) {
  return blocks.some((block) => plannedBlocks.some((planned) => blocksClash(block, planned)));
}

// The form fields are strings, so a blank or nonsense entry means "no room in this semester".
function toLimit(value) {
  const limit = Number(value);
  return Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 0;
}

// Turn one wishlist course into the ways it could be placed. Each placement is a subclass
// together with the timetable blocks it occupies; the search only ever needs those two
// things, so the rest of the subclass is carried along untouched for the caller.
//
// Nothing below changes the answer, it only removes work the search would have repeated:
// - subclasses from an unknown semester, or from a semester with a zero limit, can never be
//   placed, and neither can subclasses that clash with an unavailable time; locked choices
//   are the exception, since they are retained as fixed placements;
// - when prerequisites are being considered, semester 1 subclasses are dropped unless the
//   course's prerequisites are already met, because nothing planned alongside it can meet
//   them in time;
// - single-result searches collapse subclasses with identical timetable blocks.
function buildPlacements(
  course,
  subclassesByCourse,
  blockedTimes,
  limits,
  lockedSubclass,
  semester1Allowed = true,
  distinctSubclasses = false,
) {
  const seen = new Set();
  const placements = [];

  if (lockedSubclass) {
    return [{
      subclass: lockedSubclass,
      semester: String(lockedSubclass.semester ?? ""),
      blocks: sessionBlocks(lockedSubclass),
    }];
  }

  for (const subclass of subclassesByCourse.get(course.courseCode) ?? []) {
    const semester = String(subclass.semester ?? "");
    if (semester !== "1" && semester !== "2") continue;
    if (semester === "1" && !semester1Allowed) continue;
    if (limits[semester] < courseCredits(course)) continue;
    if (subclassConflictsWithBlockedTimes(subclass, blockedTimes)) continue;

    const blocks = sessionBlocks(subclass);
    if (blocks.length === 0) continue;
    const key = [
      semester,
      ...blocks.map((block) => `${block.day} ${block.startTime}-${block.endTime}`).sort(),
    ].join("|");
    if (!distinctSubclasses && seen.has(key)) continue;

    seen.add(key);
    placements.push({ subclass, semester, blocks });
  }

  return placements;
}

/**
 * Find the highest scoring clash-free plan for the wishlist.
 *
 * @param {object} [options]
 * @param {{courseCode: string}[]} [options.courses] Wishlist rows, highest score first.
 * @param {object[]} [options.subclasses] Every subclass in the catalog; each course picks
 *   from its own.
 * @param {object[]} [options.blockedTimes] Unavailable times no placed class may overlap.
 * @param {{courseCode: string, subClassId: string}[]} [options.lockedSubclasses] Selected
 *   subclasses that remain fixed and reserve semester and applicable requirement credits.
 * @param {number|string} [options.semester1Limit] Maximum credits in semester 1.
 * @param {number|string} [options.semester2Limit] Maximum credits in semester 2.
 * @param {boolean} [options.considerPrerequisites] When true, only courses whose
 *   prerequisites are already met are placed; a semester 1 course can meet them for a
 *   semester 2 course.
 * @param {boolean} [options.considerCorequisites] When true, enforce corequisite groups.
 * @param {object[]} [options.corequisiteCatalog] Course data used to check reciprocal corequisites.
 * @param {string[]} [options.completedCourses] Course codes finished before the plan, which
 *   satisfy prerequisites up front.
 * @param {"priority"|"balanced"|"compact"} [options.mode] How plans are ranked: "priority"
 *   follows wishlist order, "balanced" adds a bonus for fewer campus days and less idle
 *   time, and "compact" uses that schedule score without the wishlist score.
 * @returns {{
 *   selections: {
 *     courseCode: string,
 *     subClassId: string,
 *     semester: string,
 *     subclass: object,
 *     requirementIds: string[],
 *   }[],
 *   score: number,
 *   skipped: string[],
 * }}
 *   `selections` are the chosen course/subclass pairs together with the requirement groups
 *   the course was credited to, `score` is their combined wishlist score (regardless of the
 *   mode that chose them) and `skipped` lists the wishlist rows left out.
 */
export function selectCoursesForPlan({
  courses,
  subclasses,
  blockedTimes = [],
  lockedSubclasses = [],
  semester1Limit = 30,
  semester2Limit = 30,
  considerPrerequisites = false,
  considerCorequisites = false,
  corequisiteCatalog = [],
  completedCourses = [],
  mode = "priority",
  maxResults = 1,
  nodeLimit = SEARCH_NODE_LIMIT,
  strictFixed = false,
} = {}) {
  const selectionMode = mode === "balanced" || mode === "compact" ? mode : "priority";
  const scoresSchedule = selectionMode !== "priority";
  const wishlist = Array.isArray(courses) ? courses : [];
  if (wishlist.length === 0) return { selections: [], score: 0, skipped: [], results: [], truncated: false };

  const creditsByCourse = wishlist.map(courseCredits);
  const minimumCredits = Math.min(...creditsByCourse);
  const limits = {
    "1": toLimit(semester1Limit),
    "2": toLimit(semester2Limit),
  };

  const completedCourseCodes = new Set(
    (Array.isArray(completedCourses) ? completedCourses : []).map(normaliseCourseCode),
  );
  const corequisiteCourses = new Map(
    (Array.isArray(corequisiteCatalog) ? corequisiteCatalog : []).map((course) =>
      [normaliseCourseCode(course.courseCode), course]),
  );
  for (const course of wishlist) {
    const code = normaliseCourseCode(course.courseCode);
    if (!corequisiteCourses.has(code)) corequisiteCourses.set(code, course);
  }
  const corequisiteGroupsByCourse = new Map();
  function corequisitesFor(code) {
    if (!corequisiteGroupsByCourse.has(code)) {
      corequisiteGroupsByCourse.set(code, corequisiteGroupsOf(corequisiteCourses.get(code)));
    }
    return corequisiteGroupsByCourse.get(code);
  }
  const prerequisiteGroupsByCourse = new Map(
    wishlist.map((course) => [
      normaliseCourseCode(course.courseCode),
      prerequisiteGroupsOf(course),
    ]),
  );
  // A semester 1 course cannot be unlocked by anything else in the plan, so its
  // prerequisites have to be met before the plan starts.
  const prerequisitesMetUpFront = wishlist.map((course) =>
    prerequisiteGroupsByCourse
      .get(normaliseCourseCode(course.courseCode))
      .every((group) =>
        group.some((courseCode) => completedCourseCodes.has(courseCode)),
      ),
  );

  // Grouping once keeps buildPlacements linear instead of re-scanning the catalog per course.
  const subclassesByCourse = new Map();
  for (const subclass of Array.isArray(subclasses) ? subclasses : []) {
    const courseSubclasses = subclassesByCourse.get(subclass.courseCode) ?? [];
    courseSubclasses.push(subclass);
    subclassesByCourse.set(subclass.courseCode, courseSubclasses);
  }

  const lockedSubclassByCourse = new Map(
    (Array.isArray(lockedSubclasses) ? lockedSubclasses : []).map((lockedSubclass) => {
      const catalogSubclass = (subclassesByCourse.get(lockedSubclass.courseCode) ?? [])
        .find((subclass) => subclass.subClassId === lockedSubclass.subClassId);
      return [lockedSubclass.courseCode, catalogSubclass ?? lockedSubclass];
    }),
  );
  const placements = wishlist.map((course, index) =>
    buildPlacements(
      course,
      subclassesByCourse,
      blockedTimes,
      limits,
      lockedSubclassByCourse.get(course.courseCode),
      !considerPrerequisites || prerequisitesMetUpFront[index],
      maxResults > 1,
    ),
  );
  const scores = wishlistScores(wishlist);
  const wishlistIndexByCourse = new Map(
    wishlist.map((course, index) => [course.courseCode, index]),
  );

  // A course that came from an audit report knows which requirement groups it may be
  // credited to; a course added by hand has no such information and is left unconstrained.
  // `null` stands for "counts towards no requirement", so both cases can share one loop.
  const requirementChains = wishlist.map((course) => {
    const options = Array.isArray(course.requirementOptions) ? course.requirementOptions : [];
    const chains = options.filter((chain) => Array.isArray(chain) && chain.length > 0);
    return chains.length > 0 ? chains : [null];
  });
  const lockedCourseIndices = new Set(
    wishlist
      .map((course, index) => lockedSubclassByCourse.has(course.courseCode) ? index : -1)
      .filter((index) => index >= 0),
  );
  // Locked courses stay in the plan because the user pinned them, so prerequisite checking
  // leaves them alone even though they still count towards a semester 2 course's needs.
  const lockedCourseCodes = new Set(
    [...lockedSubclassByCourse.keys()].map(normaliseCourseCode),
  );

  // Suffix sums answer "what is the best score still reachable from row k?" in constant time:
  // the top `spare` scores at or after k, summed. Because scores descend with the row index,
  // those are simply rows k, k + 1, ... k + spare - 1, so the sum is
  // suffixSums[k] - suffixSums[k + spare].
  const suffixSums = new Array(wishlist.length + 1).fill(0);
  for (let index = wishlist.length - 1; index >= 0; index -= 1) {
    suffixSums[index] = suffixSums[index + 1] + scores[index];
  }
  // Planning every row is the best conceivable outcome, so reaching it ends the search.
  // The schedule modes also pay penalties, so these ceilings are only upper bounds there.
  const bestPossibleScore = selectionMode === "priority"
    ? suffixSums[0]
    : selectionMode === "compact"
      ? COMPACT_COURSE_VALUE * wishlist.length
      : suffixSums[0] * WISHLIST_POINT_SCALE;

  // The empty plan is only a fallback; every distinct non-empty plan found is compared here.
  const bestResults = [];
  let visitedNodes = 0;
  let truncated = false;
  let fixedError = "";
  const scheduleState = scoresSchedule ? createScheduleState() : null;

  // Credits already credited to each requirement group, so a group is never overshot.
  const usedCredits = new Map();

  function chainHasRoom(chain, credits) {
    return chain === null || chain.every(
      (group) => (usedCredits.get(group.id) ?? 0) + credits <= group.credits,
    );
  }

  function creditChain(chain, credits, direction) {
    if (chain === null) return;
    for (const group of chain) {
      usedCredits.set(group.id, (usedCredits.get(group.id) ?? 0) + direction * credits);
    }
  }

  // A course is only allowed once its prerequisites are met: semester 1 courses rely on
  // courses finished before the plan, while semester 2 courses may also count courses placed
  // in semester 1. Checking the whole path keeps a semester 2 course valid even when its
  // semester 1 prerequisite sits lower in the wishlist and is only reached later.
  function prerequisitesFulfilled(selections) {
    if (!considerPrerequisites) return true;

    const semester1CourseCodes = new Set(
      selections
        .filter((selection) => selection.semester === "1")
        .map((selection) => normaliseCourseCode(selection.courseCode)),
    );

    return selections.every((selection) => {
      if (selection.semester !== "2") return true;

      const courseCode = normaliseCourseCode(selection.courseCode);
      if (lockedCourseCodes.has(courseCode)) return true;

      const groups = prerequisiteGroupsByCourse.get(courseCode) ?? [];
      return groups.every((group) =>
        group.some(
          (code) => completedCourseCodes.has(code) || semester1CourseCodes.has(code),
        ),
      );
    });
  }

  function corequisitesFulfilled(selections) {
    if (!considerCorequisites) return true;
    const semestersByCourse = new Map(selections.map((selection) =>
      [normaliseCourseCode(selection.courseCode), selection.semester]));
    return selections.every((selection) => {
      const code = normaliseCourseCode(selection.courseCode);
      return corequisitesFor(code).every((group) => group.some((required) => {
        const semester = semestersByCourse.get(required);
        if (semester === selection.semester) return true;
        const reciprocal = corequisitesFor(required).some((alternatives) => alternatives.includes(code));
        if (reciprocal) return false;
        return completedCourseCodes.has(required) || (selection.semester === "2" && semester === "1");
      }));
    });
  }

  // The number the mode maximises. Priority uses the wishlist score alone; the schedule
  // modes add (or, since both terms are penalties, subtract) the timetable shape.
  function objectiveScore(wishlistScore, selections, schedule) {
    if (!scoresSchedule) return wishlistScore;

    const timetableScore = scheduleScore(schedule);
    return selectionMode === "compact"
      ? COMPACT_COURSE_VALUE * selections.length + timetableScore
      : wishlistScore * WISHLIST_POINT_SCALE + timetableScore;
  }

  // The best plan is not necessarily the last one reached, so every path is offered here
  // and the winner is decided by objective first and course count second.
  function record(wishlistScore, selections, schedule) {
    if (selections.length === 0) return;
    if (!prerequisitesFulfilled(selections)) return;
    if (!corequisitesFulfilled(selections)) return;

    const score = objectiveScore(wishlistScore, selections, schedule);
    const key = selections.map((selection) => `${selection.courseCode}:${selection.subClassId}`).sort().join("|");
    const existing = bestResults.findIndex((result) => result.key === key);
    if (existing !== -1 && bestResults[existing].score >= score) return;
    if (existing !== -1) bestResults.splice(existing, 1);
    bestResults.push({ key, score, wishlistScore, selections: [...selections] });
    bestResults.sort((a, b) => b.score - a.score || a.selections.length - b.selections.length || a.key.localeCompare(b.key));
    if (bestResults.length > maxResults) bestResults.pop();
  }

  // Depth-first walk over the wishlist, with the path so far carried in the arguments:
  //   index         - the row being decided
  //   score         - points collected by the rows already placed
  //   counts        - credits placed per semester, checked against the limits
  //   plannedBlocks - timetable blocks already taken up per semester, checked for clashes
  //   selections    - the course/subclass pairs chosen so far, reused as a backtracking stack
  // Requirement credits live in `usedCredits`, which the whole walk shares.
  function search(index, score, counts, plannedBlocks, selections) {
    visitedNodes += 1;
    if (visitedNodes > nodeLimit) { truncated = true; return; }

    if (lockedCourseIndices.has(index)) {
      search(index + 1, score, counts, plannedBlocks, selections);
      return;
    }

    const schedule = scheduleState ? scheduleState.metrics() : null;
    // Every partial path is a legal plan on its own, so it is a candidate as soon as it exists.
    record(score, selections, schedule);
    if (index >= wishlist.length || (maxResults === 1 && bestResults[0]?.score === bestPossibleScore)) return;

    // Branch and bound: the branch can only still gain scores from rows at or after `index`,
    // and at most `spare` of them fit in the semesters' remaining room.
    const remainingCredits = Math.max(0, limits["1"] - counts["1"]) + Math.max(0, limits["2"] - counts["2"]);
    const spare = Math.min(
      minimumCredits > 0 ? Math.floor(remainingCredits / minimumCredits) : wishlist.length - index,
      wishlist.length - index,
    );
    const remainingWishlistScore = suffixSums[index] - suffixSums[index + spare];
    let bound;
    if (!scoresSchedule) {
      bound = score + remainingWishlistScore;
    } else {
      // Future courses add course value and can only add campus days. The one way the
      // schedule score can improve is by filling idle time already on the timetable, so that
      // improvement is added back optimistically.
      const futureValue = selectionMode === "compact"
        ? COMPACT_COURSE_VALUE * spare
        : remainingWishlistScore * WISHLIST_POINT_SCALE;
      bound = objectiveScore(score, selections, schedule)
        + futureValue
        + IDLE_MINUTE_PENALTY * schedule.idleMinutes;
    }

    const worst = bestResults.length >= maxResults ? bestResults[bestResults.length - 1] : null;
    if (worst !== null && bound < worst.score) return;
    // Completions only add courses, so they can never beat the current best on the
    // fewer-courses tie-break once this branch already holds as many.
    if (maxResults === 1 && worst !== null && bound === worst.score && selections.length >= worst.selections.length) return;

    const course = wishlist[index];
    const credits = creditsByCourse[index];
    for (const option of placements[index]) {
      if (counts[option.semester] + credits > limits[option.semester]) continue;
      if (clashesWithPlannedBlocks(option.blocks, plannedBlocks[option.semester])) continue;

      // A course listed under several requirements is credited to exactly one of them, so
      // which group it fills is another choice the search has to make.
      for (const chain of requirementChains[index]) {
        if (!chainHasRoom(chain, credits)) continue;

        // Take this course through this subclass, then undo it afterwards so the next
        // placement starts from the same state (the classic backtracking push/pop).
        counts[option.semester] += credits;
        plannedBlocks[option.semester].push(...option.blocks);
        const scheduleEntries = scheduleState
          ? scheduleState.addBlocks(option.semester, option.blocks)
          : null;
        creditChain(chain, credits, 1);
        selections.push({
          courseCode: course.courseCode,
          credits,
          subClassId: option.subclass.subClassId,
          semester: option.semester,
          subclass: option.subclass,
          requirementIds: chain === null ? [] : chain.map((group) => group.id),
        });

        search(index + 1, score + scores[index], counts, plannedBlocks, selections);

        selections.pop();
        creditChain(chain, credits, -1);
        if (scheduleState) scheduleState.removeBlocks(scheduleEntries);
        plannedBlocks[option.semester].length -= option.blocks.length;
        counts[option.semester] -= credits;

        // The whole wishlist fits, so no other branch can score higher.
        if (maxResults === 1 && bestResults[0]?.score === bestPossibleScore) return;
      }
    }

    // The other half of the branch: leave this course out and move on.
    search(index + 1, score, counts, plannedBlocks, selections);
  }

  // Locked choices are fixed placements: reserve their slots and time before optimizing
  // other rows, and credit them to every requirement chain that has room.
  const lockedIndices = [...lockedCourseIndices];

  function placeLocked(index, score, counts, plannedBlocks, selections) {
    visitedNodes += 1;
    if (visitedNodes > nodeLimit) { truncated = true; return; }
    if (index >= lockedIndices.length) {
      search(0, score, counts, plannedBlocks, selections);
      return;
    }

    const courseIndex = lockedIndices[index];
    const credits = creditsByCourse[courseIndex];
    const option = placements[courseIndex][0];
    if (!option) {
      if (strictFixed) {
        fixedError = "A fixed subclass is unavailable.";
        return;
      }
      placeLocked(index + 1, score, counts, plannedBlocks, selections);
      return;
    }

    const chains = requirementChains[courseIndex];
    const fittingChains = chains.filter(chain => chainHasRoom(chain, credits));
    const creditOptions = fittingChains.length > 0 ? fittingChains : strictFixed ? [] : [null];

    if (strictFixed && (
      !["1", "2"].includes(option.semester) ||
      counts[option.semester] + credits > limits[option.semester] ||
      option.blocks.length === 0 ||
      subclassConflictsWithBlockedTimes(option.subclass, blockedTimes) ||
      clashesWithPlannedBlocks(option.blocks, plannedBlocks[option.semester])
    )) {
      fixedError = "Fixed subclasses conflict, have no usable timetable, or exceed the semester limits.";
      return;
    }
    if (strictFixed && creditOptions.length === 0) {
      fixedError = "Fixed subclasses exceed the available requirement credits.";
      return;
    }

    counts[option.semester] = (counts[option.semester] ?? 0) + credits;
    plannedBlocks[option.semester]?.push(...option.blocks);
    const scheduleEntries = scheduleState
      ? scheduleState.addBlocks(option.semester, option.blocks)
      : null;
    for (const chain of creditOptions) {
      creditChain(chain, credits, 1);
      selections.push({
        courseCode: wishlist[courseIndex].courseCode,
        credits,
        subClassId: option.subclass.subClassId,
        semester: option.semester,
        subclass: option.subclass,
        requirementIds: chain === null ? [] : chain.map((group) => group.id),
      });

      placeLocked(
        index + 1,
        score + scores[courseIndex],
        counts,
        plannedBlocks,
        selections,
      );

      selections.pop();
      creditChain(chain, credits, -1);
    }
    if (scheduleState) scheduleState.removeBlocks(scheduleEntries);
    if (plannedBlocks[option.semester]) {
      plannedBlocks[option.semester].length -= option.blocks.length;
    }
    counts[option.semester] -= credits;
  }

  // An empty plan is the fallback, which is also the answer when nothing fits at all.
  placeLocked(0, 0, { "1": 0, "2": 0 }, { "1": [], "2": [] }, []);
  if (considerCorequisites && lockedIndices.length > 0 && bestResults.length === 0 && !fixedError && !truncated) {
    fixedError = "Fixed subclasses have unsatisfied corequisites.";
  }

  const results = bestResults.map((result) => ({
    selections: [...result.selections].sort(
      (left, right) => wishlistIndexByCourse.get(left.courseCode) - wishlistIndexByCourse.get(right.courseCode),
    ),
    score: result.score,
  }));
  const best = bestResults[0];
  const selections = [...(best?.selections ?? [])].sort(
    (left, right) =>
      wishlistIndexByCourse.get(left.courseCode) - wishlistIndexByCourse.get(right.courseCode),
  );
  const selectedCodes = new Set(selections.map((selection) => selection.courseCode));
  return {
    selections,
    score: best?.wishlistScore ?? 0,
    results,
    truncated,
    fixedError: bestResults.length === 0 ? fixedError : "",
    skipped: wishlist
      .filter((course) => !selectedCodes.has(course.courseCode))
      .map((course) => course.courseCode),
  };
}

export default selectCoursesForPlan;
