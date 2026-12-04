import { memo, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import CoursePicker from "./CoursePicker";
import CourseWishlist from "./CourseWishlist";
import SmartSelect from "./SmartSelect";
import SelectedSubclasses from "./SelectedSubclasses";
import SubclassPicker from "./SubclassPicker";
import TimetableImport from "./TimetableImport";
import SchoolDatesSettings from "./SchoolDatesSettings";
import CourseCatalog from "./CourseCatalog";

const TABS = [
  { key: "settings", id: "picker-tab-settings", panelId: "picker-panel-settings", label: "Settings" },
  { key: "courses", id: "picker-tab-courses", panelId: "picker-panel-courses", label: "Courses" },
  { key: "subclasses", id: "picker-tab-subclasses", panelId: "picker-panel-subclasses", label: "Subclasses" },
  { key: "wishlist", id: "picker-tab-wishlist", panelId: "picker-panel-wishlist", label: "Wishlist" },
  { key: "selected", id: "picker-tab-selected", panelId: "picker-panel-selected", label: "Selected" },
  { key: "smart-select", id: "picker-tab-smart-select", panelId: "picker-panel-smart-select", label: "Smart Select" },
];

function TabIcon({ tab }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {tab === "settings" && <><path d="M4 7h4m4 0h8M4 17h8m4 0h4" /><circle cx="10" cy="7" r="2" /><circle cx="14" cy="17" r="2" /></>}
      {tab === "courses" && <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5z" /><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20M8 7h8M8 10h6" /></>}
      {tab === "subclasses" && (
        <g strokeWidth="1.4">
          <path d="M4 2v17.5h4M4 12h4M4 4.5h4" />
          <path d="M10 3.25A1.25 1.25 0 0 1 11.25 2H21v5h-9.75A1.25 1.25 0 0 1 10 5.75zM10 5.75a1.25 1.25 0 0 1 1.25-1.25H21" />
          <path d="M10 10.75a1.25 1.25 0 0 1 1.25-1.25H21v5h-9.75A1.25 1.25 0 0 1 10 13.25zM10 13.25A1.25 1.25 0 0 1 11.25 12H21" />
          <path d="M10 18.25A1.25 1.25 0 0 1 11.25 17H21v5h-9.75A1.25 1.25 0 0 1 10 20.75zM10 20.75a1.25 1.25 0 0 1 1.25-1.25H21" />
        </g>
      )}
      {tab === "wishlist" && <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z" />}
      {tab === "selected" && <><rect x="4" y="4" width="16" height="17" rx="2" /><path d="M8 3v3M16 3v3M4 9h16m-12 5 2.5 2.5L16 11" /></>}
      {tab === "smart-select" && <><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" /><path d="M20 3v4M22 5h-4M4 17v2M5 18H3" /></>}
    </svg>
  );
}

function PickerPanel({
  semester,
  subclasses,
  subclassesStatus,
  subclassesError,
  courses,
  catalog,
  defaultCatalog,
  catalogError,
  catalogRecoveryRequired,
  onCatalogSave,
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
  wishlistedSubclasses,
  lockedCourseCodes,
  onCourseToggle,
  onClearCourses,
  onCourseLockToggle,
  onCourseReorder,
  smartSelectData,
  onApplyPlan,
  onPreviewPlan,
  onWishlistSubclassToggle,
  activePreview,
  onSubclassPreviewChange,
  onPinnedPreviewChange,
  onSubclassSelectionChange,
}) {
  const [chosenTab, setChosenTab] = useState(null);
  const activeTab = chosenTab ?? (timetable ? "courses" : "settings");
  const [subclassFocusRequest, setSubclassFocusRequest] = useState(null);
  const [settingsPanels, setSettingsPanels] = useState({ current: "timetable", previous: "school-dates" });

  function toggleSettingsPanel(panel) {
    setSettingsPanels(({ current, previous }) => ({
      current: current === panel ? previous : panel,
      previous: current,
    }));
  }

  useEffect(() => {
    if (subclassesStatus !== "loading") {
      setChosenTab((current) => current ?? (timetable ? "courses" : "settings"));
    }
  }, [subclassesStatus, timetable]);

  function selectTab(tabKey) {
    if (tabKey === activeTab) return;
    function updateTab() {
      setChosenTab(tabKey);
      onPreviewPlan(null);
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
        className="picker-tabs"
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
            aria-label={tab.label}
            title={tab.label}
            tabIndex={activeTab === tab.key ? 0 : -1}
            onClick={() => selectTab(tab.key)}
          >
            <TabIcon tab={tab.key} />
            <span className="picker-tab-label"><span>{tab.label}</span></span>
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
          isExpanded={settingsPanels.current === "timetable"}
          onToggleExpanded={() => toggleSettingsPanel("timetable")} />
        <SchoolDatesSettings dates={schoolDates} storageError={schoolDatesError} onSave={onSchoolDatesSave}
          isExpanded={settingsPanels.current === "school-dates"}
          onToggleExpanded={() => toggleSettingsPanel("school-dates")} />
        <CourseCatalog catalog={catalog} courses={courses} defaultCatalog={defaultCatalog} busy={subclassesStatus === "loading"}
          storageError={catalogError} recoveryRequired={catalogRecoveryRequired} onSave={onCatalogSave}
          isExpanded={settingsPanels.current === "advanced"}
          onToggleExpanded={() => toggleSettingsPanel("advanced")} />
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
          wishlistedSubclasses={wishlistedSubclasses}
          focusRequest={subclassFocusRequest}
          activePreview={activePreview}
          onPreviewChange={onSubclassPreviewChange}
          onPinnedPreviewChange={onPinnedPreviewChange}
          onSelectionChange={onSubclassSelectionChange}
          onWishlistSubclassToggle={onWishlistSubclassToggle}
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
          wishlistedSubclasses={wishlistedSubclasses}
          blockedCourseCodes={blockedCourseCodes}
          isActive={activeTab === "wishlist"}
          onPreviewChange={onSubclassPreviewChange}
          onRemoveCourse={onCourseToggle}
          onWishlistSubclassToggle={onWishlistSubclassToggle}
          onReorderCourse={onCourseReorder}
          onShowSubclasses={handleShowSubclasses}
        />
      </div>

      <div id="picker-panel-selected" className="picker-panel picker-workspace" role="tabpanel"
        aria-labelledby="picker-tab-selected" hidden={activeTab !== "selected"} tabIndex={0}>
        <SelectedSubclasses subclasses={selectedSubclasses} lockedCourseCodes={lockedCourseCodes}
          onLockToggle={onCourseLockToggle}
          onRemove={(subclass) => onSubclassSelectionChange(
            selectedSubclasses.filter((item) => item.subClassId !== subclass.subClassId),
          )} />
      </div>

      <div
        id="picker-panel-smart-select"
        className="picker-panel picker-smart-select-panel"
        role="tabpanel"
        aria-labelledby="picker-tab-smart-select"
        hidden={activeTab !== "smart-select"}
        tabIndex={0}
      >
        <SmartSelect data={smartSelectData} onApplyPlan={onApplyPlan} onPreviewPlan={onPreviewPlan}
          isActive={activeTab === "smart-select"} disabled={!timetableReady} />
      </div>

    </>
  );
}

export default memo(PickerPanel);
