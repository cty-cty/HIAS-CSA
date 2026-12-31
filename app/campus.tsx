import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
} from 'lucide-react';
import type { TimeSlot } from './catalog-navigation';

export function LakeMark() {
  return (
    <svg
      className="lake-mark"
      viewBox="0 0 320 90"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        fill="#91c5f7"
        opacity=".24"
        d="M0 72Q18 67 36 68T85 60Q111 56 126 61T185 53Q213 38 243 51T291 42L320 27V90H0Z"
      />
      <path
        fill="#103f96"
        opacity=".5"
        d="M0 54Q38 53 77 67L108 70Q146 55 170 62T221 62Q245 54 261 58T301 48L320 39V90H0Z"
      />
      <g fill="none" stroke="#c2e2ff" strokeWidth=".9" opacity=".76">
        <path d="M0 73H320M206 77h47m6 0h26m-91 5h38m65-3h23m-311 0h34m-15 5h60m-31-7h51m24 1h18m4 5h14" />
        <path d="M132 73q6-7 20-7l26-2q22-1 42 4t27 5M147 73q13-12 26 0m4 0q10-16 22 0m4 0q8-9 17 0" />
        <path d="M153 42q4-1 7 3 1-5 7-6m-26 11q4-1 6 2 2-4 6-4M288 67l12-2 9 1 11-3" />
        <path d="M268 11v6m-8 49V28h16v38m-11-38v37m6-37v37" />
        {[0, 1, 2, 3, 4].map((i) => (
          <path
            key={i}
            fill="#275caf"
            d={`M${257 - i} ${27 + 8 * i} q${8 + i} -2 ${11 + i} -9 q3 7 ${11 + i} 9 l2 -1 -3 3 H${258 - i} l-3 -3z`}
          />
        ))}
        <path d="M241 73q10-6 16-5l3-4h17l3 4 12 1 12 4" />
      </g>
    </svg>
  );
}

type Meeting = {
  dayIndex: number;
  start: number;
  end: number;
  weeks: number[];
};
type Entry = { name: string; id: string; schedules: Meeting[] };
const bands = [
  [1, 2],
  [3, 4],
  [5, 7],
  [8, 9],
  [10, 13],
];

export function WeekMap<T extends Entry>({
  family,
  week,
  move,
  courses,
  preview,
  open,
  find,
  inspect,
}: {
  week: number;
  move: (week: number) => void;
  courses: T[];
  family: (course: T) => string;
  preview: T | null;
  open: () => void;
  find: (slot: TimeSlot) => void;
  inspect: (id: string) => void;
}) {
  const incoming =
    preview && !courses.some((c) => c.id === preview.id) ? preview : null;
  const previewClash =
    incoming &&
    incoming.schedules.some(
      (s) =>
        s.weeks.includes(week) &&
        courses.some(
          (c) =>
            family(c) !== family(incoming) &&
            c.schedules.some(
              (t) =>
                t.dayIndex === s.dayIndex &&
                t.weeks.includes(week) &&
                s.start <= t.end &&
                t.start <= s.end,
            ),
        ),
    );
  return (
    <section className="week-map">
      <div className="side-line">
        <button className="side-title" onClick={open}>
          <CalendarDays />
          我的课表
          <ArrowUpRight />
        </button>
        <div className="week-move">
          <button
            aria-label="上一周"
            disabled={week <= 1}
            onClick={() => move(week - 1)}
          >
            <ChevronLeft />
          </button>
          第 {week} 周
          <button
            aria-label="下一周"
            disabled={week >= 20}
            onClick={() => move(week + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="week-cells">
        <span>节次</span>
        {Array.from('一二三四五六日').map((d) => (
          <span key={d}>{d}</span>
        ))}
        {bands.map(([start, end]) => (
          <div key={start} className="week-strip">
            <span>
              {start}–{end}
            </span>
            {Array.from('一二三四五六日').map((d, dayIndex) => {
              const hit = (s: Meeting) =>
                s.dayIndex === dayIndex &&
                s.weeks.includes(week) &&
                start <= s.end &&
                end >= s.start;
              const occupied = courses.filter((c) => c.schedules.some(hit));
              const candidate =
                preview?.schedules.some(hit) &&
                !courses.some((c) => c.id === preview.id);
              const previewConflict =
                candidate &&
                preview &&
                occupied.some(
                  (c) =>
                    family(c) !== family(preview) &&
                    c.schedules.some(
                      (t) =>
                        hit(t) &&
                        preview.schedules.some(
                          (s) => hit(s) && s.start <= t.end && t.start <= s.end,
                        ),
                    ),
                );
              const overlap = occupied.some((c, i) =>
                occupied
                  .slice(i + 1)
                  .some((other) =>
                    c.schedules.some(
                      (s) =>
                        hit(s) &&
                        other.schedules.some(
                          (t) => hit(t) && s.start <= t.end && t.start <= s.end,
                        ),
                    ),
                  ),
              );
              const label = `第${week}周 周${d} 第${start}–${end}节 ${occupied.map((c) => c.name).join('、') || '找课'}`;
              return (
                <button
                  key={d}
                  aria-label={label}
                  data-window-cell={occupied.length ? undefined : dayIndex + '-' + start}
                  title={label}
                  className={
                    overlap || previewConflict
                      ? 'busy clash'
                      : occupied.length
                        ? 'busy'
                        : candidate
                          ? 'peek'
                          : ''
                  }
                  onClick={() =>
                    occupied.length > 1
                      ? open()
                      : occupied.length
                        ? inspect(occupied[0].id)
                        : find({ dayIndex, week, start, end })
                  }
                >
                  {overlap || previewConflict ? '!' : null}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="map-key">
        <span>已选</span>
        <span>预览</span>
        <span>
          {previewClash
            ? '本周有冲突'
            : incoming && !incoming.schedules.length
              ? '排课待定'
              : incoming &&
                  !incoming.schedules.some((s) => s.weeks.includes(week))
                ? '本周无排课'
                : '点空档找课'}
        </span>
      </div>
    </section>
  );
}
