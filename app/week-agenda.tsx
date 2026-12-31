import { Check, ChevronDown, Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { shift, type Entry, type Appointment } from './daily-model';

export function WeekAgenda({
  first,
  today,
  now,
  events,
  todos,
  row,
  edit,
  toggle,
  jump,
  add,
}: {
  first: string;
  today: string;
  now: string;
  events: Appointment[];
  todos: Entry[];
  row: (e: Appointment) => ReactNode;
  edit: (t: Entry) => void;
  toggle: (t: Entry) => void;
  jump: (day: string) => void;
  add: (day: string) => void;
}) {
  const [past, setPast] = useState(false);
  const days = Array.from('一二三四五六日', (name, i) => {
    const date = shift(first, i);
    const entries = [
      ...events
        .filter((e) => e.date === date)
        .map((event) => ({ event, time: event.time })),
      ...todos
        .filter((t) => t.date === date)
        .map((task) => ({ task, time: task.time })),
    ].sort((a, b) => a.time.localeCompare(b.time));
    return { date, name, entries };
  });
  const before = days.findIndex((d) => d.date === today);
  const overdue = todos.filter(
    (t) => !t.done && t.date >= first && t.date < today,
  ).length;
  return (
    <div className="week-stream">
      {before > 0 && (
        <button
          className="history-toggle"
          aria-expanded={past}
          onClick={() => setPast(!past)}
        >
          <ChevronDown size={16} />
          {past ? '收起' : '展开'}本周前 {before} 天
          {!past && overdue > 0 && (
            <span className="danger"> · {overdue} 项逾期</span>
          )}
        </button>
      )}
      {days.map(({ date, name, entries }, i) => {
        if (i < before && !past) return null;
        const current = date === today;
        return (
          <section className="stream-day" key={date} data-current={current}>
            <div className="stream-head">
              <button
                onClick={() => jump(date)}
                aria-label={'查看' + date + '的安排'}
              >
                <b>{Number(date.slice(8))}</b>
                <strong>
                  {current ? '今天 · ' : ''}周{name}
                </strong>
                <small>
                  {entries.length ? entries.length + ' 项' : '暂无安排'}
                </small>
              </button>
              <button
                className="link"
                aria-label={date + '添加待办'}
                onClick={() => add(date)}
              >
                <Plus size={18} />
                待办
              </button>
            </div>
            {!!entries.length && (
              <div className="stream-items">
                {entries.map((entry) => {
                  if ('event' in entry) return row(entry.event);
                  const t = entry.task;
                  const late = !t.done && date + t.time < today + now;
                  return (
                    <div
                      key={t.id}
                      className={'stream-task' + (t.done ? ' checked' : '')}
                    >
                      <button className="event" onClick={() => edit(t)}>
                        <time>
                          {t.time}
                          <small>
                            {t.done ? '完成' : late ? '逾期' : '截止'}
                          </small>
                        </time>
                        <i />
                        <span>
                          <strong>{t.title}</strong>
                          <small>{t.note || '个人待办'}</small>
                        </span>
                      </button>
                      <button
                        className="stream-tick"
                        aria-label={(t.done ? '撤销完成' : '完成') + t.title}
                        onClick={() => toggle(t)}
                      >
                        <span>{t.done && <Check size={15} />}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
