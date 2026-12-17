import assert from "node:assert/strict";
import test from "node:test";
import { mergeTimetable, parseTimetableFile, parseTimetableRows, reconcileSubclasses } from "./timetableImport.js";

function crc32(buf) {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const [name, content] of entries) {
    const nameBuf = Buffer.from(name);
    const data = Buffer.from(content);
    const crc = crc32(data);
    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);
    localParts.push(local, data);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);
    centralParts.push(central);
    offset += local.length + data.length;
  }
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function escapeXml(value) {
  return String(value).replace(/[<>&'"]/g, (ch) => (
    { "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", "\"": "&quot;" }[ch]
  ));
}

function colRef(index) {
  let s = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  }
  return s;
}

function createXlsxBuffer(sheetName, rowsByNumber) {
  const rowsXml = rowsByNumber.map(([rowNum, cells]) => {
    const cellsXml = cells.map((val, colIdx) => {
      const ref = `${colRef(colIdx)}${rowNum}`;
      if (typeof val === "number") return `<c r="${ref}"><v>${val}</v></c>`;
      return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(val)}</t></is></c>`;
    }).join("");
    return `<row r="${rowNum}">${cellsXml}</row>`;
  }).join("");
  return buildZip([
    ["[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
    ["_rels/.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${escapeXml(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
    ["xl/worksheets/sheet1.xml", `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowsXml}</sheetData></worksheet>`],
  ]);
}

const headers = ["TERM", "ACAD_CAREER", "COURSE CODE", "CLASS SECTION", "VENUE", "START TIME",
  "END TIME", "COURSE TITLE", "INSTRUCTOR", "MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
const row = (changes = {}) => {
  const values = { TERM: "2026-27 Sem 1", ACAD_CAREER: "UG", "COURSE CODE": "COMP 1001",
    "CLASS SECTION": "1A", VENUE: "A", "START TIME": 0.5, "END TIME": 0.55,
    "COURSE TITLE": "Updated title", INSTRUCTOR: "One; Two", MON: "MON", ...changes };
  return headers.map((header) => values[header] ?? "");
};

test("imports and merges timetable titles, sessions, instructors and unknown courses", () => {
  const timetable = parseTimetableRows([headers, row(), row({ "COURSE CODE": "NEW1000", "COURSE TITLE": "New" })]);
  const catalog = [{ courseCode: "COMP1001", courseName: "Original", corequisite: "COMP1002", prerequisiteGroups: [["OLD1000"]],
    mutuallyExclusiveCourses: ["OTHER1000"] }];
  const result = mergeTimetable(catalog, timetable);
  const course = result.courses.find((item) => item.courseCode === "COMP1001");
  assert.equal(course.courseName, "Updated title");
  assert.equal(course.corequisite, "COMP1002");
  assert.deepEqual(course.prerequisiteGroups, [["OLD1000"]]);
  assert.deepEqual(course.offeredSemesters, ["1"]);
  assert.equal(result.unknownCount, 1);
  assert.equal(result.courses.find((item) => item.courseCode === "NEW1000").relationsUnknown, true);
  assert.equal(result.courses.find((item) => item.courseCode === "NEW1000").corequisite, null);
  assert.equal(result.courses.find((item) => item.courseCode === "NEW1000").credits, 6);
  assert.deepEqual(result.subclasses[0].instructors, ["One", "Two"]);
  assert.equal(result.subclasses[0].sessions[0].timeStart, "12:00:00");
  assert.equal(catalog[0].courseName, "Original");
  assert.equal(mergeTimetable(catalog, null).courses[0].availabilityKnown, false);
});

test("derives availability from the imported timetable instead of catalog fields", () => {
  const catalog = [{ courseCode: "COMP1001" }, { courseCode: "COMP1002" }];
  const beforeImport = mergeTimetable(catalog, null).courses[0];
  assert.equal(beforeImport.availabilityKnown, false);
  assert.deepEqual(beforeImport.offeredSemesters, []);

  const timetable = parseTimetableRows([headers, row(), row({ TERM: "2026-27 Sem 2" })]);
  const courses = mergeTimetable(catalog, timetable).courses;
  assert.equal(courses[0].availabilityKnown, true);
  assert.deepEqual(courses[0].offeredSemesters, ["1", "2"]);
  assert.equal(courses[1].availabilityKnown, true);
  assert.deepEqual(courses[1].offeredSemesters, []);
});

test("reports invalid times and conflicting titles without dropping the subclass", () => {
  const result = parseTimetableRows([headers, row(), row({ VENUE: "B", "COURSE TITLE": "Different" }),
    row({ "CLASS SECTION": "1B", "START TIME": "" })]);
  assert.equal(result.warnings.conflictingSessions, 0);
  assert.equal(result.warnings.conflictingTitles, 1);
  assert.equal(result.warnings.missingTimes, 1);
  assert.equal(result.subclasses[0].sessions[0].venueName, "A / B");
  assert.equal(result.subclasses[1].sessions.length, 0);
});

test("combines distinct venues only for identical session periods", () => {
  const result = parseTimetableRows([
    headers, row({ VENUE: "" }), row({ VENUE: "A" }), row({ VENUE: "B" }),
    row({ VENUE: "A" }), row({ VENUE: "" }), row({ VENUE: "C" }),
    row({ VENUE: "D", "END TIME": 0.6 }),
    row({ VENUE: "E", TUE: "TUE", MON: "" }),
    row({ VENUE: "F", "CLASS SECTION": "1B" }),
  ]);
  assert.equal(result.subclasses[0].sessions[0].venueName, "A / B / C");
  assert.equal(result.subclasses[0].sessions[1].venueName, "E");
  assert.equal(result.subclasses[1].sessions[0].venueName, "F");
  assert.equal(result.warnings.conflictingSessions, 1);
  assert.equal(result.warningDetails.conflictingSessions[0].row, 8);
});

test("records warning rows and the retained source of conflicting values", () => {
  const result = parseTimetableRows([
    headers,
    row({ VENUE: "", TUE: "TUE" }),
    [],
    row({ VENUE: "B", "END TIME": 0.6, TUE: "TUE" }),
    row({ VENUE: "C", "END TIME": 0.65, TUE: "TUE", "COURSE TITLE": "Different" }),
    row({ "CLASS SECTION": "", "COURSE CODE": "" }),
    row({ "CLASS SECTION": "1B", "START TIME": "bad time" }),
    row({ TERM: "Summer" }),
    row({ TERM: "" }),
  ]);
  assert.deepEqual(result.warnings, {
    invalidRows: 1, missingTimes: 1, conflictingSessions: 4, conflictingTitles: 1, unsupportedTerms: 1,
  });
  assert.deepEqual(result.warningDetails.conflictingSessions.map(({ row: sourceRow, relatedRow }) => [sourceRow, relatedRow]),
    [[4, 2], [4, 2], [5, 4], [5, 4]]);
  assert.match(result.warningDetails.conflictingSessions[2].description, /venue C; previous end .* venue B/);
  assert.deepEqual(
    result.warningDetails.conflictingTitles.map(({ row: sourceRow, relatedRow }) => [sourceRow, relatedRow]),
    [[5, 2]],
  );
  assert.match(result.warningDetails.conflictingTitles[0].description, /Different.*Updated title/);
  assert.equal(result.warningDetails.invalidRows[0].row, 6);
  assert.match(result.warningDetails.invalidRows[0].description, /course code and class section/);
  assert.equal(result.warningDetails.missingTimes[0].row, 7);
  assert.match(result.warningDetails.missingTimes[0].description, /bad time/);
  assert.equal(result.warningDetails.unsupportedTerms[0].row, 8);
  assert.equal(result.warningDetails.unsupportedTerms[0].term, "Summer");
  assert.equal(result.subclasses[0].sessions[0].venueName, "B");
  assert.equal(result.subclasses[0].sessions[0].timeEnd, "14:24:00");
  assert.deepEqual(Object.keys(result.subclasses[0].sessions[0]).sort(),
    ["building", "floor", "room", "timeEnd", "timeStart", "venueName", "weekday"].sort());
});

test("uses actual Excel row numbers after blank worksheet rows", async () => {
  const buffer = createXlsxBuffer("timetable", [
    [1, headers],
    [2, row()],
    [6, row({ "START TIME": "" })],
  ]);
  const result = await parseTimetableFile({ name: "test.xlsx", arrayBuffer: async () => buffer });
  assert.equal(result.warnings.missingTimes, 1);
  assert.equal(result.warningDetails.missingTimes[0].row, 6);
});

test("rejects missing headers, unrelated workbooks and multiple years", () => {
  assert.throws(() => parseTimetableRows([["TERM"]]), /Missing timetable columns/);
  assert.throws(() => parseTimetableRows([headers, row({ TERM: "Summer" })]), /No usable Semester/);
  assert.throws(() => parseTimetableRows([headers, row(), row({ TERM: "2027-28 Sem 1" })]), /multiple academic years/);
});

test("includes postgraduate and full-year course-code rows", () => {
  const result = parseTimetableRows([headers, row({ ACAD_CAREER: "TPG", "COURSE CODE": "ABCD1234FY" })]);
  assert.equal(result.subclasses[0].courseCode, "ABCD1234FY");
});

test("reconciles old numeric IDs by course and section, but never crosses years for new IDs", () => {
  const current = parseTimetableRows([headers, row()]).subclasses;
  assert.equal(reconcileSubclasses([{ subClassId: 5, courseCode: "COMP1001", semester: "1", classCode: "1A" }], current)[0], current[0]);
  assert.deepEqual(reconcileSubclasses([{ ...current[0], subClassId: '["2025-26","1","COMP1001","1A"]' }], current), []);
});
