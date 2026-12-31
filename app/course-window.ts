import type { Course } from './course-explorer';
import type { TimeSlot } from './catalog-navigation';
import type { ProgramGaps } from './program-rules';
import { isPlannedCourse } from './course-data';

export function coverage(c: Course, slot: TimeSlot) {
  if (isPlannedCourse(c)) return 'none';
  const covered = new Set<number>();
  for (const s of c.schedules) {
    if (
      s.dayIndex !== slot.dayIndex ||
      !s.weeks.includes(slot.week) ||
      s.start < 1 ||
      s.end > 13
    )
      continue;
    for (
      let n = Math.max(s.start, slot.start);
      n <= Math.min(s.end, slot.end);
      n++
    )
      covered.add(n);
  }
  return covered.size === 0
    ? 'none'
    : covered.size === slot.end - slot.start + 1
      ? 'full'
      : 'partial';
}

export function windowRank(r: {
  clashes: string[];
  pending: number;
  full: boolean;
  blocked: boolean;
  benefit: boolean;
}) {
  // Lexicographic priority. No score represents a probability or seat availability.
  return (
    (r.blocked ? 32 : 0) +
    (r.clashes.length ? 16 : 0) +
    (r.pending ? 8 : 0) +
    (r.full ? 0 : 4) +
    (r.benefit ? 0 : 2)
  );
}

export const targets = {
  semester: '学期有效学分',
  core: '核心学位课',
  professional: '专业学位课',
  degree: '专业学位学分',
  elective: '普通公共选修',
  innovation: '创新创业',
  nonDegree: '专业选修',
  publicDegree: '公共必修学位',
  publicOther: '公共必修非学位',
};
export type Target = keyof typeof targets;
export function gaps(g: ProgramGaps): Record<Target, number> {
  return {
    semester: g.semesterCreditGap,
    core: Math.max(0, (g.coreTarget ?? 0) - g.coreCount),
    professional: Math.max(
      0,
      (g.professionalTarget ?? 0) - g.professionalCount,
    ),
    degree: g.professionalDegreeGap,
    elective: g.publicElectiveGap,
    innovation: g.innovationGap,
    nonDegree: g.professionalNonDegreeGap,
    publicDegree: g.publicRequiredDegreeGap,
    publicOther: g.publicRequiredNonDegreeGap,
  };
}
export const unit = (k: Target) =>
  k === 'core' || k === 'professional' ? '门' : '分';
export const targetKeys = Object.keys(targets) as Target[];
export type WindowRow = {
  course: Course;
  previous?: Course;
  full: boolean;
  pending: number;
  clashes: string[];
  blocked: boolean;
  benefit: boolean;
  role: string;
  changes: string;
  status: string;
};

// One Tab stop per grid. Arrow keys skip occupied periods without wrapping days.
export function navigateEmpty(
  event: import('react').KeyboardEvent<HTMLButtonElement>,
) {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const direction: Record<string, [number, number]> = {
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
  };
  const step = direction[event.key];
  const button = event.currentTarget;
  const cell = button.dataset.windowCell;
  if (!step || !cell) return;
  event.preventDefault();
  const grid = button.closest('.week-matrix,.hs-grid');
  let [day, period] = cell.split('-').map(Number);
  while (grid) {
    day += step[0];
    period += step[1];
    if (day < 0 || day > 6 || period < 1 || period > 13) return;
    const next = grid.querySelector<HTMLButtonElement>(
      '[data-window-cell="' + day + '-' + period + '"]:not(:disabled)',
    );
    if (next) {
      next.focus();
      return;
    }
  }
}
