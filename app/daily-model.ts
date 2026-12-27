import type { Course } from './course-explorer';
export const DAILY_KEY = 'hias-daily-v1';
export type Entry = {
  id: string;
  title: string;
  date: string;
  time: string;
  note: string;
  end?: string;
  done?: boolean;
};
export type CalendarSetup = {
  term: string;
  start: string;
  fixed?: { name: string; ids: string[] };
};
export type DailyData = { items: Entry[]; calendars: CalendarSetup[] };
export const emptyDaily: DailyData = { items: [], calendars: [] };
export function validDate(v: unknown): v is string {
  return (
    typeof v === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(v) &&
    Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v
  );
}
function time(v: unknown): v is string {
  return typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
}
export function validDaily(v: unknown): v is DailyData {
  const x = v as DailyData;
  return (
    !!x &&
    Array.isArray(x.items) &&
    Array.isArray(x.calendars) &&
    x.items.every(
      (t) =>
        t &&
        typeof t.id === 'string' &&
        typeof t.title === 'string' &&
        t.title.trim() &&
        typeof t.note === 'string' &&
        validDate(t.date) &&
        time(t.time) &&
        (t.end === undefined || (time(t.end) && t.end > t.time)) &&
        (t.done === undefined || typeof t.done === 'boolean'),
    ) &&
    new Set(x.items.map((t) => t.id)).size === x.items.length &&
    x.calendars.every(
      (c) =>
        c &&
        typeof c.term === 'string' &&
        validDate(c.start) &&
        dayIndex(c.start) === 0 &&
        (c.fixed === undefined ||
          (c.fixed &&
            typeof c.fixed.name === 'string' &&
            Array.isArray(c.fixed.ids) &&
            c.fixed.ids.every((id) => typeof id === 'string'))),
    )
  );
}
export function shift(date: string, n: number) {
  return new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
}
export function dayIndex(date: string) {
  return (new Date(date).getUTCDay() + 6) % 7;
}
export function monday(date: string) {
  return shift(date, -dayIndex(date));
}
export function teachingWeek(date: string, start: string) {
  if (!start) return 0;
  const w = 1 + Math.floor((Date.parse(date) - Date.parse(start)) / 604800000);
  return w >= 1 && w <= 20 ? w : 0;
}
export function minutes(t: string) {
  return Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
}
export function clock(n: number) {
  return [Math.floor(n / 60), n % 60]
    .map((x) => String(x).padStart(2, '0'))
    .join(':');
}
export type Appointment = {
  title: string;
  date: string;
  time: string;
  end: string;
  note: string;
  course?: Course;
  meeting?: Course['schedules'][number];
  item?: Entry;
};
export function weekEvents(
  date: string,
  start: string,
  periods: string[],
  duration: number,
  courses: Course[],
  items: Entry[],
) {
  const first = monday(date),
    last = shift(first, 6),
    week = teachingWeek(date, start);
  const events: Appointment[] = [];
  for (const c of courses)
    for (const s of c.schedules) {
      if (
        !week ||
        !s.weeks.includes(week) ||
        s.dayIndex < 0 ||
        s.dayIndex > 6 ||
        !periods[s.start - 1] ||
        !periods[s.end - 1]
      )
        continue;
      events.push({
        course: c,
        meeting: s,
        title: c.name.split(/-\d+班/)[0].replace(/^英语A$/, '英语 A'),
        date: shift(first, s.dayIndex),
        time: periods[s.start - 1],
        end: clock(minutes(periods[s.end - 1]) + duration),
        note: s.room || '地点待定',
      });
    }
  for (const t of items)
    if (t.end && t.date >= first && t.date <= last)
      events.push({ ...t, end: t.end, item: t });
  return events.sort(
    (a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time),
  );
}
export function overlaps(a: Appointment, b: Appointment) {
  return a !== b && a.date === b.date && a.time < b.end && b.time < a.end;
}

// The institute calendar follows China Standard Time even when the device is abroad.
export function campusTime(now: Date) {
  const iso = new Date(now.getTime() + 8 * 3600000).toISOString();
  return { today: iso.slice(0, 10), time: iso.slice(11, 16) };
}

// The input from weekEvents is chronological. Merge only overlapping time
// ranges, keeping all their meetings accessible in the conflict detail list.
export function timetableBlocks(events: Appointment[]) {
  const blocks: {
    start: number;
    end: number;
    day: number;
    members: Appointment[];
  }[] = [];
  for (const e of events) {
    const s = e.meeting;
    if (!s) continue;
    const last = blocks[blocks.length - 1];
    if (last && last.day === s.dayIndex && s.start <= last.end) {
      last.end = Math.max(last.end, s.end);
      last.members.push(e);
    } else
      blocks.push({
        start: s.start,
        end: s.end,
        day: s.dayIndex,
        members: [e],
      });
  }
  return blocks;
}
