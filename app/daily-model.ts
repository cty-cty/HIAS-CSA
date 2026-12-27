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
export type Change = {
  term: string;
  courseId: string;
  original: string;
  start: number;
  end: number;
  kind: 'move' | 'extra' | 'cancel';
  date: string;
  from: number;
  to: number;
  room: string;
};
export function changeKey(c: Change) {
  return JSON.stringify([
    c.term,
    c.courseId,
    c.original,
    c.start,
    c.end,
    c.kind === 'extra',
  ]);
}
export function replaceChange(list: Change[] = [], c: Change, remove = false) {
  const rest = list.filter((x) => changeKey(x) !== changeKey(c));
  return remove ? rest : [...rest, c];
}
function slot(a: number, b: number) {
  return (
    Number.isInteger(a) && Number.isInteger(b) && a >= 1 && b <= 13 && a <= b
  );
}
function validChange(c: Change) {
  return (
    c &&
    typeof c.term === 'string' &&
    typeof c.courseId === 'string' &&
    validDate(c.original) &&
    validDate(c.date) &&
    slot(c.start, c.end) &&
    slot(c.from, c.to) &&
    typeof c.room === 'string' &&
    ['move', 'extra', 'cancel'].includes(c.kind)
  );
}
export type DailyData = {
  changes?: Change[];
  items: Entry[];
  calendars: CalendarSetup[];
};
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
    (x.changes === undefined ||
      (Array.isArray(x.changes) &&
        x.changes.every(validChange) &&
        new Set(x.changes.map(changeKey)).size === x.changes.length)) &&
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
  change?: Change;
};
export function weekEvents(
  date: string,
  start: string,
  periods: string[],
  duration: number,
  courses: Course[],
  items: Entry[],
  changes: Change[] = [],
) {
  const first = monday(date),
    last = shift(first, 6),
    week = teachingWeek(date, start);
  const events: Appointment[] = [];
  for (const c of courses) {
    const edits = changes.filter((x) => x.courseId === c.id);
    for (const s of c.schedules) {
      if (
        s.dayIndex < 0 ||
        s.dayIndex > 6 ||
        !periods[s.start - 1] ||
        !periods[s.end - 1]
      )
        continue;
      const original = shift(first, s.dayIndex);
      const matches = edits.filter(
        (x) =>
          x.start === s.start &&
          x.end === s.end &&
          dayIndex(x.original) === s.dayIndex &&
          s.weeks.includes(teachingWeek(x.original, start)),
      );
      function add(meeting: typeof s, when: string, change?: Change) {
        events.push({
          course: c,
          meeting,
          change,
          title: c.name.split(/-\d+班/)[0].replace(/^英语A$/, '英语 A'),
          date: when,
          time: periods[meeting.start - 1],
          end: clock(minutes(periods[meeting.end - 1]) + duration),
          note: meeting.room || '地点待定',
        });
      }
      if (
        week &&
        s.weeks.includes(week) &&
        !matches.some((x) => x.original === original && x.kind !== 'extra')
      )
        add(s, original);
      for (const x of matches) {
        if (
          x.kind === 'cancel' ||
          x.date < first ||
          x.date > last ||
          !periods[x.from - 1] ||
          !periods[x.to - 1]
        )
          continue;
        const day = dayIndex(x.date);
        add(
          {
            ...s,
            dayIndex: day,
            day: '周' + '一二三四五六日'[day],
            start: x.from,
            end: x.to,
            room: x.room,
            weeks: [week],
            weeksText: x.date,
            periodText: x.from + '–' + x.to + '节',
          },
          x.date,
          x,
        );
      }
    }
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

// Look past the Sunday boundary without repeating a course in a week it skips.
export function upcomingEvent(
  today: string,
  week: Appointment[],
  following: Appointment[],
) {
  const through = shift(today, 7);
  return [...week, ...following].find(
    (e) => e.date > today && e.date <= through,
  );
}
export function deadlineWindow(items: Entry[], date: string, today: string) {
  const from = date === today ? today : monday(date),
    through = shift(from, 6);
  return items.filter(
    (t) =>
      !t.end &&
      t.date <= through &&
      (t.date >= from || (!t.done && date === today)),
  );
}
