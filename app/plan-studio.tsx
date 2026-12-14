import { useState } from 'react';
import {
  Check,
  Copy,
  Plus,
  Pencil,
  Trash2,
  ChevronDown,
  Columns2,
  Layers,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import type { Course } from './course-explorer';
import { planLoad, type Draft } from './plan-book';

type CourseInfo = { course: Course; label: string };
type Props = {
  plans: Draft[];
  term: string;
  week: number;
  ready: boolean;
  failed: boolean;
  inspect: (plan: Draft) => {
    items: CourseInfo[];
    effective: number;
    conflicts: string[];
    exams: string[];
    required: number;
  };
  commit: (next: Draft[]) => void;
};
type Mode = 'manage' | 'compare' | 'new' | 'copy' | 'rename' | 'delete';
const dayNames = Array.from('一二三四五六日');
function defaultName(plans: Draft[]) {
  for (let i = 1; ; i++) {
    const name =
      '方案 ' + (i < 26 ? String.fromCharCode(65 + i) : String(i + 1));
    if (!plans.some((d) => d.name === name)) return name;
  }
}
export function PlanStudio(props: Props) {
  const { plans, ready, failed } = props;
  const [mode, setMode] = useState<'manage' | 'compare' | null>(null);
  return (
    <>
      <div className="draft-strip">
        <button
          disabled={!ready}
          onClick={() => setMode('manage')}
          aria-label="管理选课方案"
        >
          <Layers size={17} />
          <strong>{plans[0].name}</strong>
          <ChevronDown size={14} />
        </button>
        <span>
          {failed ? '保存失败，请导出备份' : plans.length + ' 套方案'}
        </span>
        <button
          disabled={!ready}
          onClick={() => setMode(plans.length > 1 ? 'compare' : 'manage')}
        >
          {plans.length > 1 ? <Columns2 size={16} /> : <Plus size={17} />}
          {plans.length > 1 ? '方案对比' : '新建方案'}
        </button>
      </div>
      <Dialog
        open={!!mode}
        onOpenChange={(open) => {
          if (!open) setMode(null);
        }}
      >
        {mode && (
          <PlanPanel {...props} initial={mode} close={() => setMode(null)} />
        )}
      </Dialog>
    </>
  );
}
function PlanPanel({
  plans,
  term,
  week,
  inspect,
  commit,
  initial,
  close,
}: Props & { initial: Mode; close: () => void }) {
  const [mode, setMode] = useState(initial);
  const [id, setId] = useState(plans[0].id);
  const [name, setName] = useState('');
  const target = plans.find((d) => d.id === id) ?? plans[0];
  const duplicate = plans.some(
    (p) => p.name === name.trim() && (p.id !== id || mode !== 'rename'),
  );
  function start(next: Mode, d = plans[0]) {
    setId(d.id);
    setName(next === 'rename' ? d.name : defaultName(plans));
    setMode(next);
  }
  function activate(d: Draft) {
    commit([d, ...plans.filter((p) => p.id !== d.id)]);
    close();
  }
  function save() {
    if (!name.trim() || duplicate) return;
    if (mode === 'rename') {
      commit(plans.map((d) => (d.id === id ? { ...d, name: name.trim() } : d)));
      setMode('manage');
    } else {
      activate({
        id:
          crypto.randomUUID?.() ??
          Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),
        name: name.trim(),
        ids: mode === 'new' ? [] : [...target.ids],
        marks: mode === 'new' ? {} : { ...target.marks },
      });
    }
  }
  const titles = {
    manage: '我的选课方案',
    compare: '方案对比',
    copy: '复制方案',
    new: '新建空白方案',
    rename: '重命名方案',
    delete: '删除方案',
  };
  return (
    <DialogContent className="draft-panel" aria-label={titles[mode]}>
      <header>
        <DialogTitle>{titles[mode]}</DialogTitle>
        <DialogDescription>
          {term} · 选课与学位属性按方案分别保存
        </DialogDescription>
      </header>
      {mode === 'manage' ? (
        <>
          <div className="draft-scroll">
            <div className="draft-create">
              <button className="draft-primary" onClick={() => start('copy')}>
                <Copy size={16} />
                复制当前方案
              </button>
              <button onClick={() => start('new')}>
                <Plus size={17} />
                新建空白
              </button>
            </div>
            <p className="draft-hint">
              复制后可以试换班、增删课程，原方案会保留。仅当前方案计入培养进度和课表导出。
            </p>
            {plans.map((d, i) => {
              const m = inspect(d);
              return (
                <article className="draft-item" key={d.id} data-current={!i}>
                  <div>
                    <strong>{d.name}</strong>
                    {!i ? (
                      <b>
                        <Check size={14} />
                        正在使用
                      </b>
                    ) : (
                      <button className="draft-use" onClick={() => activate(d)}>
                        切换使用
                      </button>
                    )}
                  </div>
                  <p>
                    {m.items.length} 门 · {m.effective} 有效学分
                    {m.conflicts.length > 0 && (
                      <em> · {m.conflicts.length} 组冲突</em>
                    )}
                    {d.ids.length > m.items.length && <em> · 有记录待匹配</em>}
                  </p>
                  <div className="draft-tools">
                    <button onClick={() => start('rename', d)}>
                      <Pencil size={14} />
                      改名
                    </button>
                    <button onClick={() => start('copy', d)}>
                      <Copy size={14} />
                      复制
                    </button>
                    {plans.length > 1 && (
                      <button
                        className="draft-remove"
                        onClick={() => start('delete', d)}
                      >
                        <Trash2 size={14} />
                        删除
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
            <p className="draft-hint">
              保存在当前浏览器。换设备前请在“数据管理”导出完整备份。培养方向、历史记录和免修状态由各方案共享。
            </p>
          </div>
          <footer>
            {plans.length > 1 ? (
              <button
                className="draft-primary"
                onClick={() => setMode('compare')}
              >
                <Columns2 size={16} />
                对比两套方案
              </button>
            ) : (
              <button onClick={close}>继续选课</button>
            )}
          </footer>
        </>
      ) : mode === 'compare' && plans.length > 1 ? (
        <Compare
          key={JSON.stringify(plans.map((d) => d.id))}
          plans={plans}
          inspect={inspect}
          week={week}
          activate={activate}
          back={() => setMode('manage')}
        />
      ) : mode === 'delete' ? (
        <>
          <div className="draft-scroll">
            <p>
              确认删除「{target.name}」及其 {target.ids.length}{' '}
              条选课记录？删除后无法撤销。
            </p>
            {!plans.indexOf(target) && <p>将切换到「{plans[1]?.name}」。</p>}
          </div>
          <footer>
            <button onClick={() => setMode('manage')}>取消</button>
            <button
              className="draft-danger"
              disabled={plans.length < 2}
              onClick={() => {
                commit(plans.filter((d) => d.id !== target.id));
                setMode('manage');
              }}
            >
              确认删除
            </button>
          </footer>
        </>
      ) : (
        <>
          <div className="draft-scroll">
            <label className="draft-name">
              方案名称
              <input
                maxLength={40}
                value={name}
                placeholder="例如 周五留空"
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) save();
                }}
              />
            </label>
            {duplicate ? (
              <p role="alert">已存在同名方案，请换一个名称。</p>
            ) : (
              <p className="draft-hint">
                {mode === 'copy'
                  ? '复制「' +
                    target.name +
                    '」的课程及学位属性，完成后切换到新方案。'
                  : mode === 'new'
                    ? '创建后自动切换，原有方案会保留。'
                    : '仅更改名称，课程保持不变。'}
              </p>
            )}
          </div>
          <footer>
            <button onClick={() => setMode('manage')}>取消</button>
            <button
              disabled={!name.trim() || duplicate}
              className="draft-primary"
              onClick={save}
            >
              {mode === 'rename' ? '保存名称' : '创建并切换'}
            </button>
          </footer>
        </>
      )}
    </DialogContent>
  );
}
function Compare({
  plans,
  inspect,
  week,
  activate,
  back,
}: Pick<Props, 'plans' | 'inspect' | 'week'> & {
  activate: (d: Draft) => void;
  back: () => void;
}) {
  const [pair, setPair] = useState([plans[0].id, plans[1].id]);
  const [w, setWeek] = useState(week);
  const [dayIndex, chooseDay] = useState<number | null>(null);

  const sides = pair.map((id) => {
    const d = plans.find((p) => p.id === id)!;
    const info = inspect(d);
    const load = planLoad(info.items.map((i) => i.course));
    const days = load.cells[w - 1];
    return {
      ...info,
      ...load,
      d,
      days,
      unknown: load.pending + d.ids.length - info.items.length,
    };
  });
  const rows: [string, (side: (typeof sides)[number]) => string | number][] = [
    ['课程门数', (s) => s.items.length + ' 门'],
    ['课程学分', (s) => s.credits],
    ['本学期有效', (s) => s.effective],
    ['必修待选', (s) => s.required + ' 门'],
    ['冲突', (s) => s.conflicts.length + ' 组'],
    ['早八', (s) => s.early + ' 天'],
    ['晚课', (s) => s.evening + ' 天'],
    ['周末上课', (s) => s.weekends + ' 天'],
    ['最忙一周', (s) => s.peak + ' 节'],
    ['排课待核对', (s) => s.unknown + ' 门'],
    [
      '闭卷 / 开卷',
      (s) =>
        ['closed', 'open']
          .map((k) => s.exams.filter((v) => v === k).length)
          .join(' / '),
    ],
    [
      '报告 / 实践',
      (s) =>
        ['report', 'practical']
          .map((k) => s.exams.filter((v) => v === k).length)
          .join(' / '),
    ],
    ['其他考核', (s) => s.exams.filter((v) => v === 'other').length + ' 门'],
  ];
  const differing = sides.map((s, i) =>
    s.items.filter(
      (a) =>
        !sides[1 - i].items.some(
          (b) => a.course.id === b.course.id && a.label === b.label,
        ),
    ),
  );
  return (
    <>
      <div className="draft-pair">
        {sides.map(({ d }, i) => (
          <label key={i} data-side={i}>
            <select
              aria-label={i ? '右侧方案' : '左侧方案'}
              value={d.id}
              onChange={(e) =>
                setPair(
                  pair.map((v, j) =>
                    j === i ? e.target.value : v === e.target.value ? d.id : v,
                  ),
                )
              }
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <div className="draft-scroll" key={pair.join(':')}>
        {sides.some((s) => s.unknown > 0) && (
          <p className="draft-caution">
            有待定或未匹配的课程。空闲与冲突仅按已知时段统计。
          </p>
        )}
        <div className="draft-week">
          <button
            disabled={w === 1}
            aria-label="对比上一周"
            onClick={() => setWeek(w - 1)}
          >
            <ChevronLeft size={18} />
          </button>
          <select
            aria-label="对比教学周"
            value={w}
            onChange={(e) => setWeek(+e.target.value)}
          >
            {Array.from({ length: 20 }, (_, i) => (
              <option key={i} value={i + 1}>
                第 {i + 1} 周
              </option>
            ))}
          </select>
          <button
            disabled={w === 20}
            aria-label="对比下一周"
            onClick={() => setWeek(w + 1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="draft-calendars">
          {sides.map(({ d, days }, i) => (
            <div key={d.id} data-side={i}>
              <b>
                {sides[i].unknown ? '工作日未排' : '工作日空闲'}{' '}
                {days.slice(0, 5).filter((d) => !d.size).length} 天
              </b>
              <div className="draft-grid">
                {dayNames.map((day, j) => (
                  <button
                    type="button"
                    key={day}
                    aria-label={d.name + ' 周' + day + '安排'}
                    aria-pressed={dayIndex === j}
                    onClick={() => chooseDay(dayIndex === j ? null : j)}
                    title={
                      '周' +
                      day +
                      ' ' +
                      [...days[j]].sort((a, b) => a - b).join('、') +
                      '节'
                    }
                  >
                    <span>{day}</span>
                    {Array.from({ length: 13 }, (_, n) => (
                      <i key={n} data-busy={days[j].has(n + 1)} />
                    ))}
                  </button>
                ))}
              </div>
              <small>
                {days.reduce((n, d) => n + d.size, 0)} 节 ·{' '}
                {days.filter((d) => d.has(1)).length} 天早八
              </small>
            </div>
          ))}
        </div>
        <p className="draft-hint">
          从上到下为第 1–13 节，色块表示有课。点星期核对当天安排。
        </p>
        {dayIndex !== null && (
          <div className="day-peek" aria-live="polite">
            <h3>周{dayNames[dayIndex]}安排</h3>
            <div className="draft-calendars">
              {sides.map((s, i) => {
                const meetings = s.items
                  .flatMap(({ course: c }) =>
                    c.schedules
                      .filter(
                        (t) => t.dayIndex === dayIndex && t.weeks.includes(w),
                      )
                      .map((t) => ({ c, t })),
                  )
                  .sort((a, b) => a.t.start - b.t.start);
                return (
                  <section data-side={i} key={s.d.id}>
                    <b>{s.d.name}</b>
                    {!meetings.length && (
                      <p>{s.unknown ? '暂无已知安排' : '全天无课'}</p>
                    )}
                    {meetings.map(({ c, t }, k) => (
                      <article key={k}>
                        <strong>{c.name}</strong>
                        <p>
                          {t.start}–{t.end} 节 · {t.room || '地点待定'}
                        </p>
                      </article>
                    ))}
                  </section>
                );
              })}
            </div>
          </div>
        )}
        <h3>全学期对比</h3>
        <table>
          <tbody>
            {rows.map(([label, read]) => (
              <tr key={label}>
                <th>{label}</th>
                {sides.map((s, i) => (
                  <td
                    key={i}
                    data-side={i}
                    data-diff={read(sides[0]) !== read(sides[1])}
                  >
                    {read(s)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="draft-hint">
          按 1–20 周去重统计。第 1 节为早八，第 10–13
          节为晚课。考核按课程门数分类，未估算考试日期或难度。
        </p>
        <h3>课程与学位属性差异</h3>
        {!differing.some((d) => d.length) && (
          <p className="draft-hint">已匹配课程与属性相同。</p>
        )}
        {sides.map((s, i) => (
          <section key={i} data-side={i}>
            <b>
              {s.d.name} · {s.items.length} 门
            </b>
            {s.conflicts.map((c) => (
              <p className="draft-caution" key={c}>
                {c}
              </p>
            ))}
            {differing[i].map(({ course: c, label }) => (
              <article key={c.id}>
                <strong>
                  {c.name} · {label}
                </strong>
                <p>
                  {c.teacher}　{c.credits} 学分 · {c.examMode || '考核待定'}
                </p>
                {c.schedules.map((m, k) => (
                  <p key={k}>
                    {m.periodText}　{m.weeksText}　{m.room || '地点待定'}
                  </p>
                ))}
                {!c.schedules.length && <p>排课待定</p>}
              </article>
            ))}
          </section>
        ))}
      </div>
      <footer>
        <button onClick={back}>管理方案</button>
        {sides.map(({ d }, i) => (
          <button
            key={d.id}
            disabled={d.id === plans[0].id}
            className="draft-primary"
            onClick={() => activate(d)}
          >
            {d.id === plans[0].id ? '使用中' : '使用'}
            {i ? '右侧' : '左侧'}
          </button>
        ))}
      </footer>
    </>
  );
}
