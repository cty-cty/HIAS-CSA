import assert from 'node:assert/strict';
import {
  createCatalogNavigation,
  catalogNavigationReducer,
  matchesPlanScope,
  previewWeek,
} from '../app/catalog-navigation.ts';
let state = createCatalogNavigation('autumn');
state = catalogNavigationReducer(state, {
  type: 'patch',
  patch: {
    query: '光学',
    scope: 'core',
    onlyNoConflict: true,
    visibleCount: 48,
  },
});
state = catalogNavigationReducer(state, {
  type: 'patch',
  patch: { scrollY: 620 },
});
assert.equal(state.current.visibleCount, 48);
state = catalogNavigationReducer(state, { type: 'selected', scrollY: 630 });
assert.equal(state.current.onlySelected, true);
assert.equal(state.current.query, '光学');
state = catalogNavigationReducer(state, { type: 'browse' });
assert.equal(state.current.onlySelected, false);
assert.equal(state.restoreY, 630);
assert.equal(state.current.visibleCount, 48);
state = catalogNavigationReducer(state, {
  type: 'term',
  termId: 'spring',
  scrollY: 700,
});
assert.equal(state.current.query, '');
state = catalogNavigationReducer(state, {
  type: 'patch',
  patch: { query: '数学' },
});
state = catalogNavigationReducer(state, {
  type: 'term',
  termId: 'autumn',
  scrollY: 100,
});
assert.equal(state.current.query, '光学');
assert.equal(state.current.scope, 'core');
assert.equal(state.restoreY, 700);
state = catalogNavigationReducer(state, { type: 'reset' });
assert.equal(state.current.query, '');
assert.equal(state.current.scope, 'all');
assert.equal(state.terms.spring.query, '数学');
const plan = { coreCourses: ['核心'], professionalCourses: ['专业', '核心'] };
assert.equal(matchesPlanScope({ name: '核心' }, plan, 'core'), true);
assert.equal(matchesPlanScope({ name: '其他' }, plan, 'core'), false);
assert.equal(matchesPlanScope({ name: '专业' }, plan, 'professional'), true);
assert.equal(matchesPlanScope({ name: '其他' }, plan, 'all'), true);
console.log('目录导航回归通过：筛选保留、已选返回、学期隔离、分页与方案范围。');

state = catalogNavigationReducer(state, {
  type: 'patch',
  patch: { query: '原目录', visibleCount: 48 },
});
state = catalogNavigationReducer(state, {
  type: 'focus',
  scope: 'core',
  scrollY: 555,
});
assert.equal(state.current.query, '');
assert.equal(state.current.scope, 'core');
assert.equal(state.returnBrowse.query, '原目录');
state = catalogNavigationReducer(state, { type: 'return' });
assert.equal(state.current.query, '原目录');
assert.equal(state.current.visibleCount, 48);
assert.equal(state.restoreY, 555);
console.log('培养快捷入口返回原目录测试通过。');

state = catalogNavigationReducer(state, {
  type: 'focus',
  scope: 'professional',
  scrollY: 123,
});
state = catalogNavigationReducer(state, {
  type: 'term',
  termId: 'spring',
  scrollY: 0,
});
state = catalogNavigationReducer(state, {
  type: 'term',
  termId: 'autumn',
  scrollY: 0,
});
assert.equal(state.returnBrowse.query, '原目录');
state = catalogNavigationReducer(state, { type: 'return' });
assert.equal(state.current.query, '原目录');
console.log('学期间快捷入口返回状态保持通过。');

const timeFilter = { week: 3, dayIndex: 1, start: 5, end: 7 };
state = catalogNavigationReducer(state, { type: 'reset' });
state = catalogNavigationReducer(state, {
  type: 'patch',
  patch: { slot: timeFilter, visibleCount: 48 },
});
state = catalogNavigationReducer(state, {
  type: 'focus',
  scope: 'all',
  scrollY: 220,
});
state = catalogNavigationReducer(state, {
  type: 'patch',
  patch: { degreeGap: true },
});
assert.equal(state.current.slot, undefined);
state = catalogNavigationReducer(state, { type: 'selected', scrollY: 100 });
state = catalogNavigationReducer(state, { type: 'browse' });
assert.equal(state.current.degreeGap, true);
state = catalogNavigationReducer(state, { type: 'return' });
assert.equal(state.current.degreeGap, undefined);
assert.deepEqual(state.current.slot, timeFilter);
assert.equal(state.current.visibleCount, 48);
assert.equal(state.restoreY, 220);
state = catalogNavigationReducer(state, {
  type: 'patch',
  patch: { slot: undefined },
});
assert.equal(state.current.visibleCount, 24);
console.log('时段、学分缺口及分页往返通过。');

const prefs = { sort: 'high', credits: '3', exam: 'closed' };
state = catalogNavigationReducer(state, { type: 'patch', patch: prefs });
state = catalogNavigationReducer(state, {
  type: 'focus',
  scope: 'professional',
  scrollY: 260,
});
assert.equal(state.current.exam, undefined);
state = catalogNavigationReducer(state, { type: 'return' });
for (const [key, value] of Object.entries(prefs))
  assert.deepEqual(state.current[key], value);
state = catalogNavigationReducer(state, { type: 'reset' });
assert.equal(state.current.sort, undefined);
assert.equal(state.current.credits, undefined);
assert.equal(state.current.exam, undefined);
console.log('排序、考核、学分筛选恢复及重置通过。');

const classes = [{ weeks: [2, 4, 7] }, { weeks: [4, 7, 9] }];
assert.equal(previewWeek(15, classes, []), 7);
assert.equal(previewWeek(4, classes, []), 4);
assert.equal(previewWeek(4, classes, [9]), 9);
assert.equal(previewWeek(3, [], []), 3);
assert.equal(previewWeek(5, [{ weeks: [0, 21] }], []), 5);
assert.equal(previewWeek(3, [{ weeks: [2, 4] }], []), 2);
console.log('试排周次验证通过');
