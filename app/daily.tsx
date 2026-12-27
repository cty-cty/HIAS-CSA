import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type SubmitEvent,
} from 'react';
import {
  BookOpen,
  Landmark,
  Bell,
  Search,
  CalendarCheck,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ListChecks,
  MapPin,
  Moon,
  Plus,
  Sun,
  UserRound,
  X,
} from 'lucide-react';
import type { Course } from './course-explorer';
import {
  upcomingEvent,
  changeKey,
  replaceChange,
  type Change,
  deadlineWindow,
  dayIndex,
  minutes,
  monday,
  campusTime,
  timetableBlocks,
  overlaps,
  shift,
  teachingWeek,
  weekEvents,
  validDate,
  type DailyData,
  type Entry,
  type Appointment,
} from './daily-model';
import { sectionNumber } from './section-groups';

import { AdjustActions, AdjustFields, ChangeRow, action } from './daily-adjust';
import { Campus } from './daily-campus';
const days = '一二三四五六日';
const short = (day: string) =>
  Number(day.slice(5, 7)) + ' 月 ' + Number(day.slice(8)) + ' 日';
const label = (day: string) => short(day) + ' · 星期' + days[dayIndex(day)];
type Panel =
  | { kind: 'adjust'; x: Change }
  | { kind: 'changes' }
  | { kind: 'detail'; event: Appointment }
  | { kind: 'conflict'; events: Appointment[] }
  | { kind: 'setup' }
  | { kind: 'edit'; task: boolean; item?: Entry; subject?: string }
  | { kind: 'delete'; item: Entry };
