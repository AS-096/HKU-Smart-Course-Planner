import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Timetable from "./components/Timetable";
import FloatingTimetablePreview from "./components/FloatingTimetablePreview";
import Navbar from "./components/Navbar";
import PickerPanel from "./components/PickerPanel";
import PickerWizard from "./components/PickerWizard";
import ManualRequirements from "./components/ManualRequirements";
import staticCatalog from "./data/courses.json";
import subclassesToTimetableCourses from "./utils/subclassesToTimetableCourses";
import { addAuditCourses } from "./utils/auditSelections";
import { withRequirementOptions } from "./utils/requirementCredits";
import { mergeTimetable, parseTimetableFile, reconcileSubclasses } from "./utils/timetableImport";
import { readTimetable, writeTimetable, clearTimetable } from "./utils/timetableStorage";
import { selectCoursesForPlan } from "./utils/smartSelect";
import { defaultSchoolDates, readSchoolDates, writeSchoolDates } from "./utils/schoolDates";
import {
  emptyPlannerState,
  readPlannerState,
  writePlannerState,
  readBlockedTimes,
  writeBlockedTimes,
} from "./utils/plannerStorage";
import {
  hasOverlappingBlockedTimes,
  isValidBlockedTime,
  blockedTimesOverlap,
  subclassConflictsWithBlockedTimes,
} from "./utils/timeBlocking";

function loadPlannerState() {
  try {
    return { ...readPlannerState(window.localStorage), error: "" };
  } catch (error) {
    console.error("Failed to load course selections:", error);
    return {
      ...emptyPlannerState(),
      error: "Saved course selections could not be loaded. Make a selection to replace them.",
    };
  }
}

function loadSchoolDates() {
  try {
    return { dates: readSchoolDates(window.localStorage), error: "" };
  } catch (error) {
    console.error("Failed to load school dates:", error);
    return { dates: defaultSchoolDates(), error: "Saved school dates could not be loaded. Save valid school dates before exporting a calendar." };
  }
}

