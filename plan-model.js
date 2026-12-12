(() => {
  "use strict";

  const storageKey = "ftiad-course-planner-2026-v1";
  const requirements = [
    [
      { key: "required", label: "Обязательные", target: 36 },
      { key: "autumn", label: "Элективы ФТиАД · блок 1", target: 12 },
      { key: "spring", label: "Элективы ФТиАД · блок 2", target: 9 },
      { key: "external", label: "МагоЛего", target: 3 },
    ],
    [
      { key: "required", label: "Обязательные", target: 39 },
      { key: "elective", label: "Элективы ФТиАД", target: 9 },
      { key: "external", label: "МагоЛего", target: 12 },
    ],
  ];

  function blockKey(course) {
    if (course.category === "elective" && course.year === 1) {
      return course.modules[0] <= 2 ? "autumn" : "spring";
    }
    return course.category;
  }

  window.createStudyPlan = function createStudyPlan(data) {
    const coursesById = new Map();
    const selected = new Set();
    const completed = new Set();
    let storageAvailable = true;

    for (const course of Array.isArray(data?.courses) ? data.courses : []) {
      if (!course || course.referenceOnly || typeof course.id !== "string" || !course.id
        || coursesById.has(course.id) || ![1, 2].includes(course.year)
        || !["required", "elective", "external"].includes(course.category)
        || !Array.isArray(course.modules)
        || !course.modules.every((module) => [1, 2, 3, 4].includes(module))
        || (course.credits != null && (!Number.isFinite(course.credits) || course.credits < 0))) {
        continue;
      }
      if (course.category === "elective" && course.year === 1) {
        const firstModule = course.modules[0];
        if (!firstModule || course.modules.some((module) => (module <= 2) !== (firstModule <= 2))) {
          continue;
        }
      }
      coursesById.set(course.id, course);
    }

    function isPlanned(course) {
      const entry = coursesById.get(course?.id);
      return Boolean(entry && (entry.category === "required" || selected.has(entry.id)));
    }

    function isCompleted(course) {
      return completed.has(course?.id);
    }

    function conflict(course) {
      const entry = coursesById.get(course?.id);
      if (entry?.category !== "external" || typeof entry.sourceId !== "string" || !entry.sourceId) {
        return undefined;
      }
      for (const id of selected) {
        const other = coursesById.get(id);
        if (other.category === "external" && other.year !== entry.year && other.sourceId === entry.sourceId) {
          return other;
        }
      }
      return undefined;
    }

    function loadPlan() {
      let raw;
      try {
        raw = window.localStorage.getItem(storageKey);
      } catch {
        storageAvailable = false;
        return;
      }
      let saved;
      try {
        saved = JSON.parse(raw);
      } catch {
        return;
      }
      for (const id of Array.isArray(saved?.selected) ? saved.selected : []) {
        const course = coursesById.get(id);
        if (course && course.category !== "required" && !conflict(course)) selected.add(id);
      }
      for (const id of Array.isArray(saved?.completed) ? saved.completed : []) {
        const course = coursesById.get(id);
        if (isPlanned(course) && Number.isFinite(course.credits)) completed.add(id);
      }
    }

    function savePlan() {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify({
          selected: [...selected],
          completed: [...completed],
        }));
        storageAvailable = true;
      } catch {
        storageAvailable = false;
      }
    }

    function toggle(course) {
      const entry = coursesById.get(course?.id);
      if (!entry || entry.category === "required") return false;
      if (selected.delete(entry.id)) {
        completed.delete(entry.id);
      } else {
        if (conflict(entry)) return false;
        selected.add(entry.id);
      }
      savePlan();
      return true;
    }

    function setCompleted(course, checked) {
      const entry = coursesById.get(course?.id);
      if (typeof checked !== "boolean" || !isPlanned(entry) || !Number.isFinite(entry.credits)
        || completed.has(entry.id) === checked) {
        return false;
      }
      if (checked) completed.add(entry.id);
      else completed.delete(entry.id);
      savePlan();
      return true;
    }

    function totals() {
      const years = requirements.map((blocks) => ({
        planned: 0,
        completed: 0,
        target: blocks.reduce((sum, block) => sum + block.target, 0),
        blocks: blocks.map((block) => ({ ...block, planned: 0 })),
      }));
      for (const course of coursesById.values()) {
        if (!isPlanned(course)) continue;
        const year = years[course.year - 1];
        const block = year.blocks.find(({ key }) => key === blockKey(course));
        const credits = course.credits ?? 0;
        block.planned += credits;
        year.planned += credits;
        if (isCompleted(course)) year.completed += credits;
      }
      const total = { planned: 0, completed: 0, remaining: 0, excess: 0, target: 0, years };
      for (const year of years) {
        // Для сценария замен важна сумма выбора за год. Разбивка по блокам остаётся для сверки.
        const required = year.blocks.find(block => block.key === "required");
        const choice = {
          target: year.target - required.target,
          planned: year.planned - required.planned,
        };
        year.choice = choice;
        year.remaining = Math.max(0, required.target - required.planned) + Math.max(0, choice.target - choice.planned);
        year.excess = Math.max(0, required.planned - required.target) + Math.max(0, choice.planned - choice.target);
        total.planned += year.planned;
        total.completed += year.completed;
        total.remaining += year.remaining;
        total.excess += year.excess;
        total.target += year.target;
      }
      return total;
    }

    loadPlan();
    return {
      isPlanned,
      isCompleted,
      toggle,
      setCompleted,
      conflict,
      totals,
      get storageAvailable() {
        return storageAvailable;
      },
    };
  };
})();
