import type { Course } from './course-explorer';
import { courseFamilyKey } from './credit-model';

export const sectionNumber = (c: Course) => c.name.match(/-(\d+班)/)?.[1] ?? '';
export const courseTitle = (c: Course) =>
  c.name.split(/-\d+班/)[0].replace(/^英语A$/, '英语 A');
export const sectionKey = (c: Course) =>
  JSON.stringify([courseFamilyKey(c), courseTitle(c)]);
function group(courses: Course[], key: (c: Course) => string) {
  const map = new Map<string, Course[]>();
  for (const c of courses) {
    const k = key(c);
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(c);
  }
  return map;
}
export function sectionFamilies(courses: Course[]) {
  const families = group(courses.filter(sectionNumber), sectionKey);
  for (const [key, items] of families) {
    if (items.length < 2) families.delete(key);
    else
      items.sort((a, b) =>
        sectionNumber(a).localeCompare(sectionNumber(b), 'zh', {
          numeric: true,
        }),
      );
  }
  return families;
}
export function slots(courses: Course[]) {
  return [
    ...group(courses, (c) =>
      c.schedules.length
        ? JSON.stringify(
            c.schedules
              .map((s) => [
                s.dayIndex,
                s.start,
                s.end,
                [...s.weeks].sort((a, b) => a - b),
                s.periodText && !s.start ? s.periodText : '',
              ])
              .sort((a, b) =>
                JSON.stringify(a).localeCompare(JSON.stringify(b)),
              ),
          )
        : c.id,
    ).values(),
  ];
}
