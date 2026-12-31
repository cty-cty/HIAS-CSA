import {navigateEmpty} from './course-window'
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  GraduationCap,
  CircleCheck,
  TrendingUp,
  ArrowRight,
} from 'lucide-react';
import { sectionNumber } from './section-groups';
import { weekChange } from './plan-book';
import type { Course } from './course-explorer';

const days = Array.from('一二三四五六日');
const periods = Array.from({ length: 13 }, (_, i) => i + 1);
type TrialSwitcher = {
  items: { course: Course; conflict: boolean }[];
  select: (course: Course) => void;
};
function TrialClasses({
  items,
  select,
  candidate,
}: TrialSwitcher & { candidate: Course }) {
  const index = items.findIndex((item) => item.course.id === candidate.id);
  if (items.length < 2 || index < 0) return null;
  const step = (n: number) =>
    select(items[(index + n + items.length) % items.length].course);
  return (
    <div className="trial-classes" aria-label="切换试排班次">
      <button aria-label="试排上一个班" onClick={() => step(-1)}>
        <ChevronLeft />
      </button>
      <label>
        <span>切换试排</span>
        <b>
          {sectionNumber(candidate)} · {candidate.teacher}
        </b>
        <ChevronDown />
        <select
          aria-label="选择试排班次"
          value={candidate.id}
          onChange={(e) => {
            const item = items.find((x) => x.course.id === e.target.value);
            if (item) select(item.course);
          }}
        >
          {items.map(({ course: c, conflict }) => (
            <option key={c.id} value={c.id}>
              {sectionNumber(c)} · {c.teacher} ·{' '}
              {c.schedules
                .map((s) => s.day + ' ' + s.start + '–' + s.end + '节')
                .join('、')}
              {conflict ? ' · 冲突' : ''}
            </option>
          ))}
        </select>
      </label>
      <button aria-label="试排下一个班" onClick={() => step(1)}>
        <ChevronRight />
      </button>
    </div>
  );
}
export function LakePlanner({
  switcher,
  current,
  effective,
  minimum,
  missingRequired,
  conflictCount,
  courses,
  preview,
  clash,
  replacing,
  week,
  move,
  open,
  detail,
  find,
  plan,
  guide,
  add,
  back,
  suggestedWeek,
  total,
  target,
  next,
  credits,
  goals,
  impact,
  openDrafts,
  canCompare,
  availability,
  pending,
  uncertain,backup,pendingTotal,
  cancelPreview,
}: {
  switcher?: TrialSwitcher;
  courses: Course[];
  preview?: Course;
  clash: string;
  replacing?: string;
  current: number | null;
  effective: number;
  minimum: number | null;
  missingRequired: number;
  conflictCount: number;
  week: number;
  move: (n: number) => void;
  open: () => void;
  detail: (c: Course) => void;
  find: (day: number, n: number) => void;
  plan: () => void;
  guide: () => void;
  add: () => void;
  back: () => void;
  suggestedWeek: number;
  total: number;
  target: number | null;
  next: number;
  credits: number;
  goals: [string, number, number | null, () => void][];
  impact: string;
  openDrafts: () => void;
  canCompare: boolean;
  availability: string;
  pending: number;
  uncertain: boolean;backup:()=>void;pendingTotal:number;
  cancelPreview: () => void;
}) {
  const pct = (n: number, max: number) =>
    Math.min(100, (100 * n) / (max || 1)) + '%';
  const ring = (
    <div
      className="hs-ring"
      style={{
        background: target
          ? 'conic-gradient(' +
            '#155f4b' +
            ' ' +
            pct(total, target) +
            ',#dea456 0 ' +
            pct(next, target) +
            ',#e9f0ec 0)'
          : undefined,
      }}
    >
      <div>
        <b>
          {total} {target !== null && <small>/ {target}</small>}
        </b>
        <span>预计累计</span>
      </div>
    </div>
  );
  const semesterLine = (
    <>
      本学期有效 {effective}
      {minimum !== null ? ' / ' + minimum : ''} 分
    </>
  );
  const attention = conflictCount
    ? conflictCount + ' 组冲突'
    : missingRequired
      ? '必修待选 ' + missingRequired + ' 门'
      : '查看明细';
  const events = [...courses, ...(preview ? [preview] : [])]
    .flatMap((c, i) =>
      c.id === replacing
        ? []
        : c.schedules
            .filter(
              (s) =>
                s.dayIndex >= 0 &&
                s.dayIndex < 7 &&
                s.start > 0 &&
                s.start <= 13 &&
                s.weeks.includes(week),
            )
            .map((s) => ({ c, i, s, lane: 0, lanes: 1 })),
    )
    .sort((a, b) => a.s.dayIndex - b.s.dayIndex || a.s.start - b.s.start);
  // Use the same column widths throughout a chain of overlapping meetings.
  for (let first = 0; first < events.length;) {
    const ends: number[] = [];
    const day = events[first].s.dayIndex;
    let last = first;
    while (last < events.length) {
      const event = events[last];
      if (
        event.s.dayIndex !== day ||
        (last > first && event.s.start > Math.max(...ends))
      )
        break;
      const free = ends.findIndex((end) => end < event.s.start);
      event.lane = free < 0 ? ends.length : free;
      ends[event.lane] = event.s.end;
      last++;
    }
    for (let j = first; j < last; j++) events[j].lanes = ends.length;
    first = last;
  }
  const previous = replacing
    ? courses.find((c) => c.id === replacing)
    : undefined;
  const firstFree=days.flatMap((_,d)=>periods.filter(n=>!events.some(e=>e.s.dayIndex===d&&e.s.start<=n&&e.s.end>=n)).map(n=>d+'-'+n))[0]
  const occupied = new Set(events.map((e) => e.s.dayIndex));
  const weekdays = (indices: number[]) =>
    indices.map((i) => '周' + days[i]).join('、');
  const free = days.flatMap((_, i) => (occupied.has(i) ? [] : [i]));
  const change = preview ? weekChange(courses, preview, replacing, week) : null;
  const delta =
    change &&
    [
      change.added.length ? '新增' + weekdays(change.added) : '',
      change.freed.length ? '腾出' + weekdays(change.freed) : '',
    ]
      .filter(Boolean)
      .join('，');
  return (
    <aside className="hs-side">
      <div className="term-progress">
        <div>
          <button className="studio-total" onClick={plan}>
            <b>已选</b>　{courses.length} 门 · {credits} 学分
          </button>
          <button onClick={openDrafts}>
            {canCompare ? '方案对比' : '管理方案'} ↗
          </button>
        </div>
        {minimum !== null && minimum > 0 && (
          <div className="term-meter">
            <i style={{ width: pct(effective, minimum) }} />
          </div>
        )}
        <button onClick={plan}>
          <span>{semesterLine}</span>
          <span>{attention} ›</span>
        </button>
      </div>
      <div className="j-plan"><button onClick={guide}>培养累计 <b>{total}{target!==null?' / '+target:' 分'}</b></button><span data-risk={conflictCount>0}>{conflictCount} 组{pendingTotal?'已知':''}冲突{pendingTotal?' · '+pendingTotal+' 待排':''}</span><button onClick={backup}>备份</button></div>
      <div className="hs-box hs-week">
        <div className="hs-head">
          <button onClick={open}>
            <CalendarDays />
            {replacing ? '换班预览' : preview ? '试排课表' : '我的课表'}
          </button>
          {preview && (
            <button className="stop-trial" onClick={cancelPreview}>
              退出试排
            </button>
          )}
          <div className="hs-picker">
            <button
              aria-label="上一周"
              disabled={week <= 1}
              onClick={() => move(week - 1)}
            >
              <ChevronLeft />
            </button>
            <select
              aria-label="试排周次"
              value={week}
              onChange={(e) => move(Number(e.target.value))}
            >
              {Array.from({ length: 20 }, (_, i) => i + 1).map((w) => (
                <option key={w} value={w}>
                  {w === current ? '本周 ' : '第 '}
                  {w} 周
                </option>
              ))}
            </select>
            <button
              aria-label="下一周"
              disabled={week >= 20}
              onClick={() => move(week + 1)}
            >
              <ChevronRight />
            </button>
            <button aria-label="展开完整课表" onClick={open}>
              <Maximize2 />
            </button>
          </div>
        </div>
        {preview && switcher && (
          <TrialClasses {...switcher} candidate={preview} />
        )}
        <div
          aria-live="polite"
          className="hs-look"
          data-preview={!!preview}
          data-clash={!!clash}
        >
          {preview ? (
            <>
              <button onClick={() => detail(preview)}>
                {replacing ? '换班试排' : '试排'}　<b>{preview.name}</b>
              </button>
              {suggestedWeek !== week && (
                <button
                  className="jump-week"
                  onClick={() => move(suggestedWeek)}
                >
                  {clash ? '查看冲突' : '查看上课'} · 第 {suggestedWeek} 周
                </button>
              )}
              <span className={clash || pending ? 'hs-warn' : ''}>
                {clash
                  ? clash +
                    (pending ? ' · 另有 ' + pending + ' 门排课待定' : '')
                  : (suggestedWeek !== week &&
                    !events.some((e) => e.c === preview)
                      ? '本周无课 · '
                      : '') + availability}
              </span>
            </>
          ) : (
            <>
              <button onClick={open}>查看完整课表与日程</button>
              {current && current !== week && (
                <button className="jump-week" onClick={() => move(current)}>
                  回到本周
                </button>
              )}
            </>
          )}
        </div>
        {preview && (
          <section className="hs-under" aria-label="试排课程安排">
            {previous && (
              <p className="trial-previous">
                原班　{sectionNumber(previous) || previous.name} ·{' '}
                {previous.teacher} ·{' '}
                {previous.schedules
                  .map((s) => s.day + ' ' + s.start + '–' + s.end + ' 节')
                  .join('、')}
              </p>
            )}
            {preview.schedules.map((s, i) => (
              <div key={i} className="trial-time">
                <b>
                  {s.day} {s.start}
                  {s.start === s.end ? '' : '–' + s.end} 节
                </b>
                <span>{s.weeksText}</span>
                <span>{s.room || '地点待定'}</span>
              </div>
            ))}
            <div className="trial-actions">
              <button className="trial-return" onClick={back}>
                返回选课
              </button>
              <small>
                {preview.credits} 学分
                {preview.schedules.length > 1 ? ' · 全部时段必到' : ''}
              </small>
              <button onClick={add}>
                {clash ? '查看冲突' : replacing ? '换班' : '加入课表'}
              </button>
            </div>
          </section>
        )}
        {!preview&&<p className="window-hint">点空白节次找课，可延长时段。方向键切换空格。</p>}
        <div className="hs-grid">
          <span>节次</span>
          {days.map((d) => (
            <b key={d}>周{d}</b>
          ))}
          {periods.map((n) => (
            <div key={n} style={{ display: 'contents' }}>
              <span>{n}</span>
              {days.map((d, j) => (
                <button
                  style={{ gridRow: n + 1, gridColumn: j + 2 }}
                  key={d}
                  disabled={events.some(e=>e.s.dayIndex===j&&e.s.start<=n&&e.s.end>=n)}
                  onKeyDown={navigateEmpty}
                  tabIndex={firstFree===j+'-'+n?0:-1}
                  data-window-cell={j+'-'+n}
                  aria-label={'查找周' + d + '第' + n + '节课程'}
                  onClick={() => find(j, n)}
                />
              ))}
            </div>
          ))}
          {previous?.schedules.map((s, i) =>
            s.weeks.includes(week) &&
            s.dayIndex >= 0 &&
            s.dayIndex < 7 &&
            s.start > 0 &&
            s.end <= 13 &&
            !events.some(
              (e) =>
                e.s.dayIndex === s.dayIndex &&
                e.s.start <= s.end &&
                e.s.end >= s.start,
            ) ? (
              <del
                key={'prior' + i}
                className="prior-slot"
                style={{
                  gridColumn: s.dayIndex + 2,
                  gridRow: s.start + 1 + '/' + (s.end + 2),
                }}
              >
                原班 {sectionNumber(previous) || previous.name} {s.room}
              </del>
            ) : null,
          )}
          {events.map(({ c, i, s, lane, lanes }, k) => {
            const multiple = lanes > 1;
            const name = c.name.replace(/-0?(\d+)班-.+$/, '$1班');
            return (
              <button
                key={k}
                title={c.name + ' ' + s.room}
                aria-label={
                  c.name +
                  ' 周' +
                  days[s.dayIndex] +
                  ' 第' +
                  s.start +
                  '至' +
                  s.end +
                  '节 ' +
                  s.room
                }
                className={
                  'hs-event hs-c' + (i % 6) + (c === preview ? ' hs-ghost' : '')
                }
                style={{
                  gridColumn: s.dayIndex + 2,
                  gridRow: s.start + 1 + '/' + Math.min(15, s.end + 2),
                  ...(multiple
                    ? {
                        marginLeft: 'calc(' + (100 * lane) / lanes + '% + 1px)',
                        marginRight:
                          'calc(' +
                          (100 * (lanes - lane - 1)) / lanes +
                          '% + 1px)',
                        paddingInline: 0,
                      }
                    : {}),
                }}
                onClick={() => (multiple && !preview ? open() : detail(c))}
              >
                <b>
                  {multiple &&
                  preview &&
                  events.some(
                    (other) =>
                      other.c === preview &&
                      other.s.dayIndex === s.dayIndex &&
                      other.s.start <= s.end &&
                      other.s.end >= s.start,
                  )
                    ? c === preview
                      ? '试排'
                      : '已选'
                    : multiple && name.length > 4
                      ? name.slice(0, 3) + '…'
                      : name}
                </b>
                {!multiple && name.length <= 8 && s.end - s.start >= 1 && (
                  <small>{s.room}</small>
                )}
              </button>
            );
          })}
        </div>
        <div className="week-summary" aria-live="polite">
          <b>
            第 {week} 周 · {occupied.size} 天有课
          </b>
          {preview && (
            <span>{uncertain ? '按已排时段统计' : delta || '上课日不变'}</span>
          )}
          {uncertain ? (
            <small>有排课待定的课程，仅统计已知时段</small>
          ) : (
            free.length > 0 &&
            occupied.size > 0 && <small>空闲日　{weekdays(free)}</small>
          )}
        </div>
      </div>
      <div className="hs-box hs-progress">
        <div className="hs-head">
          <button onClick={guide}>
            <GraduationCap />
            培养进度
          </button>
          <button onClick={plan}>
            我的方案 <ChevronRight />
          </button>
        </div>
        <button className="semester-line" onClick={plan}>
          <span>{semesterLine}</span>
          <span>
            {attention} <ChevronRight size={14} />
          </span>
        </button>
        <div className="hs-body">
          {ring}
          <div>
            {goals.map(([label, n, targetValue, go], i) => {
              if (targetValue === null)
                return (
                  <button key={label} onClick={go}>
                    {label}　{n} 门 · 查看要求
                  </button>
                );
              const max = targetValue;
              return (
                <button className="hs-goal" key={label} onClick={go}>
                  <span>{label}</span>
                  <i>
                    <i
                      style={{
                        width: pct(n, max),
                        background: n < max ? '#c58a43' : undefined,
                      }}
                    />
                  </i>
                  {n} / {max} {i === 2 ? '分' : '门'}
                  {n >= max ? <CircleCheck /> : <ChevronRight />}
                </button>
              );
            })}
          </div>
        </div>
        {preview && (
          <div className="hs-impact">
            <TrendingUp />
            {replacing ? '换班' : '加入'}后累计{' '}
            <b>
              {total} → {next} 学分
            </b>
            <span>{impact}</span>
          </div>
        )}
      </div>
      <button className="hs-full" onClick={open}>
        查看完整课表与日程 <ArrowRight />
      </button>
    </aside>
  );
}