type Props = {
  now: Date;
  periods: string[];
  duration: number;
  term: string;
  termLabel: string;
  start: string;
  all: Course[];
  selected: Course[];
  plan: string;
  data: DailyData;
  save: (value: DailyData) => boolean;
  dark: boolean;
  theme: () => void;
  catalog: () => void;
  brand: ReactNode;
  error: boolean;
};
export function Daily({
  now,
  periods,
  duration,
  term,
  termLabel,
  start,
  all,
  selected,
  plan,
  data,
  save,
  dark,
  theme,
  catalog,
  brand,
  error,
}: Props) {
  const { today, time } = campusTime(now);
  const [view, setView] = useState(0),
    [cursor, setCursor] = useState(''),
    [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState<'全部' | '今天' | '逾期' | '近七天'>(
    '全部',
  );
  const [keyword, setKeyword] = useState('');
  const [panel, setPanel] = useState<Panel | null>(null),
    [warning, setWarning] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const date = cursor || today,
    first = monday(date),
    last = shift(first, 6);
  const config = data.calendars.find((t) => t.term === term),
    anchor = config?.start || start;
  const fixed = config?.fixed,
    courses = fixed ? all.filter((c) => fixed.ids.includes(c.id)) : selected;
  const changes = data.changes?.filter((x) => x.term === term) ?? [];
  const week = teachingWeek(date, anchor),
    events = weekEvents(
      date,
      anchor,
      periods,
      duration,
      courses,
      data.items,
      changes,
    );
  const list = events.filter((e) => e.date === date);
  const next = list.find(
    (e) => date > today || (date === today && e.end > time),
  );
  const upcoming =
    date === today && !next
      ? upcomingEvent(
          today,
          events,
          weekEvents(
            shift(first, 7),
            anchor,
            periods,
            duration,
            courses,
            data.items,
            changes,
          ),
        )
      : undefined;
  const featured = next ?? upcoming;
  const active = next && date === today && next.time <= time;
  const delta = next
    ? minutes(active ? next.end : next.time) - minutes(time)
    : 0;
  const collision = (e: Appointment) =>
    events.some((other) => overlaps(e, other));
  const todos = data.items
    .filter((t) => !t.end)
    .sort(
      (a, b) =>
        Number(!!a.done) - Number(!!b.done) ||
        (a.date + a.time).localeCompare(b.date + b.time),
    );
  const lateTask = (t: Entry) => !t.done && t.date + t.time < today + time;
  const tomorrow = shift(today, 1);
  const urgent =
    date === today ? todos.filter((t) => !t.done && t.date <= tomorrow) : [];
  const reminders = urgent.find((t) => !lateTask(t)) ?? urgent.at(-1);
  const tasks =
    view === 2
      ? todos.filter((t) => {
          if (
            ![t.title, t.note]
              .join(' ')
              .toLowerCase()
              .includes(keyword.trim().toLowerCase())
          )
            return false;
          if (filter === '今天') return t.date === today;
          if (filter === '逾期') return lateTask(t);
          if (filter === '近七天')
            return t.date >= today && t.date <= shift(today, 6);
          return true;
        })
      : deadlineWindow(todos, date, today);
  function resetFilters() {
    setFilter('全部');
    setKeyword('');
  }
  function jump(day: string) {
    setView(0);
    setCursor(day === today ? '' : day);
    window.scrollTo(0, 0);
  }
  const selectedDue =
    date === today ? [] : tasks.filter((t) => t.date === date && !t.done);
  const done = tasks.filter((t) => t.done).length;
  const pending = courses.filter(
    (c) =>
      !c.schedules.length ||
      c.schedules.some((s) => !s.start || s.dayIndex < 0 || !s.weeks.length),
  );
  function go(v: number) {
    setView(v);
    if (v === 2) resetFilters();
    if (!v) setCursor('');
    window.scrollTo(0, 0);
  }
  function open(p: Panel) {
    setWarning('');
    setPanel(p);
  }
  useEffect(() => {
    if (panel && !dialog.current?.open) dialog.current?.showModal();
    if (panel) dialog.current?.scrollTo(0, 0);
  }, [panel]);
  function inspect(e: Appointment) {
    if (e.item) open({ kind: 'edit', task: false, item: e.item });
    else open({ kind: 'detail', event: e });
  }
  function close() {
    dialog.current?.close();
    setPanel(null);
  }
  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!panel) return;
    const form = new FormData(e.currentTarget),
      read = (key: string) => {
        const val = form.get(key);
        return typeof val === 'string' ? val.trim() : '';
      };
    if (panel.kind === 'adjust') {
      const x =
        panel.x.kind === 'cancel'
          ? panel.x
          : {
              ...panel.x,
              date: read('date'),
              from: Number(read('from')),
              to: Number(read('to')),
              room: read('room'),
            };
      if (!validDate(x.date) || x.to < x.from)
        return setWarning('请选择有效日期，结束节次不能早于起始节次。');
      if (x.kind !== 'cancel') {
        const target = weekEvents(
          x.date,
          anchor,
          periods,
          duration,
          courses,
          data.items,
          replaceChange(changes, x),
        );
        const moved = target.find((e) => e.change === x);
        if (!moved) return setWarning('课表来源已变化，请重新打开课程。');
        const clash = target.find((e) => overlaps(moved, e));
        if (clash)
          return setWarning(
            '与「' +
              clash.title +
              '」' +
              clash.time +
              '–' +
              clash.end +
              ' 冲突，请更换时间。',
          );
      }
      if (!save({ ...data, changes: replaceChange(data.changes, x) })) return;
      jump(x.kind === 'cancel' ? x.original : x.date);
    } else if (panel.kind === 'setup') {
      const startDate = read('start');
      if (!validDate(startDate) || dayIndex(startDate) !== 0) {
        setWarning('请选择第一教学周的周一。');
        return;
      }
      const mode = read('mode');
      const pin =
        mode === 'pin'
          ? { name: plan, ids: selected.map((c) => c.id) }
          : mode === 'keep'
            ? fixed
            : undefined;
      if (
        !save({
          ...data,
          calendars: [
            ...data.calendars.filter((c) => c.term !== term),
            { term, start: startDate, fixed: pin },
          ],
        })
      )
        return;
      setCursor(teachingWeek(today, startDate) ? '' : startDate);
    } else if (panel.kind === 'delete') {
      if (
        !save({
          ...data,
          items: data.items.filter((t) => t.id !== panel.item.id),
        })
      )
        return;
    } else if (panel.kind === 'edit') {
      const { item, task } = panel;
      const record: Entry = {
        id: item?.id ?? crypto.getRandomValues(new Uint32Array(4)).join('-'),
        title: read('title'),
        date: read('date'),
        time: read('time'),
        note: read('note'),
        ...(task ? { done: item?.done ?? false } : { end: read('end') }),
      };
      if (
        !record.title ||
        !validDate(record.date) ||
        (!task && read('end') <= record.time)
      ) {
        setWarning('请填写标题和日期，结束时间应晚于开始时间。');
        return;
      }
      if (item && !data.items.includes(item)) {
        setWarning('记录已在其他页面更改，请重新打开。');
        return;
      }
      if (
        !save({
          ...data,
          items: [...data.items.filter((t) => t.id !== record.id), record],
        })
      )
        return;
      if (task && view === 2 && !item) resetFilters();
      if (
        task &&
        (view === 1 ||
          (view === 0 && !deadlineWindow([record], date, today).length))
      )
        go(2);
      if (!task) {
        setCursor(record.date === today ? '' : record.date);
        setView(0);
      }
    }
    close();
  }
  const add = () => open({ kind: 'edit', task: false });
  const nav = (
    <nav aria-label="工作台导航">
      {['今日', '周课表', '待办', '选课助手', '校园'].map((v, i) => {
        const Icon = [
          CalendarCheck,
          CalendarDays,
          ListChecks,
          BookOpen,
          Landmark,
        ][i];
        return (
          <button
            key={v}
            className={view === i ? 'on' : ''}
            aria-current={view === i ? 'page' : undefined}
            onClick={() => (i === 3 ? catalog() : go(i))}
          >
            <Icon size={18} />
            {v}
          </button>
        );
      })}
    </nav>
  );
  const source = (
    <div className="source">
      <span>{termLabel} · 课表来源</span>
      <button onClick={() => open({ kind: 'setup' })}>
        {fixed ? '已固定 ' + fixed.name : '跟随 ' + plan} · {courses.length} 门{' '}
        <ChevronRight size={15} />
      </button>
    </div>
  );
  const navWeek = (
    <div className="day-control">
      <button aria-label="上一周" onClick={() => setCursor(shift(date, -7))}>
        <ChevronLeft size={18} />
      </button>
      <button
        aria-label="回到今天"
        className="link"
        onClick={() => setCursor('')}
      >
        今天
      </button>
      <button aria-label="下一周" onClick={() => setCursor(shift(date, 7))}>
        <ChevronRight size={18} />
      </button>
    </div>
  );
  const weekText = week
    ? '第 ' + week + ' 教学周'
    : anchor
      ? '非教学周'
      : '待设置校历';
  const empty =
    date < today
      ? list.length
        ? '当日安排已结束'
        : '这一天没有安排'
      : !courses.length
        ? '还没有选课'
        : !anchor
          ? '设置开学日期'
          : list.length
            ? '当天安排已结束'
            : '这一天没有安排';
  const hero = (
    <section className="hero">
      <div className="cap">
        {upcoming
          ? (upcoming.date === tomorrow ? '明天' : short(upcoming.date)) +
            ' · 星期' +
            days[dayIndex(upcoming.date)]
          : label(date)}
        <i />
        {upcoming ? '下一项安排' : weekText}
      </div>
      <h1>
        {featured?.change &&
          (featured.change.kind === 'extra' ? '补课 · ' : '调课 · ')}
        {featured?.title ?? empty}
      </h1>
      {featured ? (
        <>
          <div className="meta">
            <span>
              <Clock3 size={18} />
              {featured.time}–{featured.end}
            </span>
            <span>
              <MapPin size={18} />
              {featured.note || '地点待定'}
            </span>
            {featured.course && (
              <span>
                <UserRound size={18} />
                {featured.course.teacher}
              </span>
            )}
          </div>
          <button
            onClick={() => (upcoming ? jump(upcoming.date) : inspect(featured))}
          >
            <b>
              {upcoming
                ? upcoming.date === tomorrow
                  ? '查看明天安排'
                  : '查看当天安排'
                : active
                  ? '正在进行'
                  : date === today
                    ? featured.course
                      ? '下一节课'
                      : '下一项安排'
                    : '首项安排'}
              {!upcoming &&
                date === today &&
                ' · ' + delta + ' 分钟后' + (active ? '结束' : '开始')}
              <ChevronRight size={18} />
            </b>
          </button>
        </>
      ) : date < today ? (
        <button onClick={() => jump(today)}>
          <b>
            回到今天 <ChevronRight size={18} />
          </b>
        </button>
      ) : !courses.length ? (
        <button onClick={catalog}>
          <b>
            进入选课助手 <ChevronRight size={18} />
          </b>
        </button>
      ) : !anchor ? (
        <button onClick={() => open({ kind: 'setup' })}>
          <b>设置第一教学周</b>
        </button>
      ) : (
        <button onClick={() => jump(shift(date, 1))}>
          <b>
            查看下一天 <ChevronRight size={18} />
          </b>
        </button>
      )}
    </section>
  );
  function eventRow(e: Appointment) {
    const past = e.date < today || (e.date === today && e.end <= time);
    return (
      <button
        type="button"
        key={e.item?.id || e.course?.id + '-' + e.time + e.note}
        className={
          'event ' + (e === next ? 'live' : past ? 'past' : e.item ? 'lab' : '')
        }
        onClick={() => inspect(e)}
      >
        <time>
          {e.time}
          <small>{e.end}</small>
        </time>
        <i />
        <span>
          <strong>
            {e.change && (e.change.kind === 'extra' ? '补课 · ' : '调课 · ')}
            {e.title}
          </strong>
          <small>
            {e.note || '地点待定'}　·　
            {e.course
              ? e.course.teacher + ' ' + sectionNumber(e.course)
              : '个人日程'}
            {collision(e) && <b className="danger"> · 时间冲突</b>}
          </small>
        </span>
        <ChevronRight size={18} />
      </button>
    );
  }
  const history = () => open({ kind: 'changes' });
  const courseName = (x: Change) =>
    all.find((c) => c.id === x.courseId)?.name ?? x.courseId;
  const hidden = changes.filter(
    (x) =>
      x.kind !== 'extra' &&
      x.original === date &&
      courses.some((c) => c.id === x.courseId),
  );
  const records = changes.length > 0 && (
    <button className="record-link" onClick={history}>
      {view === 0 && hidden.length
        ? hidden
            .map(
              (x) =>
                courseName(x) +
                (x.kind === 'cancel' ? ' 本次停课' : ' 调至 ' + short(x.date)),
            )
            .join('、') + ' · '
        : ''}
      调课记录 · {changes.length}
      <ChevronRight size={16} />
    </button>
  );
  const agenda = (
    <section className="panel">
      <div className="spread">
        <h2>
          {date === today ? '今天' : short(date)}的安排
          <small>{list.length} 项</small>
        </h2>
        <button className="link" onClick={() => go(1)}>
          完整课表
          <ChevronRight size={17} />
        </button>
      </div>
      <div className="days">
        {Array.from(days, (s, i) => {
          const x = shift(first, i);
          return (
            <button
              key={x}
              className={x === date ? 'on' : ''}
              aria-pressed={x === date}
              aria-label={label(x)}
              onClick={() => jump(x)}
            >
              {x === today ? '今天' : '周' + s}
              <b>{Number(x.slice(8))}</b>
              <i
                style={{ opacity: events.some((e) => e.date === x) ? 1 : 0 }}
              />
            </button>
          );
        })}
      </div>
      <div>
        {selectedDue.map((t) => (
          <button
            key={t.id}
            className="deadline-hint selected-due"
            onClick={() => open({ kind: 'edit', task: true, item: t })}
          >
            <Bell size={16} />
            <span>{t.time} 截止</span>
            <strong>{t.title}</strong>
            <ChevronRight size={16} />
          </button>
        ))}
        {reminders && (
          <button
            className="deadline-hint"
            data-late={lateTask(reminders)}
            onClick={() => open({ kind: 'edit', item: reminders, task: true })}
          >
            <Bell size={16} />
            <span>
              {lateTask(reminders)
                ? '已逾期'
                : reminders.date === today
                  ? '今天'
                  : '明天'}{' '}
              {reminders.time}
            </span>
            <strong>{reminders.title}</strong>
            <ChevronRight size={16} />
          </button>
        )}
        {list.length ? (
          list.map(eventRow)
        ) : (
          <p className="empty">
            {upcoming ? '今天没有课程或日程' : '暂无日程'}
          </p>
        )}
      </div>
      <div className="spread slot">
        <button className="link" onClick={add}>
          <Plus size={18} />
          添加日程
        </button>
        {navWeek}
      </div>
    </section>
  );
  const todo = (
    <section className="panel">
      <div className="spread">
        <h2>
          {view === 2 ? '我的待办' : date === today ? '近期待办' : '该周待办'}
          <small>
            已完成 {done} / {tasks.length}
          </small>
        </h2>
        <button
          className="circle"
          aria-label="新建待办"
          onClick={() => open({ kind: 'edit', task: true })}
        >
          <Plus size={18} />
        </button>
      </div>
      {view === 2 && (
        <>
          <label className="task-search">
            <Search size={17} />
            <input
              type="search"
              aria-label="搜索待办"
              placeholder="搜索任务、课程或项目"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </label>
          <div className="task-filters">
            {(['全部', '今天', '近七天', '逾期'] as const).map((f) => (
              <button
                key={f}
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>
        </>
      )}
      {view === 0 && date === today && tasks.length > 0 && (
        <small className="range-note">
          未来七天{tasks.some((t) => t.date < today) ? ' · 含此前逾期项' : ''}
        </small>
      )}
      <div className="summary">
        <div
          style={{ width: (100 * done) / Math.max(tasks.length, 1) + '%' }}
        />
      </div>
      {!tasks.length && view === 2 && (filter !== '全部' || keyword) ? (
        <button className="empty" onClick={resetFilters}>
          没有匹配的待办 · 查看全部
        </button>
      ) : (
        !tasks.length && (
          <button
            className="empty"
            onClick={() => open({ kind: 'edit', task: true })}
          >
            添加作业、汇报或考试截止时间
          </button>
        )
      )}
      {tasks
        .filter((t) => expanded || !t.done || (view === 2 && keyword.trim()))
        .map((t) => {
          const late = t.date + t.time < today + time;
          return (
            <div key={t.id} className={'task ' + (t.done ? 'done' : '')}>
              <button
                className="check"
                aria-label={(t.done ? '撤销完成' : '完成') + t.title}
                onClick={() =>
                  save({
                    ...data,
                    items: data.items.map((x) =>
                      x === t ? { ...x, done: !x.done } : x,
                    ),
                  })
                }
              >
                {t.done && <Check size={16} />}
              </button>
              <button
                className="name"
                onClick={() => open({ kind: 'edit', task: true, item: t })}
              >
                <strong>{t.title}</strong>
                <small>{t.note || '个人'}</small>
              </button>
              <div
                className={
                  'due ' +
                  (!t.done && (late || t.date === today) ? 'urgent' : '')
                }
              >
                {t.done ? (
                  '已完成'
                ) : (
                  <>
                    {late ? '逾期 · ' : ''}
                    {t.date === today
                      ? '今天'
                      : t.date === shift(today, 1)
                        ? '明天'
                        : t.date.slice(0, 4) === today.slice(0, 4)
                          ? t.date.slice(5)
                          : t.date}
                    <br />
                    {t.time}
                  </>
                )}
              </div>
            </div>
          );
        })}
      {!!done && !(view === 2 && keyword.trim()) && (
        <button className="link" onClick={() => setExpanded(!expanded)}>
          {expanded ? '收起' : '查看'}已完成的 {done} 项{' '}
          <ChevronRight size={16} />
        </button>
      )}
    </section>
  );
  const board = (
    <section className="panel">
      <div className="week-nav">
        <h2>
          {weekText}
          <small>
            {first.slice(5)} — {last.slice(5)}
          </small>
        </h2>
        {navWeek}
      </div>
      {records}
      <div className="board">
        <span>节</span>
        {Array.from(days, (s, i) => (
          <span className={shift(first, i) === today ? 'now' : ''} key={s}>
            <button
              className="board-date"
              aria-label={'查看' + label(shift(first, i)) + '的安排'}
              onClick={() => jump(shift(first, i))}
            >
              周{s}
              <br />
              {Number(shift(first, i).slice(8))}
            </button>
          </span>
        ))}
        {periods.map((p, i) =>
          Array.from({ length: 8 }, (_, j) => (
            <span key={p + j} style={{ gridRow: i + 2, gridColumn: j + 1 }}>
              {j === 0 ? i + 1 : ''}
            </span>
          )),
        )}
        {timetableBlocks(events).map(({ members, start, end, day }, i) => {
          const e = members[0],
            overlap = members.length > 1;
          if (!e.course) return null;
          return (
            <button
              key={i}
              className={collision(e) ? 'warn' : ''}
              data-hue={courses.indexOf(e.course) % 3}
              style={{
                gridRow: start + 1 + ' / ' + (end + 2),
                gridColumn: day + 2,
              }}
              onClick={() =>
                overlap
                  ? open({ kind: 'conflict', events: members })
                  : inspect(e)
              }
            >
              {overlap
                ? members.length + ' 门冲突'
                : (e.change
                    ? e.change.kind === 'extra'
                      ? '补 · '
                      : '调 · '
                    : '') + e.title}
              <small>{overlap ? '查看' : e.note}</small>
            </button>
          );
        })}
      </div>
      <div className="source">
        点日期看安排，点课程看详情
        <button onClick={() => go(0)}>
          返回今日 <ChevronRight size={15} />
        </button>
      </div>
      {events
        .filter((e) => e.item || collision(e))
        .map((e, i) => (
          <div key={i}>
            <small>{label(e.date)}</small>
            {eventRow(e)}
          </div>
        ))}
    </section>
  );
  const editing = panel?.kind === 'edit' ? panel : null;
  const detail = panel?.kind === 'detail' ? panel.event.course : null;
  return (
    <div className="daily-shell" data-dark={dark}>
      <header>
        <div className="wrap">
          <button className="daily-logo" onClick={() => go(0)}>
            {brand} HIAS <span>研途</span>
          </button>
          {nav}
          <div className="tools">
            <button className="today-clock" onClick={() => go(0)}>
              北京时间 <b>{time}</b>
            </button>
            <button
              className="theme-button"
              aria-label="切换明暗主题"
              onClick={theme}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {error && (
          <p role="alert" className="notice">
            本地保存失败，请检查浏览器存储空间并导出备份。
          </p>
        )}
        {view === 0 ? (
          <>
            {hero}
            {records}
            <div className="daily-columns">
              {agenda}
              {todo}
            </div>
          </>
        ) : view === 1 ? (
          board
        ) : view === 4 ? (
          <Campus />
        ) : (
          todo
        )}
        {view !== 4 && <div className="calendar-source">{source}</div>}
        {view !== 4 && pending.length > 0 && (
          <p className="notice">
            上课时间待定，暂未完整排入课表：
            {pending.map((c) => c.name).join('、')}
          </p>
        )}
        {view !== 4 && fixed && courses.length < fixed.ids.length && (
          <p className="notice">
            部分固定课程在当前数据中未找到，请检查课表来源。
          </p>
        )}
      </main>
      <footer>HIAS 研途 · 本机保存 · 课程以教务通知为准</footer>
      <dialog
        ref={dialog}
        aria-labelledby="daily-title"
        onCancel={() => setPanel(null)}
      >
        {panel && (
          <form
            key={panel.kind}
            onSubmit={submit}
            onChange={() => {
              if (warning) setWarning('');
            }}
          >
            <div className="spread">
              <h2 id="daily-title">
                {detail?.name ??
                  (editing
                    ? (editing.item ? '编辑' : '添加') +
                      (editing.task ? '待办' : '日程')
                    : panel.kind === 'setup'
                      ? '课表来源与校历'
                      : panel.kind === 'conflict'
                        ? '冲突课程'
                        : panel.kind === 'adjust'
                          ? action[panel.x.kind]
                          : panel.kind === 'changes'
                            ? '本学期调课记录'
                            : '确定删除？')}
              </h2>
              <button type="button" aria-label="关闭" onClick={close}>
                <X size={20} />
              </button>
            </div>
            {panel.kind === 'adjust' && (
              <AdjustFields
                x={panel.x}
                name={courseName(panel.x)}
                periods={periods}
                duration={duration}
                warning={warning}
              />
            )}
            {panel.kind === 'changes' && (
              <>
                {[...changes].reverse().map((x) => (
                  <ChangeRow
                    key={changeKey(x)}
                    x={x}
                    name={
                      courseName(x) +
                      (courses.some((c) => c.id === x.courseId)
                        ? ''
                        : '（未在当前课表）')
                    }
                    visit={() => {
                      close();
                      jump(x.kind === 'cancel' ? x.original : x.date);
                    }}
                    restore={() => {
                      if (
                        save({
                          ...data,
                          changes: replaceChange(data.changes, x, true),
                        })
                      ) {
                        close();
                        jump(x.original);
                      }
                    }}
                  />
                ))}
              </>
            )}
            {panel.kind === 'conflict' && (
              <div>{panel.events.map(eventRow)}</div>
            )}
            {detail && (
              <>
                <p>
                  {detail.teacher}　·　{detail.credits} 学分　·　
                  {detail.examMode}
                </p>
                {panel.kind === 'detail' && (
                  <AdjustActions
                    term={term}
                    changes={changes}
                    event={panel.event}
                    edit={(x) => open({ kind: 'adjust', x })}
                    history={history}
                  />
                )}
                <strong>全部上课安排</strong>
                {detail.schedules.map((s, i) => (
                  <p key={i}>
                    {s.day} 第 {s.start}–{s.end} 节　{s.room}
                    <br />
                    {s.weeksText}
                  </p>
                ))}
                <button
                  type="button"
                  className="primary"
                  onClick={() =>
                    open({ kind: 'edit', task: true, subject: detail.name })
                  }
                >
                  添加课程待办
                </button>
              </>
            )}
            {editing && (
              <>
                <label>
                  标题
                  <input
                    name="title"
                    required
                    maxLength={60}
                    defaultValue={editing.item?.title}
                  />
                </label>
                <label>
                  {editing.task ? '所属课程或项目' : '地点'}
                  <input
                    name="note"
                    maxLength={80}
                    defaultValue={editing.item?.note ?? editing.subject}
                  />
                </label>
                <label>
                  日期
                  <input
                    name="date"
                    type="date"
                    min="1900-01-01"
                    max="2100-12-31"
                    required
                    defaultValue={
                      editing.item?.date ?? (view === 2 ? today : date)
                    }
                  />
                </label>
                <div className="row">
                  <label>
                    {editing.task ? '截止时间' : '开始'}
                    <input
                      required
                      type="time"
                      name="time"
                      defaultValue={
                        editing.item?.time ?? (editing.task ? '22:00' : '16:30')
                      }
                    />
                  </label>
                  {!editing.task && (
                    <label>
                      结束
                      <input
                        type="time"
                        required
                        name="end"
                        defaultValue={editing.item?.end ?? '17:30'}
                      />
                    </label>
                  )}
                </div>
                <button className="primary">保存</button>
                {editing.item && (
                  <button
                    className="danger"
                    type="button"
                    onClick={() =>
                      open({ kind: 'delete', item: editing.item! })
                    }
                  >
                    删除此项
                  </button>
                )}
              </>
            )}
            {panel.kind === 'delete' && (
              <>
                <p>{panel.item.title}</p>
                <button className="primary">确认删除</button>
              </>
            )}
            {panel.kind === 'setup' && (
              <>
                <p>
                  {termLabel} ·
                  工作台仅用于个人安排，固定课表不会向教务系统提交选课。
                </p>
                <label>
                  课程来源
                  <select name="mode" defaultValue={fixed ? 'keep' : 'follow'}>
                    {fixed && (
                      <option value="keep">保留固定课表 · {fixed.name}</option>
                    )}
                    <option value="follow">跟随当前方案 · {plan}</option>
                    {!!selected.length && (
                      <option value="pin">
                        固定当前方案 · {plan}（{selected.length} 门）
                      </option>
                    )}
                  </select>
                </label>
                <p>
                  跟随时，增删、换班和方案切换会同步更新。固定后，试排其他方案不会改变这份课表。
                </p>
                <label>
                  第一教学周的周一
                  <input
                    type="date"
                    name="start"
                    min="1900-01-01"
                    max="2100-12-31"
                    required
                    defaultValue={anchor}
                  />
                </label>
                <button className="primary">保存</button>
                <button type="button" className="link" onClick={catalog}>
                  前往选课助手管理方案
                </button>
              </>
            )}
            {((warning && panel.kind !== 'adjust') || error) && (
              <p role="alert" className="danger">
                {warning || '未能保存，请检查浏览器存储空间。'}
              </p>
            )}
          </form>
        )}
      </dialog>
    </div>
  );
}
