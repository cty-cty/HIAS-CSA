import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  courseSearch,
  sectionFamilies,
  sectionNumber,
  slots,
} from '../app/section-groups.ts';

const all = JSON.parse(
  readFileSync(new URL('../app/courses.json', import.meta.url), 'utf8'),
);
const families = sectionFamilies(all);
const groups = [...families.values()];
assert.equal(groups.length, 9);
assert.equal(groups.flat().length, 31);
assert.equal(all.length - groups.flat().length + groups.length, 136);
const english = groups.find((g) => g[0].name.startsWith('英语A-'));
assert.deepEqual(
  slots(english).map((g) => g.map(sectionNumber)),
  [
    ['01班', '02班'],
    ['03班', '04班'],
    ['05班', '06班'],
    ['07班', '08班'],
  ],
);
const tennis = groups.find((g) => g[0].name.startsWith('网球-'));
assert.equal(slots(tennis).length, 7);
const [a, b] = english;
const differentWeek = { ...a.schedules[0], weeks: [1, 2] };
const second = { ...differentWeek, dayIndex: 4 };
assert.equal(slots([a, { ...b, schedules: [differentWeek] }]).length, 2);
assert.equal(
  slots([a, { ...b, schedules: [...b.schedules, second] }]).length,
  2,
);
assert.equal(
  slots([
    { ...a, schedules: [second, ...a.schedules] },
    { ...b, schedules: [...b.schedules, second] },
  ]).length,
  1,
);
assert.equal(sectionFamilies(all.filter((c) => !sectionNumber(c))).size, 0);
console.log('目录归并、英语八班、网球七班、周次差异与多时段匹配通过');
assert.equal(all.filter(courseSearch('英语 杨莉')).length, 4);
assert.equal(all.filter(courseSearch('英语 Ａ')).length, 8);
assert.deepEqual(
  all
    .filter(courseSearch('星期四 杨莉 英语'))
    .map(sectionNumber)
    .sort((a, b) => a.localeCompare(b)),
  ['03班', '05班', '07班'],
);
assert.equal(all.filter(courseSearch('英语 杨莉 13-203')).length, 0);
assert.equal(all.filter(courseSearch('英语 杨莉 13-107')).length, 1);
