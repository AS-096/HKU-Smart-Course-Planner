const DB_NAME = "course-planner-timetable";
const STORE = "imports";
const KEY = "current";

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Timetable storage is blocked by another browser tab."));
  });
}

async function transaction(mode, action) {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Timetable storage transaction aborted."));
    });
  } finally {
    db.close();
  }
}

export const readTimetable = () => transaction("readonly", (store) => store.get(KEY));
export const writeTimetable = (timetable) => transaction("readwrite", (store) => store.put(timetable, KEY));
export const clearTimetable = () => transaction("readwrite", (store) => store.delete(KEY));
export const readCourseCatalog = () => transaction("readonly", (store) => store.get("course-catalog"));
export const writeCourseCatalog = (catalog) => transaction("readwrite", (store) => store.put(catalog, "course-catalog"));
