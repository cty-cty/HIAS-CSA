import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type SubmitEvent,
} from 'react';
import {
  BookOpen,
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

const days = '一二三四五六日';
const short = (day: string) =>
  Number(day.slice(5, 7)) + ' 月 ' + Number(day.slice(8)) + ' 日';
const label = (day: string) => short(day) + ' · 星期' + days[dayIndex(day)];
type Panel =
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
  const week = teachingWeek(date, anchor),
    events = weekEvents(date, anchor, periods, duration, courses, data.items);
  const list = events.filter((e) => e.date === date);
  const next = list.find(
    (e) => date > today || (date === today && e.end > time),
  );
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
  const tasks =
    view === 2
      ? todos
      : todos.filter(
          (t) =>
            (t.date >= first && t.date <= last) ||
            (first === monday(today) && !t.done && t.date < first),
        );
  const done = tasks.filter((t) => t.done).length;
  const pending = courses.filter(
    (c) =>
      !c.schedules.length ||
      c.schedules.some((s) => !s.start || s.dayIndex < 0 || !s.weeks.length),
  );
  function go(v: number) {
    setView(v);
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
    if (panel.kind === 'setup') {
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
      if (task && (view === 1 || record.date < first || record.date > last))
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
      {['今日', '周课表', '待办', '选课助手'].map((v, i) => {
        const Icon = [CalendarCheck, CalendarDays, ListChecks, BookOpen][i];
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
  const empty = !courses.length
    ? '还没有选课'
    : !anchor
      ? '设置开学日期'
      : list.length
        ? '当天安排已结束'
        : '这一天没有安排';
  const hero = (
    <section className="hero">
      <div className="cap">
        {label(date)}
        <i />
        {weekText}
      </div>
      <h1>{next?.title ?? empty}</h1>
      {next ? (
        <>
          <div className="meta">
            <span>
              <Clock3 size={18} />
              {next.time}–{next.end}
            </span>
            <span>
              <MapPin size={18} />
              {next.note || '地点待定'}
            </span>
            {next.course && (
              <span>
                <UserRound size={18} />
                {next.course.teacher}
              </span>
            )}
          </div>
          <button onClick={() => inspect(next)}>
            <b>
              {active
                ? '正在进行'
                : date === today
                  ? next.course
                    ? '下一节课'
                    : '下一项安排'
                  : '首项安排'}
              {date === today &&
                ' · ' + delta + ' 分钟后' + (active ? '结束' : '开始')}
              <ChevronRight size={18} />
            </b>
          </button>
        </>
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
        <button onClick={() => setCursor(shift(date, 1))}>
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
          <strong>{e.title}</strong>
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
              onClick={() => setCursor(x === today ? '' : x)}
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
        {list.length ? list.map(eventRow) : <p className="empty">暂无日程</p>}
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
          {view === 2
            ? '全部待办'
            : first === monday(today)
              ? '本周待办'
              : '该周待办'}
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
      <div className="summary">
        <div
          style={{ width: (100 * done) / Math.max(tasks.length, 1) + '%' }}
        />
      </div>
      {!tasks.length && (
        <button
          className="empty"
          onClick={() => open({ kind: 'edit', task: true })}
        >
          添加作业、汇报或考试截止时间
        </button>
      )}
      {tasks
        .filter((t) => expanded || !t.done)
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
      {!!done && (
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
      <div className="board">
        <span>节</span>
        {Array.from(days, (s, i) => (
          <span className={shift(first, i) === today ? 'now' : ''} key={s}>
            周{s}
            <br />
            {Number(shift(first, i).slice(8))}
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
              {overlap ? members.length + ' 门冲突' : e.title}
              <small>{overlap ? '查看' : e.note}</small>
            </button>
          );
        })}
      </div>
      <div className="source">
        点击课程查看全部时段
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
            <div className="daily-columns">
              {agenda}
              {todo}
            </div>
          </>
        ) : view === 1 ? (
          board
        ) : (
          todo
        )}
        <div className="calendar-source">{source}</div>
        {pending.length > 0 && (
          <p className="notice">
            上课时间待定，暂未完整排入课表：
            {pending.map((c) => c.name).join('、')}
          </p>
        )}
        {fixed && courses.length < fixed.ids.length && (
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
          <form key={panel.kind} onSubmit={submit}>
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
                        : '确定删除？')}
              </h2>
              <button type="button" aria-label="关闭" onClick={close}>
                <X size={20} />
              </button>
            </div>
            {panel.kind === 'conflict' && (
              <div>{panel.events.map(eventRow)}</div>
            )}
            {detail && (
              <>
                <p>
                  {detail.teacher}　·　{detail.credits} 学分　·　
                  {detail.examMode}
                </p>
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
            {(warning || error) && (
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
