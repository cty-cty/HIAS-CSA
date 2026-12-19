import assert from 'node:assert/strict';
import {
  weekChange,
  planLoad,
  parseChoices,
  validBook,
} from '../app/plan-book.ts';
const draft = {
  id: 'b',
  name: '方案 B',
  ids: ['one'],
  marks: { one: 'degree' },
};
const shelf = { id: 'a', name: '方案 A', others: [draft] };
const record = {
  book: { fall: shelf },
  selections: { fall: ['two'] },
  marks: { fall: { two: 'non-degree' } },
};
assert.deepEqual(parseChoices(JSON.stringify(record)), record);
assert.equal(parseChoices('bad data'), null);
for (const bad of [
  { id: 'a' },
  { name: '方案 A' },
  { name: ' ' },
  { ids: [null] },
  { marks: { one: 'bad' } },
]) {
  assert.equal(
    validBook({ fall: { ...shelf, others: [{ ...draft, ...bad }] } }),
    false,
  );
}
const morning = { dayIndex: 0, start: 1, end: 3, weeks: [1, 3, 3] };
const evening = { dayIndex: 5, start: 10, end: 12, weeks: [1, 2] };
const load = planLoad([
  { credits: 3, schedules: [morning, evening] },
  { credits: 2, schedules: [{ ...morning, weeks: [1] }] },
  { credits: 1, schedules: [] },
]);
assert.equal(load.credits, 6);
assert.equal(load.pending, 1);
assert.equal(load.early, 2);
assert.equal(load.evening, 2);
assert.equal(load.weekends, 2);
assert.equal(load.peak, 6);
assert.equal(load.cells[0][0].size, 3);
assert.equal(load.cells[1][0].size, 0);
assert.equal(planLoad([]).peak, 0);
console.log('方案备份、冲突去重、多时段和周次统计通过');

const current = { id: 'old', credits: 2, schedules: [morning] };
const swap = { credits: 2, schedules: [evening] };
assert.deepEqual(weekChange([current], swap, 'old', 1), {
  added: [5],
  freed: [0],
});
assert.deepEqual(
  weekChange([current, { ...current, id: 'stay' }], swap, 'old', 1),
  { added: [5], freed: [] },
);
assert.deepEqual(weekChange([current], swap, 'old', 3), {
  added: [],
  freed: [0],
});
assert.deepEqual(
  weekChange(
    [],
    { credits: 3, schedules: [morning, morning, evening] },
    undefined,
    1,
  ),
  { added: [0, 5], freed: [] },
);
console.log('换班前后上课日、同日去重和跨周差异通过');
