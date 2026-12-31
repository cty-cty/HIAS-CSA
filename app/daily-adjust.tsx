import { CalendarClock } from 'lucide-react';
import {
  shift,
  changeKey,
  clock,
  minutes,
  dayIndex,
  type Appointment,
  type Change,
} from './daily-model';
export const action = {
  move: '临时调课',
  extra: '添加补课',
  cancel: '本次停课',
};
const when = (day: string, start: number, end: number) =>
  day +
  ' 周' +
  '一二三四五六日'[dayIndex(day)] +
  ' · 第 ' +
  start +
  '–' +
  end +
  ' 节';
export function AdjustActions({
  event,
  term,
  changes,
  edit,
  history,
  cancel,
}: {
  event: Appointment;
  term: string;
  changes: Change[];
  edit: (x: Change) => void;
  history: () => void;
  cancel: (scope: 'week' | 'all') => void;
}) {
  const { course, meeting: s, change } = event;
  if (!course || !s) return null;
  const base: Change = change ?? {
    term,
    courseId: course.id,
    original: event.date,
    start: s.start,
    end: s.end,
    date: event.date,
    from: s.start,
    to: s.end,
    room: s.room,
    kind: 'move',
  };
  const extra = changes.find(
    (x) =>
      x.kind === 'extra' &&
      changeKey(x) === changeKey({ ...base, kind: 'extra' }),
  );
  return (
    <div className="adjust">
      <strong>
        <CalendarClock size={16} /> {when(event.date, s.start, s.end)}
      </strong>
      <span>
        {event.time}–{event.end}　{event.note}
      </span>
      <div className="choices">
        {change?.kind !== 'extra' && (
          <>
            <button
              type="button"
              onClick={() => edit({ ...base, kind: 'move' })}
            >
              {change ? '修改调课' : action.move}
            </button>
            <button
              type="button"
              onClick={() =>
                edit({ ...base, kind: 'move', date: shift(event.date, 7) })
              }
            >
              延期一周
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() =>
            extra?.muted ? history() : edit(extra ?? { ...base, kind: 'extra' })
          }
        >
          {extra?.muted ? '查看已停补课' : extra ? '修改补课' : action.extra}
        </button>
      </div>
      <div className="stop-options">
        <button
          type="button"
          onClick={() =>
            edit(
              change ? { ...change, muted: true } : { ...base, kind: 'cancel' },
            )
          }
        >
          本次停课
        </button>
        <button type="button" onClick={() => cancel('week')}>
          取消本周课次
        </button>
        <button type="button" onClick={() => cancel('all')}>
          取消整门课全部课次
        </button>
      </div>
      {(change || extra) && (
        <button type="button" className="link" onClick={history}>
          查看调课记录与恢复
        </button>
      )}
    </div>
  );
}
export function AdjustFields({
  x,
  periods,
  duration,
  warning,
  name,
}: {
  x: Change;
  periods: string[];
  duration: number;
  warning: string;
  name: string;
}) {
  return (
    <>
      <strong>{name}</strong>
      <p>
        原课次　{when(x.original, x.start, x.end)}
        <br />
        仅调整本机工作台，选课方案和导出课表保持原样。
      </p>
      {x.muted && (
        <p>
          仅取消这一次{x.kind === 'extra' ? '补课' : '调课'} ·{' '}
          {when(x.date, x.from, x.to)}。可在调课记录恢复。
        </p>
      )}
      {x.kind !== 'cancel' && !x.muted && (
        <>
          <label>
            上课日期
            <input
              required
              type="date"
              min="2000-01-01"
              max="2099-12-31"
              name="date"
              defaultValue={x.date}
            />
          </label>
          <div className="row">
            {(['from', 'to'] as const).map((k) => (
              <label key={k}>
                {k === 'from' ? '起始节次' : '结束节次'}
                <select name={k} defaultValue={x[k]}>
                  {periods.map((time, i) => (
                    <option key={time} value={i + 1}>
                      {i + 1} 节 ·{' '}
                      {k === 'from' ? time : clock(minutes(time) + duration)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <label>
            教室
            <input
              name="room"
              maxLength={100}
              defaultValue={x.room}
              placeholder="地点待定"
            />
          </label>
        </>
      )}
      {warning && (
        <p role="alert" className="danger">
          {warning}
        </p>
      )}
      <button className="primary">
        {x.kind === 'cancel' || x.muted ? '确认停课' : '保存调整'}
      </button>
    </>
  );
}
export function ChangeRow({
  x,
  name,
  restore,
  visit,
}: {
  x: Change;
  name: string;
  restore: () => void;
  visit: () => void;
}) {
  return (
    <div className="adjust">
      <strong>
        {x.muted
          ? '已停' + (x.kind === 'extra' ? '补课' : '调课')
          : x.kind === 'cancel'
            ? '停课'
            : x.kind === 'extra'
              ? '补课'
              : '调课'}{' '}
        · {name}
      </strong>
      <span>原　{when(x.original, x.start, x.end)}</span>
      {x.kind !== 'cancel' && (
        <span>
          新　{when(x.date, x.from, x.to)}　{x.room}
        </span>
      )}
      <div className="choices">
        <button type="button" onClick={visit}>
          查看当天
        </button>
        <button type="button" onClick={restore}>
          {x.muted
            ? '恢复本次课'
            : x.kind === 'extra'
              ? '撤销补课'
              : '恢复原安排'}
        </button>
      </div>
    </div>
  );
}
