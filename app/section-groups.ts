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

// Match every token against one section so a teacher and a day cannot come from different classes.
export function courseSearch(query: string) {
  const words = query
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(/英语\s+([a-z])(?=\s|$)/g, '英语$1')
    .replace(/星期([一二三四五六日])/g, '周$1')
    .split(/\s+/)
    .filter(Boolean);
  return (course: Course) => {
    if (!words.length) return true;
    const fields = [
      course.name,
      course.englishName,
      course.code,
      course.teacher,
      course.college,
      course.subject,
      ...course.schedules.flatMap((s) => [s.room, s.day]),
    ]
      .join(' ')
      .normalize('NFKC')
      .toLowerCase();
    return words.every((word) => fields.includes(word));
  };
}
