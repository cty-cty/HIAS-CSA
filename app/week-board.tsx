import {navigateEmpty} from './course-window'
import { useState, useMemo } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  List,
  Maximize2,
  MapPin,
  TriangleAlert,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { TimeSlot } from './catalog-navigation';

type EventTime = {
  dayIndex: number;
  start: number;
  end: number;
  weeks: number[];
  room: string;
};
type Item = {
  id: string;
  name: string;
  teacher: string;
  schedules: EventTime[];
};
type Meeting = { course: Item; time: EventTime };
type Group = { start: number; end: number; meetings: Meeting[] };
const days = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const periods = Array.from({ length: 13 }, (_, i) => i + 1);
const range = (start: number, end: number) =>
  start === end ? start : start + '–' + end;
function collectWeek(courses: Item[], week: number) {
  return days.map((_, d) => {
    const events = courses
      .flatMap((course) =>
        course.schedules
          .filter((s) => s.dayIndex === d && s.weeks.includes(week))
          .map((time) => ({ course, time })),
      )
      .sort((a, b) => a.time.start - b.time.start || a.time.end - b.time.end);
    const groups: Group[] = [];
    // Keep intersecting intervals in one selectable block. Separate meetings of
    // the same course never create a self-conflict.
    for (const meeting of events) {
      const { start, end } = meeting.time;
      const last = groups.at(-1);
      if (!last || last.end < start)
        groups.push({ start, end, meetings: [meeting] });
      else {
        last.end = Math.max(last.end, end);
        last.meetings.push(meeting);
      }
    }
    return groups;
  });
}
function clashes(group: Group) {
  return group.meetings.flatMap(({ course: a, time: t }, i) =>
    group.meetings
      .slice(i + 1)
      .filter(({ course: b, time: u }) => a.id !== b.id && t.end >= u.start)
      .map(({ time: u }) => range(u.start, Math.min(t.end, u.end)) + ' 节'),
  );
}
type Props = {
  current: number | null;
  today: number;
  period: number;
  progress: number;
  clock: string;
  gaps: string[];
  week: number;
  move: (w: number) => void;
  courses: Item[];
  inspect: (id: string) => void;
  find: (time: TimeSlot) => void;
  color: (id: string) => string[];
  enlarge?: () => void;
};
export function WeekBoard({
  current,
  today,
  period,
  progress,
  clock,
  gaps,
  week,
  move,
  courses,
  inspect,
  find,
  color,
  enlarge,
}: Props) {
  const [agenda, setAgenda] = useState(false);
  const [active, setActive] = useState<{ day: number; group: Group } | null>(
    null,
  );
  const weekPlan = useMemo(() => collectWeek(courses, week), [courses, week]);
  const meetings = weekPlan.flatMap((groups) =>
    groups.flatMap((g) => g.meetings),
  );
  const unknown = courses.filter((c) => !c.schedules.length);
  const firstFree=weekPlan.flatMap((groups,d)=>periods.filter(n=>!groups.some(g=>g.start<=n&&g.end>=n)).map(n=>d+'-'+n))[0]
  const busyDays = weekPlan.filter((groups) => groups.length).length;
  function visit(id: string) {
    setActive(null);
    inspect(id);
  }
  function line({ course, time }: Meeting, i: number) {
    return (
      <button
        key={course.id + '-' + i}
        className="agenda-row"
        onClick={() => visit(course.id)}
      >
        <b>{range(time.start, time.end)} 节</b>
        <span>
          {course.name}
          <small>
            {course.teacher}　{time.room || '教室待定'}
          </small>
        </span>
        <ChevronRight size={15} />
      </button>
    );
  }
  return (
    <div className="week-board">
      {today >= 0 && (
        <div className="today-strip">
          <b>
            {days[today]} {clock}
          </b>
          {period > 0 && (
            <span>
              第 {period} 节 <progress value={progress} max={1} />
            </span>
          )}
          {gaps.length > 0 && <span>今日空档　{gaps.join('　')}</span>}
        </div>
      )}
      <div className="board-tools">
        <div className="week-picker">
          <button
            aria-label="上一教学周"
            disabled={week === 1}
            onClick={() => move(week - 1)}
          >
            <ChevronLeft />
          </button>
          <select
            aria-label="查看周次"
            value={week}
            onChange={(e) => move(Number(e.target.value))}
          >
            {Array.from({ length: 20 }, (_, i) => (
              <option key={i} value={i + 1}>
                第 {i + 1} 周{current === i + 1 ? '（本周）' : ''}
              </option>
            ))}
          </select>
          <button
            aria-label="下一教学周"
            disabled={week === 20}
            onClick={() => move(week + 1)}
          >
            <ChevronRight />
          </button>
        </div>
        {current && current !== week && (
          <button className="today-reset" onClick={() => move(current)}>
            回到本周
          </button>
        )}
        <span className="board-count">
          {busyDays} 天上课，共 {meetings.length} 次
        </span>
        <div className="board-modes">
          <button aria-pressed={!agenda} onClick={() => setAgenda(false)}>
            <CalendarDays />
            周视图
          </button>
          <button aria-pressed={agenda} onClick={() => setAgenda(true)}>
            <List />
            日程
          </button>
          {enlarge && (
            <button
              className="zoom-board"
              aria-label="展开完整课表"
              title="展开完整课表"
              onClick={enlarge}
            >
              <Maximize2 />
            </button>
          )}
        </div>
      </div>
      {unknown.length > 0 && (
        <div className="unscheduled">
          <span>排课待定</span>
          {unknown.map((c) => (
            <button key={c.id} onClick={() => visit(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
      )}
      {!meetings.length && (
        <p className="empty-week">
          {courses.length ? '本周暂无已知排课。' : '还没有选课。'}
          选择空白节次查找本周可选课程。
        </p>
      )}
      {!agenda&&meetings.length>0&&<p className="window-hint">点空白节次找课，可延长时段。方向键切换空格。按整门课检查冲突。</p>}
      {agenda && meetings.length > 0 ? (
        <div className="agenda">
          {weekPlan.map(
            (groups, d) =>
              groups.length > 0 && (
                <section key={d}>
                  <h3>{days[d]}</h3>
                  {groups.map((group) => (
                    <div key={group.start}>
                      {clashes(group).length > 0 && (
                        <p className="agenda-alert">
                          {[...new Set(clashes(group))].join('、')} 有冲突
                        </p>
                      )}
                      {group.meetings.map(line)}
                    </div>
                  ))}
                </section>
              ),
          )}
        </div>
      ) : (
        <>
          <div className="week-matrix">
            <span>节次</span>
            {days.map((day, index) => (
              <span
                data-today={today === index}
                key={day}
                className={index >= 5 ? 'weekend' : ''}
              >
                {day}
              </span>
            ))}
            {periods.map((n) => (
              <span
                data-today={period === n}
                key={n}
                style={{ gridRow: n + 1, gridColumn: 1 }}
              >
                {n}
              </span>
            ))}
            {weekPlan.map((groups, dayIndex) =>
              periods.map((n) => {
                const group = groups.find((g) => g.start <= n && g.end >= n);
                const pos = { gridColumn: dayIndex + 2, gridRow: n + 1 };
                if (!group)
                  return (
                    <button
                      key={n}
                      className="timetable-cell empty-period"
                      onKeyDown={navigateEmpty}
                      tabIndex={firstFree===dayIndex+'-'+n?0:-1}
                      data-window-cell={dayIndex+'-'+n}
                      style={pos}
                      aria-label={`查找第${week}周${days[dayIndex]}第${n}节课程`}
                      onClick={() => find({ week, dayIndex, start: n, end: n })}
                    />
                  );
                if (n !== group.start) return null;
                const { course, time } = group.meetings[0];
                const conflicts = [...new Set(clashes(group))];
                const names = [
                  ...new Set(group.meetings.map((e) => e.course.name)),
                ];
                const [bg, fg] = color(course.id);
                const title =
                  days[dayIndex] +
                  ' ' +
                  range(n, group.end) +
                  ' 节 ' +
                  names.join('、') +
                  (conflicts.length
                    ? '，冲突时段 ' + conflicts.join('、')
                    : '');
                return (
                  <button
                    className={
                      'week-event' + (conflicts.length ? ' collision' : '')
                    }
                    key={n}
                    aria-label={title}
                    title={title}
                    data-now={
                      today === dayIndex && period >= n && period <= group.end
                    }
                    data-length={group.end - n + 1}
                    style={{
                      ...pos,
                      gridRow: `${n + 1}/${group.end + 2}`,
                      backgroundColor: conflicts.length ? '#fff0ee' : bg,
                      color: conflicts.length ? '#a33631' : fg,
                    }}
                    onClick={() =>
                      names.length > 1 || group.meetings.length > 1
                        ? setActive({ day: dayIndex, group })
                        : visit(course.id)
                    }
                  >
                    {conflicts.length ? (
                      <>
                        <strong>
                          <TriangleAlert size={14} />
                          {
                            new Set(group.meetings.map((e) => e.course.id)).size
                          }{' '}
                          门<wbr />
                          冲突
                        </strong>
                        <small>{conflicts.join('、')}</small>
                        {names.map((name) => (
                          <span key={name}>{name}</span>
                        ))}
                      </>
                    ) : (
                      <>
                        <strong>{course.name}</strong>
                        <small>
                          <MapPin size={12} />
                          {time.room || '待定'}
                        </small>
                        <span>{course.teacher}</span>
                      </>
                    )}
                  </button>
                );
              }),
            )}
          </div>
          <p className="board-hint">
            点空白节次找课，点课程查看详情。
            {meetings.length > 0 && '切换到日程可查看完整课名。'}
          </p>
        </>
      )}
      <Dialog
        open={!!active}
        onOpenChange={(open) => {
          if (!open) setActive(null);
        }}
      >
        <DialogContent className="day-dialog">
          {active && (
            <>
              <DialogHeader>
                <DialogTitle>
                  第 {week} 周 · {days[active.day]}
                </DialogTitle>
                <DialogDescription>
                  重叠时段为{' '}
                  {[...new Set(clashes(active.group))].join('、') ||
                    range(active.group.start, active.group.end) + ' 节'}
                  ，选择课程查看详情。
                </DialogDescription>
              </DialogHeader>
              <div>{active.group.meetings.map(line)}</div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
