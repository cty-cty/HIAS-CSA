import { useRef, useState } from 'react';
import type { CatalogBrowse, TimeSlot } from './catalog-navigation';
import { targets, type WindowRow } from './course-window';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';

const days = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const nums = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
function Range({
  slot,
  patch,
}: {
  slot: TimeSlot;
  patch: (s: TimeSlot) => void;
}) {
  return (
    <div className="window-range">
      <select
        aria-label="查课教学周"
        value={slot.week}
        onChange={(e) => patch({ ...slot, week: Number(e.target.value) })}
      >
        {nums(20).map((n) => (
          <option key={n} value={n}>
            第{n}周
          </option>
        ))}
      </select>
      <select
        aria-label="查课星期"
        value={slot.dayIndex}
        onChange={(e) => patch({ ...slot, dayIndex: Number(e.target.value) })}
      >
        {days.map((day, i) => (
          <option key={day} value={i}>
            {day}
          </option>
        ))}
      </select>
      <select
        aria-label="开始节次"
        value={slot.start}
        onChange={(e) => {
          const start = Number(e.target.value);
          patch({ ...slot, start, end: Math.max(start, slot.end) });
        }}
      >
        {nums(13).map((n) => (
          <option key={n} value={n}>
            {n}节
          </option>
        ))}
      </select>
      至
      <select
        aria-label="结束节次"
        value={slot.end}
        onChange={(e) => patch({ ...slot, end: Number(e.target.value) })}
      >
        {nums(13)
          .slice(slot.start - 1)
          .map((n) => (
            <option key={n} value={n}>
              {n}节
            </option>
          ))}
      </select>
    </div>
  );
}
function Details({ row, slot, card }: { row: WindowRow; slot?: TimeSlot; card?: boolean }) {
  const c = row.course;
  return (
    <>
      <div className="window-meta">
        {c.teacher || '教师待定'} · {c.category} · {c.credits} 学分 · {row.role}
      </div>
      {c.schedules.map((s, i) => {
        const hit =
          slot &&
          s.dayIndex === slot.dayIndex &&
          s.weeks.includes(slot.week) &&
          s.start <= slot.end &&
          s.end >= slot.start;
        return (
          <div key={i} className="window-meet" data-hit={!!hit}>
            {hit ? (row.full ? '完整覆盖' : '部分命中') + ' · ' : ''}
            {s.day}{' '}
            {s.start > 0
              ? s.start + (s.start === s.end ? '' : '–' + s.end) + '节'
              : '时间待定'}{' '}
            · {s.weeksText || s.weeks.join('、') + '周'} {s.room}
          </div>
        );
      })}
      {row.previous && (
        <div className="window-warn">
          将替换 {row.previous.name} · {row.previous.teacher}
        </div>
      )}
      {row.clashes.map((s) => (
        <div className="window-warn" key={s}>
          {s}
        </div>
      ))}
      {(!card || row.pending > 0 || row.blocked) && (
        <div className={row.pending || row.blocked ? 'window-warn' : 'window-meta'}>
          {row.status}
        </div>
      )}
      <div className="window-benefit">{row.changes}</div>
    </>
  );
}

