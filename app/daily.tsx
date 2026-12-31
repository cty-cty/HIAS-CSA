import { isCatalogEntry } from './catalog-navigation';
import { DateStrip } from './date-strip';
import {CampusArt} from './journey'
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type SubmitEvent,
} from 'react';
import {
  BookOpen,
  LayoutGrid,
  List,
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
  freeSlots,
  type Stop,
  stopped,
  stopKey,
  affectedLessons,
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
import { WeekAgenda } from './week-agenda';
import { Campus } from './daily-campus';
const days = '一二三四五六日';
const short = (day: string) =>
  Number(day.slice(5, 7)) + ' 月 ' + Number(day.slice(8)) + ' 日';
const label = (day: string) => short(day) + ' · 星期' + days[dayIndex(day)];
type Panel =
  | { kind: 'stop'; x: Stop; day: string; snapshot: DailyData; source: string }
  | { kind: 'adjust'; x: Change; snapshot: DailyData; source: string }
  | { kind: 'changes' }
  | { kind: 'detail'; event: Appointment; snapshot: DailyData; source: string }
  | { kind: 'conflict'; events: Appointment[] }
  | { kind: 'slot' }
  | { kind: 'setup' }
  | {
      kind: 'edit';
      task: boolean;
      item?: Entry;
      subject?: string;
      day?: string;
    }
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
  save: (value: DailyData) => Promise<boolean>;
  dark: boolean;
  theme: () => void;
  catalog: () => void;
  brand: ReactNode;
  finder:ReactNode;
  backup:()=>void;
  guide:()=>void;
  dataPage:()=>void;
  credit:string;
  status:string;
  saved:boolean;
  error: boolean;
  protectedData: boolean;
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
  brand,finder,backup,guide,dataPage,credit,status,saved,
  error,
  protectedData,
}: Props) {
  const { today, time } = campusTime(now);
  const [stream, setStream] = useState(() => {
    try {
      return localStorage.getItem('hias-week-view') === 'list';
    } catch {
      return false;
    }
  });
  function weekMode(list: boolean) {
    setStream(list);
    try {
      localStorage.setItem('hias-week-view', list ? 'list' : 'grid');
    } catch {
      /* Continue in memory. */
    }
  }
  const [feedback,setFeedback]=useState('')
  useEffect(()=>{if(!feedback)return;const id=setTimeout(()=>setFeedback(''),5000);return()=>clearTimeout(id)},[feedback])
  const [completed, setCompleted] = useState<Entry | null>(null);
  async function toggleTask(t: Entry) {
    const updated = { ...t, done: !t.done };
    if (
      await save({
        ...data,
        items: data.items.map((x) => (x === t ? updated : x)),
      })
    )
      setCompleted(updated.done ? updated : null);
  }
  const [view, setView] = useState<number>(
      () => window.history.state?.dailyView ?? 0,
    ),
    [cursor, setCursor] = useState<string>(() =>
      validDate(window.history.state?.dailyCursor)
        ? window.history.state.dailyCursor
        : '',
    ),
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
  const stops = data.stops?.filter((x) => x.term === term) ?? [];
  const calendar = { term, stops };
  const sourceId = JSON.stringify([
    term,
    anchor,
    fixed?.name ?? plan,
    courses.map((c) => c.id),
  ]);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  async function applyStop(next: DailyData, day: string) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      if (await save(next)) {
        setFeedback("日程调整已保存")
        close();
        jump(day);
      }
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  const week = teachingWeek(date, anchor),
    events = weekEvents(
      date,
      anchor,
      periods,
      duration,
      courses,
      data.items,
      changes,
      calendar,
    );
  const list = events.filter((e) => e.date === date);
  const slots = freeSlots(date, today, time, events);
  const [chosen, setChosen] = useState('');
  const [studyId, setStudyId] = useState('');
  const slot = slots.find((x) => x.time === chosen) ?? slots[0];
  const next = list.find(
    (e) => date > today || (date === today && e.end > time),
  );
  const following =
    date === today
      ? weekEvents(
          shift(first, 7),
          anchor,
          periods,
          duration,
          courses,
          data.items,
          changes,
          calendar,
        )
      : [];
  const upcoming =
    date === today && !next
      ? upcomingEvent(today, events, following)
      : undefined;
  const nextCourse =
    date === today
      ? [...events, ...following].find(
          (e) =>
            e.course &&
            e.date + e.end > today + time &&
            e.date <= shift(today, 7),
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
  const available = todos.filter(
    (t) =>
      !t.done && !t.block && slot && t.date + t.time >= slot.date + slot.end,
  );
  const missingStudy = !!studyId && !available.some((t) => t.id === studyId);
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
  const closing = useRef(false);
  useEffect(() => {
    function back() {
      if (isCatalogEntry()) return;
      const state = window.history.state;
      dialog.current?.close();
      setPanel(null);
      if (closing.current) {
        closing.current = false;
        window.history.replaceState(
          {
            ...state,
            dailyView: view,
            dailyCursor: cursor,
            dailyDialog: false,
          },
          '',
        );
        return;
      }
      setView(state?.dailyView ?? 0);
      setCursor(validDate(state?.dailyCursor) ? state.dailyCursor : '');
    }
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [view, cursor]);
  useEffect(() => {
    if (!panel && !closing.current && !isCatalogEntry()) {
      window.history.replaceState(
        {
          ...window.history.state,
          dailyView: view,
          dailyCursor: cursor,
          dailyDialog: false,
        },
        '',
      );
    }
  }, [view, cursor, panel]);
  function pushView(v: number, nextCursor: string) {
    if (panel || (view === v && cursor === nextCursor)) return;
    window.history.pushState(
      { ...window.history.state, dailyView: v, dailyCursor: nextCursor },
      '',
    );
  }
  function jump(day: string) {
    pushView(0, day === today ? '' : day);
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
    pushView(v, v ? cursor : '');
    setView(v);
    if (v === 2) resetFilters();
    if (!v) setCursor('');
    window.scrollTo(0, 0);
  }
  function open(p: Panel) {
    if (!panel)
      window.history.pushState(
        { ...window.history.state, dailyDialog: true },
        '',
      );
    setWarning('');
    setPanel(p);
  }
  useEffect(() => {
    if (panel && !dialog.current?.open) dialog.current?.showModal();
    if (panel) dialog.current?.scrollTo(0, 0);
  }, [panel]);
  function inspect(e: Appointment) {
    if (e.item) open({ kind: 'edit', task: !e.item.end, item: e.item });
    else open({ kind: 'detail', event: e, snapshot: data, source: sourceId });
  }
  function close() {
    if (window.history.state?.dailyDialog) {
      closing.current = true;
      window.history.back();
    }
    dialog.current?.close();
    setPanel(null);
  }
  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!panel) return;
    const form = new FormData(e.currentTarget),
      read = (key: string) => {
        const val = form.get(key);
        return typeof val === 'string' ? val.trim() : '';
      };
    if (panel.kind === 'slot') {
      const block = slots.find((x) => x.time === read('slot'));
      const id = read('task');
      const existing = available.find((x) => x.id === id);
      if (
        !block ||
        block.time !== chosen ||
        missingStudy ||
        id !== studyId ||
        (id && !existing)
      )
        return setWarning('可用时间或待办已改变，请重新选择。');
      const title = read('newTask');
      if (!existing && !title) return setWarning('请填写新待办标题。');
      const record: Entry = existing
        ? { ...existing, block }
        : {
            id: crypto.getRandomValues(new Uint32Array(4)).join('-'),
            title,
            date,
            time: block.end,
            note: '',
            done: false,
            block,
          };
      if (
        !(await save({
          ...data,
          items: [...data.items.filter((t) => t !== existing), record],
        }))
      )
        return;
      close();
      return;
    }
    if (
      (panel.kind === 'stop' || panel.kind === 'adjust') &&
      (panel.snapshot !== data || panel.source !== sourceId)
    )
      return setWarning('日程或课表来源已变化，请关闭后重新核对。');
    if (panel.kind === 'stop') {
      const { x, day } = panel;
      if (!affected.length || stops.some((t) => stopKey(t) === stopKey(x)))
        return setWarning('没有可取消的课次，请重新核对。');
      await applyStop({ ...data, stops: [...(data.stops ?? []), x] }, day);
      return;
    }
    if (panel.kind === 'adjust') {
      if (panel.x.muted || panel.x.kind === 'cancel') {
        await applyStop(
          { ...data, changes: replaceChange(data.changes, panel.x) },
          panel.x.date,
        );
        return;
      }
      const x = {
        ...panel.x,
        date: read('date'),
        from: Number(read('from')),
        to: Number(read('to')),
        room: read('room'),
      };
      if (!validDate(x.date) || x.to < x.from)
        return setWarning('请选择有效日期，结束节次不能早于起始节次。');
      if (stopped(stops, term, x.courseId, monday(x.date)))
        return setWarning('目标日期已停课，请更换日期或先在调课记录恢复。');
      const target = weekEvents(
        x.date,
        anchor,
        periods,
        duration,
        courses,
        data.items,
        replaceChange(changes, x),
        calendar,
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
      if (!(await save({ ...data, changes: replaceChange(data.changes, x) })))
        return;
      jump(x.date);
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
        !(await save({
          ...data,
          calendars: [
            ...data.calendars.filter((c) => c.term !== term),
            { term, start: startDate, fixed: pin },
          ],
        }))
      )
        return;
      setCursor(teachingWeek(today, startDate) ? '' : startDate);
    } else if (panel.kind === 'delete') {
      if (!data.items.includes(panel.item)) {
        setWarning('记录已在其他页面更改，请关闭后重新确认。');
        return;
      }
      if (
        !(await save({
          ...data,
          items: data.items.filter((t) => t.id !== panel.item.id),
        }))
      )
        return;
    } else if (panel.kind === 'edit') {
      const { item, task } = panel;
      const category = read('category');
      const record: Entry = {
        ...(category === 'lecture' || category === 'exam' ? { category } : {}),
        ...(item?.block && !form.has('release') ? { block: item.block } : {}),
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
      if (
        record.block &&
        record.block.date + record.block.end > record.date + record.time
      )
        return setWarning('截止时间早于自习结束，请先取消时段或调整截止时间。');
      if (
        category === 'lecture' &&
        record.end &&
        record.date + record.end <= today + time &&
        (item?.category !== 'lecture' ||
          item.date !== record.date ||
          item.end !== record.end ||
          item.time !== record.time)
      )
        return setWarning('这场讲座已结束，请核对日期与时间。');
      if (item && !data.items.includes(item)) {
        setWarning('记录已在其他页面更改，请重新打开。');
        return;
      }
      if (
        !(await save({
          ...data,
          items: [...data.items.filter((t) => t.id !== record.id), record],
        }))
      )
        return;
      if (view === 1 && stream) {
        setCursor(record.date === today ? '' : record.date);
        close();
        return;
      }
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
            aria-label={v}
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
  function categoryLabel(e: Appointment) {
    if (!e.item?.category) return '';
    return (
      (e.item.category === 'exam' ? '考试' : '讲座') +
      (e.date + e.end <= today + time ? '已结束' : '') +
      ' · '
    );
  }
  const hero = (
    <section className="hero">
      <CampusArt/>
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
        {featured && categoryLabel(featured)}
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
            {categoryLabel(e)}
            {e.title}
          </strong>
          <small>
            {past?'已结束 · ':e===next?(active?'进行中 · ':'即将开始 · '):''}{e.note || '地点待定'}　·　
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
  const courseName = (x: Change | Stop) =>
    all.find((c) => c.id === x.courseId)?.name ?? x.courseId;
  const hidden = changes.filter(
    (x) =>
      x.kind !== 'extra' &&
      x.original === date &&
      courses.some((c) => c.id === x.courseId),
  );
  const summary = stops.filter(
    (x) =>
      (x.scope === 'all' || x.week === first) &&
      courses.some((c) => c.id === x.courseId),
  );
  const records = changes.length + stops.length > 0 && (
    <button className="record-link" onClick={history}>
      {view === 0 && hidden.length
        ? hidden
            .map(
              (x) =>
                courseName(x) +
                (x.kind === 'cancel'
                  ? ' 本次停课'
                  : x.muted
                    ? ' 调课已停'
                    : ' 调至 ' + short(x.date)),
            )
            .join('、') + ' · '
        : ''}
      {summary.length > 0 &&
        summary
          .map(
            (x) =>
              courseName(x) + (x.scope === 'all' ? ' 整门停课' : ' 本周停课'),
          )
          .join('、') + ' · '}
      调课记录 · {changes.length + stops.length}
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
      <DateStrip turn={direction => {
        const nextDate = shift(date, direction * 7);
        setCursor(nextDate === today ? '' : nextDate);
      }} renderWeek={offset => {
        const startDay = shift(first, offset * 7);
        const appointments = offset === 0 ? events : weekEvents(
          startDay, anchor, periods, duration, courses, data.items, changes, calendar,
        );
        return Array.from(days, (s, i) => {
          const x = shift(startDay, i);
          const due = todos.some((t) => !t.done && t.date === x);
          const scheduled = appointments.some((e) => e.date === x);
          return (
            <button
              key={i}
              className={x === date ? 'on' : ''}
              aria-pressed={x === date}
              aria-label={label(x)}
              title={[scheduled ? '有安排' : '', due ? '有待办截止' : '']
                .filter(Boolean)
                .join('，')}
              onClick={() => jump(x)}
            >
              {x === today ? '今天' : '周' + s}
              <b>{Number(x.slice(8))}</b>
              <span className="day-signals">
                {scheduled && <i />}
                {due && <i className="due-mark" />}
              </span>
            </button>
          );
        });
      }} />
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
      {date >= today && (
        <div className="study-slot">
          <span>
            <b>
              {slots.length
                ? slots[0].time + '–' + slots[0].end
                : '暂无可用空档'}
            </b>
            <small>
              {slots.length
                ? '可安排 30 分钟自习'
                : '08:00–22:00 内不足 30 分钟'}
            </small>
          </span>
          {!!slots.length && (
            <button
              onClick={() => {
                setChosen(slots[0].time);
                setStudyId(
                  todos.find(
                    (t) =>
                      !t.done &&
                      !t.block &&
                      t.date + t.time >= date + slots[0].end,
                  )?.id ?? '',
                );
                open({ kind: 'slot' });
              }}
            >
              安排空档
            </button>
          )}
        </div>
      )}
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
      {completed && data.items.includes(completed) && (
        <div className="undo-task" aria-live="polite">
          <span>已完成 · {completed.title}</span>
          <button className="link" onClick={() => toggleTask(completed)}>
            撤销本次完成
          </button>
        </div>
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
                onClick={() => toggleTask(t)}
              >
                {t.done && <Check size={16} />}
              </button>
              <button
                className="name"
                onClick={() => open({ kind: 'edit', task: true, item: t })}
              >
                <strong>{t.title}</strong>
                <small>
                  {t.block && !t.done
                    ? short(t.block.date) + ' ' + t.block.time + ' 自习'
                    : t.note || '个人'}
                </small>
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
  const weekDue = todos.filter(
    (t) => !t.done && t.date >= first && t.date <= last,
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
      <div className="week-mode">
        <fieldset aria-label="周课表视图">
          <button aria-pressed={!stream} onClick={() => weekMode(false)}>
            <LayoutGrid size={16} />
            课表
          </button>
          <button aria-pressed={stream} onClick={() => weekMode(true)}>
            <List size={17} />
            周清单
          </button>
        </fieldset>
        <span>
          {events.filter((e) => e.course).length} 次课 ·{' '}
          {events.filter((e) => e.item).length} 日程 · {weekDue.length} 待办
        </span>
      </div>
      {records}
      {stream ? (
        <WeekAgenda
          key={first}
          first={first}
          today={today}
          now={time}
          events={events}
          todos={todos}
          row={eventRow}
          edit={(item) => open({ kind: 'edit', task: true, item })}
          toggle={toggleTask}
          jump={jump}
          add={(day) => open({ kind: 'edit', task: true, day })}
        />
      ) : (
        <>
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
                  data-hue={courses.findIndex(c => c.id === e.course?.id) % 6}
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
        </>
      )}
    </section>
  );
  const staleStop =
    panel?.kind === 'stop' &&
    (panel.snapshot !== data || panel.source !== sourceId);
  const stopCourse =
    panel?.kind === 'stop'
      ? courses.find((c) => c.id === panel.x.courseId)
      : undefined;
  const affected =
    panel?.kind === 'stop' && stopCourse
      ? affectedLessons(panel.x, stopCourse, anchor, periods, duration, data)
      : [];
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
          {finder}
          <button className="j-status" data-alert={!saved} onClick={dataPage}>{status}</button>
          <button className="j-backup" onClick={backup}>导出备份</button>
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
        {feedback&&!error&&<output className="j-notice">{feedback}</output>}
        {!saved&&<output className="j-notice">本机记录需核对 <button onClick={dataPage}>打开备份与恢复</button></output>}
        {protectedData && (
          <p role="alert" className="notice">
            本机记录异常或已变化，部分修改无法保存。请先刷新核对，必要时从选课助手的「数据管理」恢复备份。
          </p>
        )}
        {error && !protectedData && (
          <p role="alert" className="notice">
            本地保存失败，请检查浏览器存储空间并导出备份。
          </p>
        )}
        {view === 0 ? (
          <>
            {hero}
            {nextCourse && nextCourse !== featured && (
              <button
                className="next-course"
                onClick={() => inspect(nextCourse)}
              >
                <BookOpen size={18} />
                <span>
                  下一节课 ·{' '}
                  {nextCourse.date === today ? '今天' : short(nextCourse.date)}{' '}
                  {nextCourse.time}
                  <strong>
                    {nextCourse.title} · {nextCourse.note}
                  </strong>
                </span>
                <ChevronRight size={18} />
              </button>
            )}
            {records}
            <div className="j-overview" aria-label="当日概览">
              <button onClick={()=>go(1)}><span>当日课程</span><b>{list.filter(e=>e.course).length} <small>次</small></b></button>
              <button onClick={()=>go(2)}><span>待办未完成</span><b>{todos.filter(t=>!t.done).length} <small>{todos.some(lateTask)?todos.filter(lateTask).length+' 逾期':'项'}</small></b></button>
              <button onClick={()=>go(1)}><span>时段冲突</span><b>{list.filter(collision).length} <small>项</small></b></button>
              <button onClick={guide}><span>培养累计 ›</span><b>{credit}</b></button>
            </div>
            <div className="daily-columns">
              {agenda}
              <div className="j-stack">{todo}<section className="panel j-shortcuts"><h2>课表与数据</h2><div className="calendar-source">{source}</div>
              <button className="link" onClick={guide}>核对培养进度 ›</button><button className="link" onClick={dataPage}>备份与恢复 ›</button></section></div>
            </div>
          </>
        ) : view === 1 ? (
          board
        ) : view === 4 ? (
          <Campus />
        ) : (
          todo
        )}
        {view!==0&&view !== 4 && <div className="calendar-source">{source}</div>}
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
      <dialog ref={dialog} aria-labelledby="daily-title" onCancel={close}>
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
                    : panel.kind === 'slot'
                      ? '安排空档'
                      : panel.kind === 'setup'
                        ? '课表来源与校历'
                        : panel.kind === 'conflict'
                          ? '冲突课程'
                          : panel.kind === 'stop'
                            ? panel.x.scope === 'week'
                              ? '取消本周课次'
                              : '取消整门课全部课次'
                            : panel.kind === 'adjust'
                              ? panel.x.muted
                                ? '本次停课'
                                : action[panel.x.kind]
                              : panel.kind === 'changes'
                                ? '本学期调课记录'
                                : '确定删除？')}
              </h2>
              <button type="button" aria-label="关闭" onClick={close}>
                <X size={20} />
              </button>
            </div>
            {panel.kind === 'slot' && (
              <>
                <p>{label(date)} · 已避开课表和日程，待排课程未计入。</p>
                {(!slots.some((x) => x.time === chosen) || missingStudy) && (
                  <p role="alert">请重新选择可用的时段和待办。</p>
                )}
                <label>
                  自习时段
                  <select
                    name="slot"
                    value={chosen}
                    onChange={(e) => setChosen(e.target.value)}
                  >
                    {slots.map((x) => (
                      <option key={x.time} value={x.time}>
                        {x.time}–{x.end}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  选择待办
                  <select
                    name="task"
                    value={studyId}
                    onChange={(e) => setStudyId(e.target.value)}
                  >
                    {missingStudy && (
                      <option value={studyId} disabled>
                        原待办不适用，请重选
                      </option>
                    )}
                    {available.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} · {short(t.date)} {t.time} 截止
                      </option>
                    ))}
                    <option value="">新建待办</option>
                  </select>
                </label>
                <label className="new-study" hidden={!!studyId}>
                  新待办标题
                  <input
                    name="newTask"
                    maxLength={60}
                    placeholder="例如，整理实验记录"
                  />
                </label>
                <small>
                  仅列出尚未安排、截止时间不早于自习结束的待办。新待办默认在自习结束时截止。
                </small>
                <button
                  className="primary"
                  disabled={
                    missingStudy || !slots.some((x) => x.time === chosen)
                  }
                >
                  安排待办
                </button>
              </>
            )}
            {panel.kind === 'stop' && (
              <>
                <div className="adjust">
                  <strong>{courseName(panel.x)}</strong>
                  <span>
                    {termLabel} · {fixed ? '固定课表' : '跟随方案'} ·{' '}
                    {fixed?.name ?? plan}
                  </span>
                  <b>
                    {panel.x.scope === 'week'
                      ? panel.x.week + ' 至 ' + shift(panel.x.week, 6)
                      : '本学期全部周（含已过课次）'}{' '}
                    · 将取消 {affected.length} 次
                  </b>
                  <span>
                    {panel.x.scope === 'week'
                      ? '按实际上课日期计算，含本周调入与补课，不含调出。'
                      : '含本学期的调课和补课，已停课的课次不重复计算。'}
                  </span>
                </div>
                {staleStop && (
                  <p className="danger" role="alert">
                    日程或课表来源已变化，请关闭后重新核对。
                  </p>
                )}
                <details open={panel.x.scope === 'week'} className="stop-list">
                  <summary>核对课次明细</summary>
                  {affected.map((e) => (
                    <p
                      key={
                        e.date + e.time + (e.change ? changeKey(e.change) : '')
                      }
                    >
                      {e.date} · {e.time}–{e.end}{' '}
                      {e.change?.kind === 'extra'
                        ? '补课'
                        : e.change
                          ? '调课'
                          : ''}
                    </p>
                  ))}
                </details>
                <p>
                  仅调整本机日程，不会向 SEP
                  退选，不改变学分、选课方案或课表导出。同学期同一班次在各方案和固定课表中共用此记录，可在调课记录恢复。
                </p>
                <div className="choices">
                  <button type="button" onClick={close}>
                    保留课次
                  </button>
                  <button
                    disabled={saving || staleStop || !affected.length}
                    className="primary"
                  >
                    {panel.x.scope === 'week'
                      ? '确认取消本周课次'
                      : '确认取消整门课'}
                  </button>
                </div>
              </>
            )}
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
                {stops.length > 0 && (
                  <p>
                    恢复只撤销所选记录。其他范围或单次停课仍然有效，调课和补课按原记录显示。
                  </p>
                )}
                {[...stops].reverse().map((x) => (
                  <div key={stopKey(x)} className="adjust">
                    <strong>
                      {courseName(x)}
                      {courses.some((c) => c.id === x.courseId)
                        ? ''
                        : '（未在当前课表）'}
                    </strong>
                    <span>
                      {x.scope === 'week'
                        ? x.week + ' 至 ' + shift(x.week, 6) + ' · 本周停课'
                        : '整门停课 · 本学期全部课次'}
                    </span>
                    <div className="choices">
                      <button
                        disabled={saving}
                        type="button"
                        onClick={() => {
                          const rest = data.stops?.filter((t) => t !== x) ?? [];
                          const next: DailyData = { ...data, stops: rest };
                          if (!rest.length) delete next.stops;
                          void applyStop(next, x.week ?? date);
                        }}
                      >
                        {x.scope === 'week' ? '恢复本周课次' : '恢复整门课程'}
                      </button>
                    </div>
                  </div>
                ))}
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
                    restore={async () => {
                      const original = { ...x };
                      delete original.muted;
                      if (
                        await save({
                          ...data,
                          changes: x.muted
                            ? replaceChange(data.changes, original)
                            : replaceChange(data.changes, x, true),
                        })
                      ) {
                        close();
                        jump(x.muted ? x.date : x.original);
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
                {panel.kind === 'detail' &&
                  (panel.snapshot !== data || panel.source !== sourceId ? (
                    <p role="alert" className="danger">
                      日程或课表来源已变化，请关闭后重新核对。
                    </p>
                  ) : (
                    <AdjustActions
                      term={term}
                      changes={changes}
                      event={panel.event}
                      edit={(x) =>
                        open({
                          kind: 'adjust',
                          x,
                          snapshot: data,
                          source: sourceId,
                        })
                      }
                      cancel={(scope) => {
                        const day = panel.event.date;
                        const x: Stop = {
                          term,
                          courseId: detail.id,
                          ...(scope === 'week'
                            ? { scope, week: monday(day) }
                            : { scope }),
                        };
                        open({
                          kind: 'stop',
                          day,
                          x,
                          snapshot: data,
                          source: sourceId,
                        });
                      }}
                      history={history}
                    />
                  ))}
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
                {!editing.task && (
                  <label>
                    类型
                    <select
                      name="category"
                      defaultValue={editing.item?.category ?? ''}
                    >
                      <option value="">个人日程</option>
                      <option value="exam">考试</option>
                      <option value="lecture">讲座</option>
                    </select>
                  </label>
                )}
                {editing.item?.block && (
                  <label className="release-block">
                    <input type="checkbox" name="release" />
                    取消 {short(editing.item.block.date)}{' '}
                    {editing.item.block.time}–{editing.item.block.end} 自习时段
                  </label>
                )}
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
                      editing.item?.date ??
                      editing.day ??
                      (view === 2 ? today : date)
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
                {warning ||
                  (protectedData
                    ? '本机记录异常或已变化，未保存。请刷新核对。'
                    : '未能保存，请检查浏览器存储空间。')}
              </p>
            )}
          </form>
        )}
      </dialog>
    </div>
  );
}
