import { selectCoursesForPlan } from "./smartSelect.js";

self.onmessage = (event) => {
  try {
    self.postMessage({ result: selectCoursesForPlan(event.data) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