export function WindowResults({
  browse,
  patch,
  rows,
  back,
  save,
  plan,
  exit,
  selected,
}: {
  browse: CatalogBrowse;
  patch: (p: Partial<CatalogBrowse>) => void;
  rows: WindowRow[];
  selected: string[];
  exit: () => void;
  back: () => void;
  save: (row: WindowRow) => Promise<boolean>;
  plan: string;
}) {
  const { slot, target, fullOnly, eligibleOnly, visibleCount } = browse;
  const [chosen, choose] = useState<WindowRow | null>(null);
  const [added, setAdded] = useState<WindowRow['course'] | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, fail] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLDivElement>(null);
  const more = rows.length > visibleCount;
  const stale =
    chosen &&
    !rows.includes(chosen) &&
    !rows.some(
      (r) =>
        r.course.id === chosen.course.id &&
        r.changes === chosen.changes &&
        r.status === chosen.status &&
        r.previous?.id === chosen.previous?.id &&
        r.clashes.join() === chosen.clashes.join(),
    );
  return (
    <div className="window-list">
      <div className="window-toolbar" ref={first} tabIndex={-1}>
        <div className="window-title">
          <strong>
            {slot
              ? '按空档找课'
              : target
                ? '补足' + targets[target]
                : '学期候选'}
          </strong>
          <button onClick={exit} aria-label="返回之前的目录">返回目录</button>
          <button className="window-back" onClick={back}>{slot ? '回到原课表' : '返回培养进度'}</button>
        </div>
        {slot && <Range slot={slot} patch={(s) => patch({ slot: s })} />}
        <div className="window-options">
          {slot && (
            <button
              aria-pressed={!!fullOnly}
              onClick={() => patch({ fullOnly: !fullOnly })}
            >
              仅完整覆盖
            </button>
          )}
          <button
            aria-pressed={!!eligibleOnly}
            onClick={() => patch({ eligibleOnly: !eligibleOnly })}
          >
            仅学位可认定
          </button>
          <span aria-live="polite">{rows.length} 班次</span>
        </div>
        <details>
          <summary>排序依据</summary>
          默认先看可加入且没有已知冲突的班次，再看时间完整、覆盖范围和缺口贡献。同档按培养方案排序。若手动选择学分或时间排序，优先按该项排序。
          {slot ? '命中只看所选周与节次，冲突检查包含该班所有上课安排。' : ''}
          换班先排除原班。增量按当前本地方案试算，已修课程不重复计入，不保证有余量或学校认可。
        </details>
      </div>
      {!rows.length && (
        <div className="window-empty">
          {added && selected.includes(added.id)
            ? '「' + added.name + '」已计入当前方案，当前条件下没有其他候选。'
            : '没有符合当前条件的班次。'}
          可调整时段、取消筛选或返回。待排课不作为已知时间候选。
        </div>
      )}
      {rows.slice(0, visibleCount).map((row) => (
        <article key={row.course.id} className="entry window-card">
          <div className="window-title">
            <strong>{row.course.name}</strong>
            <span data-risk={row.clashes.length ? 'clash' : row.pending ? 'pending' : 'clear'}>
              {row.clashes.length ? '整班有冲突' : row.pending ? '仍有待排' : '无已知冲突'}
            </span>
          </div>
          <Details row={row} slot={slot} card />
          <button
            className="window-try"
            disabled={row.blocked}
            aria-label={'选择' + row.course.name}
            onClick={(e) => {
              trigger.current = e.currentTarget;
              fail(false);
              choose(row);
            }}
          >
            {row.blocked ? '暂不可加入' : row.previous ? '试排换班' : '试排'}
          </button>
        </article>
      ))}
      {more && (
        <button
          className="window-more"
          onClick={() => patch({ visibleCount: visibleCount + 24 })}
        >
          显示更多班次
        </button>
      )}
      <Dialog
        open={!!chosen}
        onOpenChange={(open) => {
          if (!open && !busy) choose(null);
        }}
      >
        <DialogContent
          className="window-dialog"
          finalFocus={() =>
            trigger.current?.isConnected ? trigger.current : first.current
          }
        >
          <DialogTitle>
            {chosen?.previous ? '换班试排' : '加入试排'} · {chosen?.course.name}
          </DialogTitle>
          <DialogDescription>
            {plan} · 确认前不改方案。全部课次均需参加。
          </DialogDescription>
          {chosen && <Details row={chosen} slot={slot} />}
          {stale && <p role="alert">方案已变化，请重新试排。</p>}
          {failure && (
            <p role="alert">未保存，请检查本机空间或刷新核对方案后重试。</p>
          )}
          <DialogFooter>
            <button disabled={busy} onClick={() => choose(null)}>
              取消
            </button>
            <button
              className="window-try"
              data-conflict={!!chosen?.clashes.length}
              disabled={!!stale || busy}
              onClick={async () => {
                if (!chosen || busy || stale) return;
                setBusy(true);
                const ok = await save(chosen);
                setBusy(false);
                if (ok) {
                  setAdded(chosen.course);
                  choose(null);
                } else fail(true);
              }}
            >
              {busy
                ? '正在保存…'
                : (chosen?.clashes.length ? '保留冲突并' : '确认') +
                  (chosen?.previous ? '换班' : '加入')}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
