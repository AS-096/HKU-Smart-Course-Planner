import { memo, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import CoursePicker from "./CoursePicker";
import CourseWishlist from "./CourseWishlist";
import SmartSelect from "./SmartSelect";
import SubclassPicker from "./SubclassPicker";
import TimetableImport from "./TimetableImport";
import SchoolDatesSettings from "./SchoolDatesSettings";

const TABS = [
  { key: "settings", id: "picker-tab-settings", panelId: "picker-panel-settings", label: "Settings" },
  { key: "courses", id: "picker-tab-courses", panelId: "picker-panel-courses", label: "Courses" },
  { key: "subclasses", id: "picker-tab-subclasses", panelId: "picker-panel-subclasses", label: "Subclasses" },
  { key: "wishlist", id: "picker-tab-wishlist", panelId: "picker-panel-wishlist", label: "Wishlist" },
];

function PickerPanel({
  semester,
  subclasses,
  subclassesStatus,
  subclassesError,
  courses,
  timetableReady,
  timetable,
  timetableSummary,
  onTimetableImport,
  onTimetableClear,
  schoolDates,
  schoolDatesError,
  onSchoolDatesSave,
  blockedTimes,
  blockedCourseCodes,
  activeCourseCodes,
  wishlistCourses,
  selectedSubclasses,
  lockedCourseCodes,
  autoAddToPlan,
  onAutoAddToPlanChange,
  onCourseToggle,
  onClearCourses,
  onPlanToggle,
  onCourseLockToggle,
  onCourseReorder,
  onSmartSelect,
  activePreview,
  onSubclassPreviewChange,
  onPinnedPreviewChange,
  onSubclassSelectionChange,
}) {
  const [chosenTab, setChosenTab] = useState(null);
  const activeTab = chosenTab ?? (timetable ? "courses" : "settings");
  const [subclassFocusRequest, setSubclassFocusRequest] = useState(null);
  const [expandedWishlistPanel, setExpandedWishlistPanel] = useState("wishlist");
  const [expandedSettingsPanel, setExpandedSettingsPanel] = useState("timetable");
  const [isCompactLayout, setIsCompactLayout] = useState(
    () => window.matchMedia("(max-width: 760px), (max-height: 700px)").matches,
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 760px), (max-height: 700px)");
    const updateIsCompactLayout = (event) => setIsCompactLayout(event.matches);

    mediaQuery.addEventListener("change", updateIsCompactLayout);
    return () => mediaQuery.removeEventListener("change", updateIsCompactLayout);
  }, []);

  useEffect(() => {
    if (subclassesStatus !== "loading") {
      setChosenTab((current) => current ?? (timetable ? "courses" : "settings"));
    }
  }, [subclassesStatus, timetable]);

  function toggleWishlistPanel(panel) {
    if (isCompactLayout) {
      setExpandedWishlistPanel((expanded) =>
        expanded === panel
          ? panel === "wishlist" ? "smart-select" : "wishlist"
          : panel,
      );
    }
  }

  const isWishlistExpanded = !isCompactLayout || expandedWishlistPanel === "wishlist";
  const isSmartSelectExpanded = !isCompactLayout || expandedWishlistPanel === "smart-select";

  function selectTab(tabKey) {
    function updateTab() {
      setChosenTab(tabKey);
      // Subclass previews belong to the panel they were started from.
      onSubclassPreviewChange(null);
      onPinnedPreviewChange(false);
    }

    if (
      typeof document.startViewTransition !== "function" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      updateTab();
      return;
    }

    const transition = document.startViewTransition(() => {
      flushSync(updateTab);
    });
    transition.ready.catch((error) => {
      if (error.name !== "AbortError") console.error("Picker panel transition failed:", error);
    });
  }

  // Wishlist rows jump here with the requested course so its subclasses are the only ones listed.
  function handleShowSubclasses(courseCode) {
    setSubclassFocusRequest({ courseCode });
    selectTab("subclasses");
  }

  function handleTabKeyDown(event) {
    const tabButtons = Array.from(event.currentTarget.querySelectorAll('[role="tab"]'));
    const currentIndex = tabButtons.indexOf(event.target);
    let nextIndex;

    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabButtons.length;
    else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + tabButtons.length) % tabButtons.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = tabButtons.length - 1;
    else return;

    event.preventDefault();
    selectTab(TABS[nextIndex].key);
    tabButtons[nextIndex].focus();
  }

  return (
    <>
      <div
        className={`picker-tabs picker-tabs-${activeTab}`}
        role="tablist"
        aria-label="Course planning tools"
        onKeyDown={handleTabKeyDown}
      >
        {TABS.map((tab) => (
          <button
            key={tab.key}
            id={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            aria-controls={tab.panelId}
            aria-label={tab.key === "settings" ? tab.label : undefined}
            title={tab.key === "settings" ? tab.label : undefined}
            className={tab.key === "settings" ? "picker-tab-settings" : undefined}
            tabIndex={activeTab === tab.key ? 0 : -1}
            onClick={() => selectTab(tab.key)}
          >
            {tab.key === "settings" ? (
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 7h4m4 0h8M4 17h8m4 0h4" />
                <circle cx="10" cy="7" r="2" />
                <circle cx="14" cy="17" r="2" />
              </svg>
            ) : tab.label}
          </button>
        ))}
      </div>

      <div
        id="picker-panel-courses"
        className="picker-panel picker-workspace"
        role="tabpanel"
        aria-labelledby="picker-tab-courses"
        hidden={activeTab !== "courses"}
        tabIndex={0}
      >
        <CoursePicker
          semester={semester}
          isActive={activeTab === "courses"}
          activeCourseCodes={activeCourseCodes}
          onCourseToggle={onCourseToggle}
          onClearCourses={onClearCourses}
          courses={courses}
          status={subclassesStatus}
          error={subclassesError}
          timetableReady={timetableReady}
          onOpenSettings={() => selectTab("settings")}
        />
      </div>

      <div
        id="picker-panel-settings"
        className="picker-panel picker-settings-panel"
        role="tabpanel"
        aria-labelledby="picker-tab-settings"
        hidden={activeTab !== "settings"}
        tabIndex={0}
      >
        <TimetableImport timetable={timetable} summary={timetableSummary}
          busy={subclassesStatus === "loading"} onImport={onTimetableImport}
          onClear={onTimetableClear} error={subclassesError}
          isExpanded={expandedSettingsPanel === "timetable"}
          onToggleExpanded={() => setExpandedSettingsPanel(
            (panel) => panel === "timetable" ? "school-dates" : "timetable",
          )} />
        <SchoolDatesSettings dates={schoolDates} storageError={schoolDatesError} onSave={onSchoolDatesSave}
          isExpanded={expandedSettingsPanel === "school-dates"}
          onToggleExpanded={() => setExpandedSettingsPanel(
            (panel) => panel === "school-dates" ? "timetable" : "school-dates",
          )} />
      </div>

      <div
        id="picker-panel-subclasses"
        className="picker-panel picker-workspace"
        role="tabpanel"
        aria-labelledby="picker-tab-subclasses"
        hidden={activeTab !== "subclasses"}
        tabIndex={0}
      >
        <SubclassPicker
          semester={semester}
          subclasses={subclasses}
          subclassesStatus={subclassesStatus}
          subclassesError={subclassesError}
          blockedTimes={blockedTimes}
          isActive={activeTab === "subclasses"}
          pickedCourseCodes={activeCourseCodes}
          selectedSubclasses={selectedSubclasses}
          focusRequest={subclassFocusRequest}
          activePreview={activePreview}
          onPreviewChange={onSubclassPreviewChange}
          onPinnedPreviewChange={onPinnedPreviewChange}
          onSelectionChange={onSubclassSelectionChange}
        />
      </div>

      <div
        id="picker-panel-wishlist"
        className="picker-panel picker-wishlist-panel"
        role="tabpanel"
        aria-labelledby="picker-tab-wishlist"
        hidden={activeTab !== "wishlist"}
        tabIndex={0}
      >
        <CourseWishlist
          courses={wishlistCourses}
          isExpanded={isWishlistExpanded}
          isCompactLayout={isCompactLayout}
          onToggleExpanded={() => toggleWishlistPanel("wishlist")}
          activeSemester={semester}
          selectedSubclasses={selectedSubclasses}
          lockedCourseCodes={lockedCourseCodes}
          blockedCourseCodes={blockedCourseCodes}
          autoAddToPlan={autoAddToPlan}
          onAutoAddToPlanChange={onAutoAddToPlanChange}
          onPlanToggle={onPlanToggle}
          onCourseLockToggle={onCourseLockToggle}
          onReorderCourse={onCourseReorder}
          onShowSubclasses={handleShowSubclasses}
        />
        <SmartSelect
          isExpanded={isSmartSelectExpanded}
          isCompactLayout={isCompactLayout}
          onToggleExpanded={() => toggleWishlistPanel("smart-select")}
          onSmartSelect={onSmartSelect}
          disabled={!timetableReady}
        />
      </div>

    </>
  );
}

export default memo(PickerPanel);
