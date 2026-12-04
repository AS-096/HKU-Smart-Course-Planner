# HKU Smart Course Planner
This planner is forked from group project of PG10 of 26-27 COMP3322 1A.


## Build & Run

The frontend is built as a static production bundle and served by Nginx. No backend, database, or `.env` file is required.

```
docker compose up --build -d
```

## Stop

```
docker compose down
```

For local development, run `npm install` and `npm run dev` in `frontend`. Maintain the static course catalog in `frontend/src/data/courses.json`; timetable offerings and sessions are supplied by the user's Excel import.

## GitHub Pages

The frontend is deployed to GitHub Pages automatically when changes are pushed to `main`. In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**. The Pages build uses the repository path while the Docker build continues to serve from the site root.

# How to Use

## Basic Functions

### Plan a Timetable

1. Import a class timetable, then add courses in **Courses**.
2. In **Subclasses**, heart any alternatives you want Smart Select to consider, or check a
   subclass to select it immediately.
3. Review the wishlist order and the locked subclasses in **Selected**.
4. In **Smart Select**, choose your limits and preferences, then press **Go!**.
5. Preview a combination and press **Apply** to add it to your timetable.

### Import the Class Timetable

Open the **Settings** tab in the picker and select **Get timetable** to find the `.xlsx` file on the [HKU class timetable page](https://intraweb.hku.hk/reserved_1/sis_student/sis/SIS-class-timetable.html). Use **Import class timetable** to select it in the browser. Settings opens by default when no timetable is saved. The file is processed locally and the imported data is saved in this browser; it is not uploaded to a server. Replace or remove the timetable using the same panel. Before import, course availability is unknown and the Course Picker shows an import prompt instead of courses.

In Settings, select the **Import class timetable** or **School dates** heading to expand that panel.

#### Course catalog

Open **Course catalog** to export the current catalog as `courses.json`, or import a JSON
catalog and choose whether to replace it or merge courses by code. Imports require confirmation.
Search for a course to edit its credits, prerequisites, corequisites, exclusions, name, or
description; **Add course** creates a new entry. Courses found only in the imported timetable
can also be edited and added to the catalog. For prerequisites and corequisites, enter one
required group per line and separate alternatives with `OR`.

The catalog is saved in this browser, not to the bundled file. Export it for backup or sharing.
Imported timetable titles still take precedence when a timetable is loaded.

The importer accepts Semester 1 and 2 rows for one academic year, including postgraduate and `FY` course codes. Rows for other terms are reported and skipped. Excel course titles override catalog titles. Courses only found in Excel are added, but their prerequisites and mutually exclusive courses are unknown. Smart Select cannot verify those relationships.

The planner shows a weekly approximation: meeting dates are ignored, weekend sessions are not shown, and different venues for the same session time are combined. Other conflicting duplicate meetings use the first usable value. Expand **Import details**, then hover, focus, or click each warning to see the affected Excel row numbers and details. Timetables imported before these features must be reimported to combine venues and show row details. Replacing a timetable rematches saved subclass selections by stable identity; unmatched courses remain in the wishlist.

### Switch Panels

Use the panel tabs to switch between:

- Settings (timetable import and school dates)
- Courses
- Subclasses
- Wishlist
- Selected
- Smart Select

![Planner tabs with Courses selected](docs/images/how-to-use/panel-tabs.svg)

### Switch Semesters

Use the semester toggle to view the timetable for Semester 1 or Semester 2.

![Two-option dark green semester toggle, with the first semester selected](docs/images/how-to-use/semester-toggle.svg)

### Select Courses and Subclasses

Check a course to add it to the wishlist. In Subclasses, check a subclass to select it,
or use its heart to wishlist it without selecting it.

> You can select only one subclass per course.

Selecting a subclass adds it to both the wishlist and Selected. Selecting another subclass
of the same course replaces the selection, even if it is locked.

![A selected course row with a checked box, course details, and a semester tag](docs/images/how-to-use/course-selection.svg)

## Search and Filters

### Search

Use the search bar to find courses or subclasses by matching text.

![Search input with rounded white field, magnifying glass, and placeholder line](docs/images/how-to-use/search.svg)

### Filter Items

Use the filters below the search bar to limit the displayed items.

For example, enable **Sem 1** and **Added** to show selected Semester 1 courses only.

![Course and subclass filter bar with semester, availability, added, conflict, and lock controls](docs/images/how-to-use/filters.svg)

### Lock Filters

By default, course and subclass filters are unlocked and follow the selected semester. Switching semesters resets their filters to the selected semester.

Use the lock button beside either filter bar to preserve its settings when switching semesters.

![Round lock-filters button](docs/images/how-to-use/filter-lock.svg)

### View Details

Hover over or press the `i` icon beside a course or subclass code.

Course details include:

- Course code and name
- Offered semester
- Credits
- Prerequisites
- Corequisite, when available
- Mutually exclusive courses
- Course description

> When pressed on the course detail button, a pop-up modal will show to display the details with larger font size

Subclass details include:

- Instructor names

![Information button beside a course code, with a details popover](docs/images/how-to-use/details.svg)

### Preview a Subclass

Preview a subclass's timeslots on the timetable:

- When the timetable is beside the picker, hover over the subclass.
- When the timetable is below the picker, press the eye icon beside the subclass to open a floating timetable.
- In the expanded wishlist, hover over a wishlisted subclass or focus its remove button to
  preview it on the timetable.

![Subclass row with a semester preview eye button](docs/images/how-to-use/subclass-preview.svg)

### Detect Timetable Conflicts

Subclasses that conflict with another selected subclass in the same semester appear in red in both the list and timetable preview.

![Conflicting subclass row and timetable block highlighted in red](docs/images/how-to-use/timetable-conflict.svg)

## Wishlist

Selecting a course adds it to the wishlist. If no subclasses are specified for a course,
Smart Select considers all of its available subclasses. In Subclasses, heart one or more
alternatives to restrict Smart Select to those choices. The collapsed course row summarizes
the hearted subclass codes; use its arrow to show the individual entries, or select the
course row to open its subclasses. Remove a course or subclass with its trash button.
Removing the last hearted subclass makes all available subclasses eligible again.

The item count is the number of hearted subclasses plus one for each course with no
hearted subclass.

Checking a subclass adds it to both the wishlist and the **Selected** tab. Only one subclass
per course can be selected. Selected subclasses appear on the timetable. Removing a
subclass from Selected normally keeps it in the wishlist; removing it from the wishlist also
removes it from Selected. If Smart Select chose a subclass for a course with no specified
subclasses, removing that selection removes its automatic wishlist entry too, leaving the
course eligible with all available subclasses. Explicitly wishlisted alternatives remain.

### Set Priorities

Drag a course by its grip, or hold the course row to reorder it. You can also focus the
grip and use the up and down arrow keys. Smart Select uses this order when considering
course priority.

## Selected

The Selected tab lists the subclasses shown on the timetable. Subclasses are locked by
default. Smart Select always keeps locked subclasses; you can unlock them or manually
select a different subclass or remove one. Use the lock icon to change a selection's lock
and the trash icon to remove it from Selected.

## Timetable Export
You may export the timetable as an .png image or .ics calendar format with the export button.

In **Settings → School dates**, set and save the start and end dates for both semesters and add no-school date ranges for holidays or reading weeks. Refer to [HKU’s important academic dates](https://aas.hku.hk/important-academic-dates/). Both ends of each range are included. The initial dates and exclusions are the previous 2026–27 defaults; check them for your academic year. Settings are saved in this browser.

Calendar exports use the saved dates in Hong Kong time. Weekly classes skip no-school dates; exported personal blocked times continue through those dates. The weekly timetable and image export are unchanged. Timetable imports do not set or update school dates.

![Timetable export image button with download icon](docs/images/how-to-use/timetable-export.svg)

## Advanced Functions

### Picker Wizard

Upload your HKU degree audit HTML file (.html/.mht) to:

- Identify completed courses
- Suggest courses that may satisfy outstanding requirements
- Add or remove individual suggestions
- Add or remove an entire requirement category

Picker Wizard selections are synchronized with the Course Picker and wishlist. Changing a selection in either location updates the other. Unavailable courses remain disabled.

![Picker Wizard upload drop zone and requirement group with status and selectable course chips](docs/images/how-to-use/picker-wizard.svg)

### Manual Picker

Below Picker Wizard, create manual requirement groups by selecting courses and entering the credits needed (default 6; use + or − to adjust by 6, or by 3 when all selected courses have 3 credits). When saved, credits are capped at the total credits of the courses in the group. Names are optional: unnamed groups get the next available “Group” number. Groups work with or without a degree audit and can be edited or deleted. Adding a group adds its courses to the wishlist; the group checkbox and course buttons synchronize with the Course Picker and wishlist. Deleting a group does not remove those courses.

While creating or editing a group, use the × beside a course under **Courses in group** to
remove it from the group.

Smart Select treats manual and audit requirements as alternative credit assignments: a course can count toward one eligible requirement chain. Courses without a specified credit value count as 6 credits.

### Smart Select

Open the **Smart Select** tab (the sparkle icon) and press **Go!** to find up to five ranked
combinations of wishlist courses and their eligible subclasses. Each result uses a purple
dot for Semester 1 and a blue dot for Semester 2. Preview a combination on the timetable
without changing your selections, then confirm **Apply** to commit it. Applied subclasses
are added to the wishlist if they were not already hearted; an entry added for a course-only
choice is removed again when that selection is removed. **Keep selected subclasses** is on
by default, so every selected subclass is fixed. With it off, Smart Select may replace or remove
unlocked selections. Locked selections are always fixed regardless of this switch; unlock
them in Selected to let Smart Select change them. Fixed selections count toward semester
limits, requirement credits and timetable conflicts.

Under **Search steps**, choose the default 200,000 steps, 20x (4 million steps) or unlimited.
The best combinations found are shown if a step limit is reached, but may not be the best
overall. Unlimited search can take a long time; use **Cancel search** to stop it. The help
icon beside **Search steps** also explains this.

#### Selection Modes

- **Priority** (default) gives higher wishlist rows more points and maximizes their total.
- **Balanced** adds a schedule score to the wishlist score. Every campus day (a weekday with
  at least one class, counted per semester) costs two wishlist points, and every idle hour
  between classes on the same day costs one point, so a slightly lower-value plan can win if
  it saves days or gaps.
- **Compact** uses the same schedule score but ignores wishlist order, valuing every course
  equally, so it packs the timetable rather than following the list.

![Three Smart Select mode buttons with Balanced selected](docs/images/how-to-use/smart-select-modes.svg)

#### Credits Per Semester

Set the maximum credits for each semester (default 30). The buttons adjust the limit by 6; you can also enter a different whole number.

![Semester credit limit steppers with minus, current value, and plus controls](docs/images/how-to-use/smart-select-limits.svg)

#### Prerequisites

Enable **Consider pre-requisites** to account for prerequisites. Import a degree audit through
Picker Wizard to include courses marked completed or in progress.

With prerequisite consideration enabled:

- Courses with no prerequisites are always eligible.
- Prerequisites already met by courses marked completed or in progress in the uploaded audit
  make a course eligible in either semester.
- Prerequisites met only by courses in the plan unlock a course in Semester 2 when the
  prerequisite is planned for Semester 1. Two Semester 1 courses cannot unlock each other.
- Locked subclasses remain fixed choices, but a locked Semester 1 course can still unlock a
  dependent Semester 2 course.
- Courses whose prerequisites cannot be met are left out of the plan.

![Enabled prerequisite consideration switch](docs/images/how-to-use/smart-select-prerequisites.svg)

#### Corequisites

Enable **Consider corequisites** to require each corequisite in the same semester, or in an
earlier semester or the completed-course list when the relationship is not reciprocal.
Reciprocal corequisites must be planned together in the same semester. Fixed subclasses must
also satisfy their corequisites. Missing corequisite data is treated as no listed requirement;
mutually exclusive courses are not currently enforced by Smart Select.

Catalog `corequisite` values may be `null`, a single course code, or AND-of-OR groups such as
`[["COMP1001", "COMP1002"], ["COMP1003"]]`.

#### Requirements and Credits

For audit and manual requirement groups, Smart Select avoids assigning more credits than required for each category.

![Requirement credit status tag beside a selectable requirement](docs/images/how-to-use/requirement-credits.svg)

### Floating Timetable
When the timetable is below the picker (mobile/small width screeens), use the bottom-right button to keep the floating timetable open at all times. 

Floating timetable controls:
- Change semesters with the semester button
- Resize with the bottom-right handle
- Add blocked times with the blocking-time button
- Drag the window by its top bar (other than buttons)
 
> The floating timetable and button are hidden when the timetable is beside the picker.

## Time Blocking

Click an empty timetable cell to create a blocked period. Specify the semester, weekday, and time, then optionally add a name and description.

![Blocked-time form controls for semester, weekday, and start and end times](docs/images/how-to-use/blocked-time-controls.svg)

### Edit or Remove a Block

Click an existing block to edit or remove it.

### Use Blocks with Smart Select

Smart Select avoids subclasses that overlap with blocked periods.

> Example: Block Monday after 3:00 p.m. for a part-time internship.

### Add Custom Timetable Events

Use the name and description fields to create custom events that appear in exported timetable images.

> Example: Add a tutorial that is not included in the course data.

### Hide a Block from Exports

Blocked periods are included in exports by default. Disable **Show on Export** when creating or editing a block to hide it.

![Disabled include-in-export switch in the blocked-time form](docs/images/how-to-use/blocked-time-export-toggle.svg)

## Browser Storage

The following settings are saved in your browser's `localStorage`:

- Blocked periods
- Course and subclass selections
- Wishlist courses, subclass alternatives and order
- Locked subclasses
- Completed courses from the audit
- Audit requirement metadata and manual requirement groups

The imported timetable is saved separately in IndexedDB. Browser storage errors are reported in the page.

These settings remain available after reloading the site.

> Browser data is stored locally (forever, without TTL). Clearing site data or using another browser or device will not preserve these settings.