function App() {
  const [initialPlannerState] = useState(loadPlannerState);
  const [schoolDatesState, setSchoolDatesState] = useState(loadSchoolDates);
  // Every chosen course lives here with an `inPlan` flag; only planned courses reach the timetable.
  const [courseChoices, setCourseChoices] = useState(initialPlannerState.courseChoices);
  const courseChoicesRef = useRef(courseChoices);
  courseChoicesRef.current = courseChoices;
  const [selectedSubclasses, setSelectedSubclasses] = useState(initialPlannerState.selectedSubclasses);
  const [lockedCourseCodes, setLockedCourseCodes] = useState(
    () => new Set(initialPlannerState.lockedCourseCodes),
  );
  // Courses the audit marks as finished (or in progress) satisfy prerequisites up front.
  const [completedCourseCodes, setCompletedCourseCodes] = useState(
    initialPlannerState.completedCourseCodes,
  );
  const [manualRequirements, setManualRequirements] = useState(initialPlannerState.manualRequirements);
  const [auditRequirements, setAuditRequirements] = useState(initialPlannerState.auditRequirements);
  // Hovering a subclass shows its sessions on the timetable without adding them to the plan.
  const [previewSubclass, setPreviewSubclass] = useState(null);
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);
  const [alwaysShowMobilePreview, setAlwaysShowMobilePreview] = useState(false);
  const [mobilePreviewPosition, setMobilePreviewPosition] = useState(null);
  const [mobilePreviewSize, setMobilePreviewSize] = useState(null);
  // Choosing a subclass is enough to enter the plan unless the wishlist option is switched off.
  const [autoAddToPlan, setAutoAddToPlan] = useState(initialPlannerState.autoAddToPlan);
  const [plannerStorageError, setPlannerStorageError] = useState(initialPlannerState.error);
  const initialPlannerSelection = useRef({
    courseChoices,
    selectedSubclasses,
    lockedCourseCodes,
    autoAddToPlan,
    completedCourseCodes,
    manualRequirements,
    auditRequirements,
  });
  const [semester, setSemester] = useState("1");
  const [blockedTimes, setBlockedTimes] = useState([]);
  const [blockedTimesReady, setBlockedTimesReady] = useState(false);
  const [blockedTimesError, setBlockedTimesError] = useState("");
  const [blockedTimesNotice, setBlockedTimesNotice] = useState("");
  const [timetable, setTimetable] = useState(null);
  const merged = useMemo(() => mergeTimetable(staticCatalog, timetable), [timetable]);
  const courseCatalog = merged.courses;
  const subclasses = merged.subclasses;
  const [subclassesStatus, setSubclassesStatus] = useState("loading");
  const [subclassesError, setSubclassesError] = useState("");
  const [timetableNotice, setTimetableNotice] = useState("");
  const selectedSubclassesRef = useRef(selectedSubclasses);
  selectedSubclassesRef.current = selectedSubclasses;
  const lockedCourseCodesRef = useRef(lockedCourseCodes);
  lockedCourseCodesRef.current = lockedCourseCodes;

  const handleSchoolDatesSave = useCallback((dates) => {
    try {
      writeSchoolDates(window.localStorage, dates);
      setSchoolDatesState({ dates, error: "" });
      return true;
    } catch (error) {
      console.error("Failed to save school dates:", error);
      setSchoolDatesState((current) => ({ ...current, error: "School dates could not be saved in this browser." }));
      return false;
    }
  }, []);

  useEffect(() => {
    try {
      const normalized = readBlockedTimes(window.localStorage);
      if (normalized !== null) {
        setBlockedTimes(normalized.blockedTimes);
        if (normalized.migratedCount > 0) {
          setBlockedTimesNotice(
            "Saved blocking times were assigned to Semester 1. You can edit each block to move it to Semester 2.",
          );
        } else if (normalized.removedCount > 0) {
          setBlockedTimesNotice(
            "Older settings included weekend or overlapping blocks. Unsupported blocks were removed.",
          );
        }
      }
    } catch (error) {
      console.error("Failed to load unavailable times:", error);
      setBlockedTimesError("Saved unavailable times could not be loaded. Add or remove a block to replace them.");
    } finally {
      setBlockedTimesReady(true);
    }
  }, []);

  useEffect(() => {
    if (!blockedTimesReady || blockedTimesError) return;

    try {
      writeBlockedTimes(window.localStorage, blockedTimes);
    } catch (error) {
      console.error("Failed to save unavailable times:", error);
      setBlockedTimesError("Unavailable times could not be saved in this browser.");
    }
  }, [blockedTimes, blockedTimesError, blockedTimesReady]);

  useEffect(() => {
    const initial = initialPlannerSelection.current;
    if (
      initialPlannerState.error &&
      courseChoices === initial.courseChoices &&
      selectedSubclasses === initial.selectedSubclasses &&
      lockedCourseCodes === initial.lockedCourseCodes &&
      autoAddToPlan === initial.autoAddToPlan &&
      completedCourseCodes === initial.completedCourseCodes &&
      manualRequirements === initial.manualRequirements &&
      auditRequirements === initial.auditRequirements
    ) return;
    if (subclassesStatus !== "ready") return;

    try {
      writePlannerState(window.localStorage, {
        courseChoices,
        selectedSubclasses,
        lockedCourseCodes,
        autoAddToPlan,
        completedCourseCodes,
        manualRequirements,
        auditRequirements,
      });
      setPlannerStorageError("");
    } catch (error) {
      console.error("Failed to save course selections:", error);
      setPlannerStorageError("Course selections could not be saved in this browser.");
    }
  }, [
    autoAddToPlan,
    auditRequirements,
    completedCourseCodes,
    courseChoices,
    initialPlannerState.error,
    lockedCourseCodes,
    manualRequirements,
    selectedSubclasses,
    subclassesStatus,
  ]);

  const applyTimetable = useCallback((nextTimetable) => {
    const next = mergeTimetable(staticCatalog, nextTimetable);
    const reconciled = reconcileSubclasses(selectedSubclassesRef.current, next.subclasses);
    const codes = new Set(reconciled.map((subclass) => subclass.courseCode));
    const dropped = selectedSubclassesRef.current.length - reconciled.length;
    const catalogByCode = new Map(next.courses.map((course) => [course.courseCode, course]));
    setTimetable(nextTimetable);
    setSelectedSubclasses(reconciled);
    setLockedCourseCodes(new Set([...lockedCourseCodesRef.current].filter((code) => codes.has(code))));
    setCourseChoices((choices) => choices.map((choice) => {
      const course = catalogByCode.get(choice.courseCode);
      return { ...choice, ...(course ? { ...course, isKnownCourse: true } : { isKnownCourse: false, offeredSemesters: [], availabilityKnown: Boolean(nextTimetable) }),
        inPlan: choice.inPlan && codes.has(choice.courseCode) };
    }));
    setPreviewSubclass(null);
    setTimetableNotice(dropped ? `${dropped} saved subclass selection(s) no longer match the timetable; their courses remain on your wishlist.` : "");
  }, []);

  useEffect(() => {
    let active = true;
    readTimetable().then((saved) => {
      if (!active) return;
      if (saved && (!Array.isArray(saved.subclasses) || !saved.titles || !saved.year)) {
        throw new Error("The saved timetable is invalid.");
      }
      if (saved) {
        applyTimetable(saved);
      } else {
        const catalogByCode = new Map(mergeTimetable(staticCatalog, null).courses.map((course) => [course.courseCode, course]));
        setCourseChoices((choices) => choices.length ? choices.map((choice) => ({
          ...choice, ...(catalogByCode.get(choice.courseCode) || { availabilityKnown: false }),
        })) : choices);
        if (selectedSubclassesRef.current.length) {
          setTimetableNotice("Saved subclass selections are hidden until you import a timetable, when they will be matched again.");
        }
      }
      setSubclassesStatus("ready");
    }).catch((error) => {
      if (!active) return;
      console.error("Failed to load saved timetable:", error);
      setSubclassesError("Saved timetable could not be loaded. Import a timetable to replace it.");
      setSubclassesStatus("ready");
    });
    return () => { active = false; };
  }, [applyTimetable]);

  const handleTimetableImport = useCallback(async (file) => {
    try {
      const imported = await parseTimetableFile(file);
      await writeTimetable(imported);
      applyTimetable(imported);
      setSubclassesStatus("ready");
      setSubclassesError("");
    } catch (error) {
      console.error("Failed to import timetable:", error);
      setSubclassesError(`Timetable import failed: ${error.message || "Unable to read the workbook."}`);
    }
  }, [applyTimetable]);

  const handleTimetableClear = useCallback(async () => {
    try {
      await clearTimetable();
      applyTimetable(null);
      setSubclassesStatus("ready");
      setSubclassesError("");
    } catch (error) {
      console.error("Failed to remove timetable:", error);
      setSubclassesError("The saved timetable could not be removed.");
    }
  }, [applyTimetable]);

  const handleBlockedTimesChange = useCallback((nextBlockedTimes) => {
    if (!Array.isArray(nextBlockedTimes) || !nextBlockedTimes.every(isValidBlockedTime)) {
      setBlockedTimesError("Unavailable times must use a valid day and an end time after the start time.");
      return;
    }
    if (hasOverlappingBlockedTimes(nextBlockedTimes)) {
      setBlockedTimesError("Unavailable times on the same day cannot overlap.");
      return;
    }
    setBlockedTimes(nextBlockedTimes);
    setBlockedTimesError("");
    setBlockedTimesNotice("");
  }, []);

  const handleBlockedTimeSave = useCallback((blockedTime, editIndex) => {
    const nextBlockedTimes = [...blockedTimes];
    if (editIndex === null) {
      nextBlockedTimes.push(blockedTime);
    } else {
      nextBlockedTimes[editIndex] = blockedTime;
    }
    const savedIndex = editIndex === null ? nextBlockedTimes.length - 1 : editIndex;

    if (!nextBlockedTimes.every(isValidBlockedTime)) {
      setBlockedTimesError("Unavailable times must use a valid day and an end time after the start time.");
      return false;
    }
    if (
      nextBlockedTimes.some(
        (item, index) =>
          index !== savedIndex && blockedTimesOverlap(item, blockedTime),
      )
    ) {
      setBlockedTimesError("Unavailable times on the same day cannot overlap.");
      return false;
    }

    setBlockedTimes(nextBlockedTimes);
    setBlockedTimesError("");
    setBlockedTimesNotice("");
    return true;
  }, [blockedTimes]);

  const handleBlockedTimeRemove = useCallback((index) => {
    handleBlockedTimesChange(blockedTimes.filter((_item, itemIndex) => itemIndex !== index));
  }, [blockedTimes, handleBlockedTimesChange]);

  const plannedCourseCodes = useMemo(
    () => courseChoices.filter((course) => course.inPlan).map((course) => course.courseCode),
    [courseChoices],
  );
  // Course checkboxes stay ticked once a course is wishlisted and after it moves into the plan.
  const activeCourseCodes = useMemo(
    () => courseChoices.map((course) => course.courseCode),
    [courseChoices],
  );

  const handleSemesterChange = useCallback((nextSemester, keepPreviewOpen = false) => {
    if (nextSemester === semester) {
      return;
    }

    setPreviewSubclass(null);
    if (!keepPreviewOpen) setMobilePreviewOpen(false);
    setSemester(nextSemester);
  }, [semester]);

  const dropSubclassesFor = useCallback((courseCodes) => {
    const dropped = new Set(courseCodes);
    setSelectedSubclasses((subclasses) =>
      subclasses.filter((subclass) => !dropped.has(subclass.courseCode)),
    );
  }, []);

  // A picker checkbox means "chosen": the first tick wishlists the course, unticking removes
  // the course entirely, along with any subclasses already picked for it.
  const handleCourseToggle = useCallback((course) => {
    if (activeCourseCodes.includes(course.courseCode)) {
      setCourseChoices((choices) =>
        choices.filter((choice) => choice.courseCode !== course.courseCode),
      );
      setLockedCourseCodes((locked) => {
        const next = new Set(locked);
        next.delete(course.courseCode);
        return next;
      });
      dropSubclassesFor([course.courseCode]);
      return;
    }

    setCourseChoices((choices) => [...choices, ...withRequirementOptions(
      [{ ...course, inPlan: false }], auditRequirements, [],
    )]);
  }, [activeCourseCodes, auditRequirements, dropSubclassesFor]);

  // Dragging a wishlist row moves that course in front of or behind the row it was dropped on.
  const handleCourseReorder = useCallback((courseCode, targetCourseCode, position = "after") => {
    if (courseCode === targetCourseCode) return;

    setCourseChoices((choices) => {
      const fromIndex = choices.findIndex((choice) => choice.courseCode === courseCode);
      if (fromIndex === -1) return choices;
      if (!choices.some((choice) => choice.courseCode === targetCourseCode)) return choices;

      const next = [...choices];
      const [moved] = next.splice(fromIndex, 1);
      // The target index is looked up again because removing the course shifted it.
      const targetIndex = next.findIndex((choice) => choice.courseCode === targetCourseCode);
      next.splice(position === "before" ? targetIndex : targetIndex + 1, 0, moved);
      return next;
    });
  }, []);

  // Smart select preserves locked subclasses as fixed placements and fills the remaining
  // room using the chosen mode; other courses that miss out leave the plan.
  const handleSmartSelect = useCallback(({
    semester1Limit,
    semester2Limit,
    considerPrerequisites = false,
    mode = "priority",
  }) => {
    const { selections } = selectCoursesForPlan({
      courses: withRequirementOptions(courseChoices, auditRequirements, manualRequirements),
      subclasses,
      blockedTimes,
      auditRequirements,
      lockedSubclasses: selectedSubclasses.filter((subclass) =>
        lockedCourseCodes.has(subclass.courseCode),
      ),
      semester1Limit,
      semester2Limit,
      considerPrerequisites,
      completedCourses: completedCourseCodes,
      mode,
    });

    const chosenByCourse = new Map(
      selections
        .filter((selection) => !lockedCourseCodes.has(selection.courseCode))
        .map((selection) => [selection.courseCode, selection.subclass]),
    );
    const selectedCourseCodes = new Set(
      selections.map((selection) => selection.courseCode),
    );

    setSelectedSubclasses((current) => [
      ...current.filter(
        (subclass) =>
          lockedCourseCodes.has(subclass.courseCode) ||
          !chosenByCourse.has(subclass.courseCode),
      ),
      ...chosenByCourse.values(),
    ]);
    setCourseChoices((choices) =>
      choices.map((choice) => ({
        ...choice,
        inPlan: selectedCourseCodes.has(choice.courseCode),
      })),
    );
    setPreviewSubclass(null);

    return { selectedCount: selections.length, wishlistCount: courseChoices.length };
  }, [
    blockedTimes,
    completedCourseCodes,
    courseChoices,
    lockedCourseCodes,
    manualRequirements,
    selectedSubclasses,
    subclasses,
  ]);

  const handleClearCourses = useCallback(() => {
    setCourseChoices([]);
    setSelectedSubclasses([]);
    setLockedCourseCodes(new Set());
    setPreviewSubclass(null);
  }, []);

  const handleCourseLockToggle = useCallback((courseCode) => {
    const choice = courseChoices.find((course) => course.courseCode === courseCode);
    if (!choice?.inPlan && !lockedCourseCodes.has(courseCode)) return;
    if (!selectedSubclasses.some((subclass) => subclass.courseCode === courseCode)) return;

    setLockedCourseCodes((locked) => {
      const next = new Set(locked);
      if (next.has(courseCode)) next.delete(courseCode);
      else next.add(courseCode);
      return next;
    });
  }, [courseChoices, lockedCourseCodes, selectedSubclasses]);

  // Picking a subclass can replace or clear the one a planned course depends on, so any course
  // left without a subclass falls back out of the plan.
  const handleSubclassSelectionChange = useCallback((nextSubclasses) => {
    const previousByCourse = new Map(
      selectedSubclasses.map((subclass) => [subclass.courseCode, subclass.subClassId]),
    );
    // Only the course whose subclass was just picked joins the plan on its own; a course the
    // user parked by hand stays parked until they touch it again.
    const changedCourses = new Set(
      nextSubclasses
        .filter((subclass) => previousByCourse.get(subclass.courseCode) !== subclass.subClassId)
        .map((subclass) => subclass.courseCode),
    );

    setSelectedSubclasses(nextSubclasses);

    const coursesWithSubclass = new Set(nextSubclasses.map((subclass) => subclass.courseCode));
    setLockedCourseCodes((locked) =>
      new Set([...locked].filter((courseCode) => coursesWithSubclass.has(courseCode))),
    );
    setCourseChoices((choices) =>
      choices.map((course) => {
        if (!coursesWithSubclass.has(course.courseCode)) {
          return course.inPlan ? { ...course, inPlan: false } : course;
        }

        return autoAddToPlan &&
          changedCourses.has(course.courseCode) &&
          !course.inPlan
          ? { ...course, inPlan: true }
          : course;
      }),
    );
  }, [autoAddToPlan, selectedSubclasses]);

  // Switching the option on pulls in every wishlisted course that already has a subclass.
  const handleAutoAddToPlanChange = useCallback((nextEnabled) => {
    setAutoAddToPlan(nextEnabled);
    if (!nextEnabled) return;

    const coursesWithSubclass = new Set(selectedSubclasses.map((subclass) => subclass.courseCode));
    setCourseChoices((choices) =>
      choices.map((course) =>
        coursesWithSubclass.has(course.courseCode) &&
        !course.inPlan
          ? { ...course, inPlan: true }
          : course,
      ),
    );
  }, [selectedSubclasses]);

  // A wishlist checkbox means "in plan": ticking commits the course to the timetable, which
  // is only possible once a subclass has been picked for it.
  const handlePlanToggle = useCallback((courseCode) => {
    const choice = courseChoices.find((course) => course.courseCode === courseCode);
    if (!choice) return;

    const hasSubclass = selectedSubclasses.some((subclass) => subclass.courseCode === courseCode);
    const nextInPlan = choice.inPlan ? false : hasSubclass;
    if (nextInPlan === choice.inPlan) return;

    if (!nextInPlan) {
      setLockedCourseCodes((locked) => {
        if (!locked.has(courseCode)) return locked;
        const next = new Set(locked);
        next.delete(courseCode);
        return next;
      });
    }

    setCourseChoices((choices) =>
      choices.map((course) =>
        course.courseCode === courseCode ? { ...course, inPlan: nextInPlan } : course,
      ),
    );
  }, [courseChoices, selectedSubclasses]);
  const handleAuditData = useCallback(async (auditResult) => {
    const requiredCodes = auditResult.selectedCourseCodes || [];
    const requiredSet = new Set(requiredCodes);
    const catalog = courseCatalog;
    setAuditRequirements(auditResult.requirements);
    // Completed and in-progress courses both finish before the planned year, so either can
    // satisfy a prerequisite.
    setCompletedCourseCodes([
      ...new Set(
        (Array.isArray(auditResult.courses) ? auditResult.courses : [])
          .map((course) => course?.courseCode)
          .filter((courseCode) => typeof courseCode === "string"),
      ),
    ]);
    const removedCodes = courseChoicesRef.current
      .filter((choice) => choice.fromAudit && !requiredSet.has(choice.courseCode) &&
        !manualRequirements.some((group) => group.courses.includes(choice.courseCode)))
      .map((choice) => choice.courseCode);
    if (removedCodes.length > 0) {
      const removed = new Set(removedCodes);
      dropSubclassesFor(removedCodes);
      setLockedCourseCodes((locked) => new Set([...locked].filter((code) => !removed.has(code))));
    }
    const removed = new Set(removedCodes);
    setCourseChoices((choices) => withRequirementOptions(addAuditCourses(
      choices.filter((choice) => !removed.has(choice.courseCode)),
      requiredCodes, catalog, auditResult.requirements,
    ), auditResult.requirements, []));
  }, [courseCatalog, dropSubclassesFor, manualRequirements]);

  const handleAuditCoursesChange = useCallback((courseCodes, selected, requirements) => {
    if (selected) {
      setCourseChoices((choices) =>
        withRequirementOptions(addAuditCourses(choices, courseCodes, courseCatalog, requirements), requirements, []),
      );
      return;
    }

    const removed = new Set(courseCodes);
    setCourseChoices((choices) => choices.filter((choice) => !removed.has(choice.courseCode)));
    setLockedCourseCodes((locked) => new Set([...locked].filter((code) => !removed.has(code))));
    dropSubclassesFor(courseCodes);
  }, [courseCatalog, dropSubclassesFor]);

  const handleManualCoursesChange = useCallback((courseCodes, selected) => {
    if (!selected) {
      const removed = new Set(courseCodes);
      setCourseChoices((choices) => choices.filter((choice) => !removed.has(choice.courseCode)));
      setLockedCourseCodes((locked) => new Set([...locked].filter((code) => !removed.has(code))));
      dropSubclassesFor(courseCodes);
      return;
    }
    const catalogByCode = new Map(courseCatalog.map((course) => [course.courseCode, course]));
    setCourseChoices((choices) => {
      const existing = new Set(choices.map((choice) => choice.courseCode));
      const additions = [...new Set(courseCodes)].filter((code) => !existing.has(code) && catalogByCode.has(code))
        .map((code) => ({ ...catalogByCode.get(code), inPlan: false }));
      return [...choices, ...withRequirementOptions(additions, auditRequirements, [])];
    });
  }, [auditRequirements, courseCatalog, dropSubclassesFor]);

  const handleManualSave = useCallback((group) => {
    const id = group.id || `manual-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const previous = manualRequirements.find((existing) => existing.id === id);
    setManualRequirements((groups) => {
      const replacement = { ...group, id, subrequirements: [] };
      return groups.some((existing) => existing.id === id)
        ? groups.map((existing) => existing.id === id ? replacement : existing)
        : [...groups, replacement];
    });
    handleManualCoursesChange(group.courses.filter((code) => !previous?.courses.includes(code)), true);
  }, [handleManualCoursesChange, manualRequirements]);

  // Only planned courses reach the timetable, each through its chosen subclass.
  const plannedSubclasses = useMemo(() => {
    if (!timetable || subclassesStatus !== "ready") return [];
    const plannedCodes = new Set(plannedCourseCodes);
    return selectedSubclasses.filter((subclass) =>
      plannedCodes.has(subclass.courseCode),
    );
  }, [plannedCourseCodes, selectedSubclasses, subclassesStatus, timetable]);
  const timetableSemester = String(previewSubclass?.semester ?? semester);
  const timetableSubclasses = useMemo(
    () =>
      plannedSubclasses.filter(
        (subclass) => String(subclass.semester) === timetableSemester,
      ),
    [plannedSubclasses, timetableSemester],
  );
  const courses = useMemo(
    () => subclassesToTimetableCourses(timetableSubclasses),
    [timetableSubclasses],
  );

  const previewCourses = useMemo(
    () => previewSubclass ? subclassesToTimetableCourses([previewSubclass]) : [],
    [previewSubclass],
  );
  const collisionCourses = useMemo(
    () =>
      subclassesToTimetableCourses(
        (timetable ? selectedSubclasses : []).filter(
          (subclass) => String(subclass.semester) === timetableSemester,
        ),
      ),
    [selectedSubclasses, timetable, timetableSemester],
  );
  const blockedCourseCodes = useMemo(
    () =>
      new Set(
        (timetable ? selectedSubclasses : [])
          .filter((subclass) => String(subclass.semester) === timetableSemester)
          .filter((subclass) => subclassConflictsWithBlockedTimes(subclass, blockedTimes))
          .map((subclass) => subclass.courseCode),
      ),
    [blockedTimes, selectedSubclasses, timetable, timetableSemester],
  );
  const timetableBlockedTimes = useMemo(
    () =>
      blockedTimes
        .map((blockedTime, index) => ({ ...blockedTime, index }))
        .filter((blockedTime) => String(blockedTime.semester) === timetableSemester),
    [blockedTimes, timetableSemester],
  );

  return (
    <>
      <Navbar semester={semester} onSemesterChange={handleSemesterChange} />
      <main className="app-shell" id="top">
        {timetableNotice && <p role="status">{timetableNotice}</p>}
        {plannerStorageError && (
          <p className="picker-error planner-storage-error" role="alert">
            {plannerStorageError}
          </p>
        )}
        <div className="schedule-layout">
          <div className="picker-column">
            <PickerPanel
              semester={timetableSemester}
              subclasses={subclasses}
              subclassesStatus={subclassesStatus}
              subclassesError={subclassesError}
              courses={courseCatalog}
              timetableReady={Boolean(timetable) && subclassesStatus === "ready"}
              timetable={timetable}
              timetableSummary={merged}
              onTimetableImport={handleTimetableImport}
              onTimetableClear={handleTimetableClear}
              schoolDates={schoolDatesState.dates}
              schoolDatesError={schoolDatesState.error}
              onSchoolDatesSave={handleSchoolDatesSave}
              blockedTimes={blockedTimes}
              activeCourseCodes={activeCourseCodes}
              wishlistCourses={timetable ? courseChoices : courseChoices.map((course) => ({ ...course, inPlan: false }))}
              selectedSubclasses={timetable ? selectedSubclasses : []}
              lockedCourseCodes={lockedCourseCodes}
              blockedCourseCodes={blockedCourseCodes}
              autoAddToPlan={autoAddToPlan}
              onAutoAddToPlanChange={handleAutoAddToPlanChange}
              onCourseToggle={handleCourseToggle}
              onClearCourses={handleClearCourses}
              onPlanToggle={handlePlanToggle}
              onCourseLockToggle={handleCourseLockToggle}
              onCourseReorder={handleCourseReorder}
              onSmartSelect={handleSmartSelect}
              activePreview={previewSubclass}
              onSubclassPreviewChange={setPreviewSubclass}
              onPinnedPreviewChange={setMobilePreviewOpen}
              onSubclassSelectionChange={handleSubclassSelectionChange}
            />
          </div>
          <Timetable
            courses={courses}
            previewCourses={previewCourses}
            collisionCourses={collisionCourses}
            blockedTimes={timetableBlockedTimes}
            blockedTimesError={blockedTimesError}
            blockedTimesNotice={blockedTimesNotice}
            onBlockedTimeSave={handleBlockedTimeSave}
            onBlockedTimeRemove={handleBlockedTimeRemove}
            semester={timetableSemester}
            schoolDates={schoolDatesState.error ? null : schoolDatesState.dates}
          />
        </div>
        {(mobilePreviewOpen || alwaysShowMobilePreview) && (
          <FloatingTimetablePreview
            subclass={previewSubclass}
            activeSemester={semester}
            onSemesterToggle={() =>
              handleSemesterChange(semester === "1" ? "2" : "1", true)}
            position={mobilePreviewPosition}
            onPositionChange={setMobilePreviewPosition}
            size={mobilePreviewSize}
            onSizeChange={setMobilePreviewSize}
            blockedTimesError={blockedTimesError}
            blockedTimesNotice={blockedTimesNotice}
            onBlockedTimeSave={handleBlockedTimeSave}
            onBlockedTimeRemove={handleBlockedTimeRemove}
            courses={courses}
            previewCourses={previewCourses}
            collisionCourses={collisionCourses}
            blockedTimes={timetableBlockedTimes}
            semester={timetableSemester}
            onClose={() => {
              setMobilePreviewOpen(false);
              setAlwaysShowMobilePreview(false);
              setPreviewSubclass(null);
            }}
          />
        )}
        <button
          type="button"
          className="picker-icon-toggle floating-timetable-toggle"
          aria-label="Keep timetable visible"
          aria-pressed={alwaysShowMobilePreview}
          title={alwaysShowMobilePreview ? "Stop keeping the timetable visible" : "Keep the timetable visible"}
          onClick={() => setAlwaysShowMobilePreview((visible) => !visible)}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2.5" y="7.5" width="9.5" height="12" rx="1.5" />
            <path d="M2.5 11h9.5M5 5.5v4M9.5 5.5v4" />
            <circle cx="5.2" cy="13.8" r="0.55" fill="currentColor" stroke="none" />
            <circle cx="9.2" cy="13.8" r="0.55" fill="currentColor" stroke="none" />
            <path d="M14.3 10.5V5.8a1.3 1.3 0 0 1 1.3-1.3h4.6a1.3 1.3 0 0 1 1.3 1.3v4.6" />
            <path d="m13.5 20 7-7m-4.2 0h4.2v4.2" stroke="var(--floating-timetable-toggle-background)" strokeWidth="4" />
            <path d="m13.5 20 7-7m-4.2 0h4.2v4.2" />
          </svg>
        </button>
        <PickerWizard
          onAuditData={handleAuditData}
          onAuditCoursesChange={handleAuditCoursesChange}
          activeCourseCodes={activeCourseCodes}
          courseCatalog={courseCatalog}
        />
        <ManualRequirements groups={manualRequirements} courses={courseCatalog}
          activeCourseCodes={activeCourseCodes} onCoursesChange={handleManualCoursesChange}
          onSave={handleManualSave}
          onDelete={(id) => setManualRequirements((groups) => groups.filter((group) => group.id !== id))} />
      </main>
      <footer className="site-footer">
        <a
          className="site-footer-link"
          href="https://github.com/AS-096/HKU-Smart-Course-Planner"
          target="_blank"
          rel="noopener noreferrer"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
          </svg>
          <span>GitHub</span>
        </a>
      </footer>
    </>
  );
}

export default App;
