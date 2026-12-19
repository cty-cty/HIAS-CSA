import type { CourseDesignation } from './credit-model';
export type Marks = Record<string, CourseDesignation>;
export type Draft = { id: string; name: string; ids: string[]; marks: Marks };
export type PlanShelf = { id: string; name: string; others: Draft[] };
export type PlanBook = Record<string, PlanShelf>;
export type SavedChoices = {
  book: PlanBook;
  selections: Record<string, string[]>;
  marks: Record<string, Marks>;
};
export const PLAN_STORAGE_KEY = 'hias-timetable-plans-v1';
export const firstShelf: PlanShelf = {
  id: 'initial',
  name: '方案 A',
  others: [],
};

function record(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}
function validIds(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((id) => typeof id === 'string');
}
function validMarks(v: unknown): v is Marks {
  return (
    record(v) &&
    Object.values(v).every(
      (m) => m === 'degree' || m === 'non-degree' || m === 'unset',
    )
  );
}
function named(
  v: unknown,
): v is Record<string, unknown> & Pick<Draft, 'id' | 'name'> {
  return (
    record(v) &&
    typeof v.id === 'string' &&
    !!v.id &&
    typeof v.name === 'string' &&
    !!v.name.trim() &&
    v.name.length <= 40
  );
}
export function validBook(v: unknown): v is PlanBook {
  return (
    record(v) &&
    Object.values(v).every((s) => {
      if (!record(s) || !named(s) || !Array.isArray(s.others)) return false;
      const ids = new Set([s.id]),
        names = new Set([s.name.trim()]);
      return s.others.every((d: unknown) => {
        if (
          !record(d) ||
          !named(d) ||
          !validIds(d.ids) ||
          !validMarks(d.marks) ||
          ids.has(d.id) ||
          names.has(d.name.trim())
        )
          return false;
        ids.add(d.id);
        names.add(d.name.trim());
        return true;
      });
    })
  );
}
export function parseChoices(source: string | null): SavedChoices | null {
  if (!source) return null;
  try {
    const v: unknown = JSON.parse(source);
    if (
      record(v) &&
      validBook(v.book) &&
      record(v.selections) &&
      Object.values(v.selections).every(validIds) &&
      record(v.marks) &&
      Object.values(v.marks).every(validMarks)
    )
      return v as SavedChoices;
  } catch {
    /* Legacy storage stays readable. */
  }
  return null;
}

type Slot = { dayIndex: number; start: number; end: number; weeks: number[] };
type Item = { credits: number; schedules: Slot[] };
export function planLoad(items: Item[]) {
  const cells = Array.from({ length: 20 }, () =>
    Array.from({ length: 7 }, () => new Set<number>()),
  );
  let pending = 0;
  for (const c of items) {
    let unknown = c.schedules.length === 0;
    for (const s of c.schedules) {
      const dates = s.weeks.filter(
        (w) => Number.isInteger(w) && w > 0 && w <= 20,
      );
      if (
        !dates.length ||
        !Number.isInteger(s.dayIndex) ||
        s.dayIndex < 0 ||
        s.dayIndex > 6 ||
        !Number.isInteger(s.start) ||
        !Number.isInteger(s.end) ||
        s.start < 1 ||
        s.end > 13 ||
        s.end < s.start
      ) {
        unknown = true;
        continue;
      }
      for (const w of dates)
        for (let n = s.start; n <= s.end; n++) cells[w - 1][s.dayIndex].add(n);
    }
    if (unknown) pending++;
  }
  const days = cells.flat();
  return {
    cells,
    pending,
    credits: items.reduce((n, c) => n + c.credits, 0),
    early: days.filter((day) => day.has(1)).length,
    evening: days.filter((day) => [10, 11, 12, 13].some((n) => day.has(n)))
      .length,
    weekends: days.filter((day, d) => d % 7 >= 5 && day.size).length,
    peak: Math.max(...cells.map((row) => row.reduce((n, d) => n + d.size, 0))),
  };
}

// Compare teaching days, not meetings. The previous class counts only before a swap.
export function weekChange(
  courses: (Item & { id: string })[],
  candidate: Item,
  replacing: string | undefined,
  week: number,
) {
  const before = new Set<number>(),
    after = new Set<number>();
  const collect = (course: Item, current: boolean, next: boolean) => {
    for (const s of course.schedules) {
      if (
        !s.weeks.includes(week) ||
        s.dayIndex < 0 ||
        s.dayIndex > 6 ||
        s.start < 1 ||
        s.end < s.start ||
        s.end > 13
      )
        continue;
      if (current) before.add(s.dayIndex);
      if (next) after.add(s.dayIndex);
    }
  };
  for (const c of courses) collect(c, true, c.id !== replacing);
  collect(candidate, false, true);
  return {
    added: [...after].filter((d) => !before.has(d)).sort((a, b) => a - b),
    freed: [...before].filter((d) => !after.has(d)).sort((a, b) => a - b),
  };
}
