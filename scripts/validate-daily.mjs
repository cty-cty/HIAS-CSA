import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  campusTime,
  replaceChange,
  deadlineWindow,
  upcomingEvent,
  validDaily,
  teachingWeek,
  weekEvents,
  timetableBlocks,
  overlaps,
  monday,
  shift,
} from '../app/daily-model.ts';
const courses = JSON.parse(
  readFileSync(new URL('../app/courses.json', import.meta.url), 'utf8'),
);
const term = '2026-08-31',
  wed = '2026-10-21';
assert.deepEqual(campusTime(new Date('2026-10-20T16:00:00Z')), {
  today: wed,
  time: '00:00',
});
assert.equal(monday(wed), '2026-10-19');
assert.equal(shift('2026-12-31', 1), '2027-01-01');
for (const [n, w] of [
  [-1, 0],
  [0, 1],
  [6, 1],
  [7, 2],
  [139, 20],
  [140, 0],
])
  assert.equal(teachingWeek(shift(term, n), term), w);
const periods = [
  '08:30',
  '09:20',
  '10:25',
  '11:15',
  '13:30',
  '14:20',
  '15:25',
  '16:15',
  '17:05',
  '18:30',
  '19:20',
  '20:15',
  '21:05',
];
const optics = courses.find((c) => c.name === '高等光学原理');
const meeting = {
  id: 'a',
  date: wed,
  title: '组会',
  time: '13:00',
  end: '13:30',
  note: '线上',
};
const data = {
  items: [meeting],
  calendars: [
    { term: '2026-fall', start: term, fixed: { name: 'A', ids: [optics.id] } },
  ],
};
assert(validDaily(data));
for (const patch of [
  { end: '12:45' },
  { date: '2026-02-29' },
  { time: '25:00' },
  { title: '' },
])
  assert(!validDaily({ ...data, items: [{ ...meeting, ...patch }] }));
assert(!validDaily({ ...data, items: [meeting, meeting] }));
assert(!validDaily({ ...data, calendars: [{ term: 'fall', start: wed }] }));
const events = weekEvents(
  wed,
  term,
  periods,
  45,
  [optics],
  [meeting, { ...meeting, end: undefined, id: 't' }],
);
assert.equal(events.length, 3);
assert.deepEqual(
  events.map((e) => [e.date, e.time, e.end]),
  [
    ['2026-10-19', '08:30', '11:10'],
    [wed, '13:00', '13:30'],
    [wed, '13:30', '16:10'],
  ],
);
assert(!overlaps(events[1], events[2]));
assert(overlaps({ ...events[1], end: '13:31' }, events[2]));
assert.equal(
  weekEvents(shift(term, 35), term, periods, 45, [optics], []).length,
  0,
);
assert.equal(weekEvents(wed, '', periods, 45, [optics], [meeting]).length, 1);
const blocks = timetableBlocks([...events, { ...events[2] }]);
assert.equal(blocks.length, 2);
assert.equal(blocks[1].members.length, 2);
console.log(
  'PASS campus clock, weeks, multiple lessons, breaks, conflicts, personal entries and backup validation',
);

const sunday = '2026-10-25';
const task = { ...meeting, end: undefined, date: '2026-10-26' };
const stale = { ...task, id: 'late', date: '2026-10-18' };
const after = { ...task, id: 'far', date: '2026-11-01' };
assert.deepEqual(
  deadlineWindow([meeting, stale, task, after], sunday, sunday),
  [stale, task],
);
assert.deepEqual(
  deadlineWindow([{ ...stale, done: true }, task], sunday, sunday),
  [task],
);
const following = weekEvents(task.date, term, periods, 45, [optics], []);
assert.equal(upcomingEvent(sunday, events, following).date, task.date);
assert.equal(
  upcomingEvent(sunday, events, [{ ...events[0], date: '2026-11-02' }]),
  undefined,
);
assert.equal(upcomingEvent(sunday, events, []), undefined);
console.log('PASS Sunday deadlines, overdue carryover, next week and horizon');

const move = {
  term: '2026-fall',
  courseId: optics.id,
  original: wed,
  start: 5,
  end: 7,
  kind: 'move',
  date: '2026-11-01',
  from: 3,
  to: 4,
  room: '科研楼',
};
const extra = { ...move, kind: 'extra', date: '2026-10-25' };
const cancel = { ...move, kind: 'cancel' };
const changed = (date, changes, selected = [optics]) =>
  weekEvents(date, term, periods, 45, selected, [], changes);
assert(validDaily({ ...data, changes: [move, extra] }));
for (const changes of [
  [move, cancel],
  [{ ...move, from: 0 }],
  [{ ...move, to: 14 }],
  [{ ...move, date: '2026-02-30' }],
  [null],
])
  assert(!validDaily({ ...data, changes }));
assert.deepEqual(
  changed(wed, [move]).map((e) => e.date),
  ['2026-10-19'],
);
assert.deepEqual(
  changed(move.date, [move]).map((e) => e.date),
  ['2026-10-26', '2026-10-28', '2026-11-01'],
);
assert.equal(changed(move.date, [move]).at(-1).end, '12:00');
assert.equal(changed(move.date, [move], []).length, 0);
assert.equal(changed(wed, [extra]).length, 3);
const edited = replaceChange([move, extra], cancel);
assert.deepEqual(
  changed(wed, edited).map((e) => e.date),
  ['2026-10-19', '2026-10-25'],
);
assert.equal(changed(wed, replaceChange(edited, cancel, true)).length, 3);
console.log(
  'PASS single occurrence, cross-week move, cancellation, makeup, restore and malformed backup',
);
