import type { Course } from './course-explorer';
import { ArrowRight, MapPin } from 'lucide-react';
import { sectionNumber, courseTitle, slots } from './section-groups';
function time(s: Course['schedules'][number]) {
  return s.start && s.dayIndex >= 0
    ? s.day + ' ' + s.start + (s.end !== s.start ? '–' + s.end : '') + ' 节'
    : s.periodText || '时间待定';
}
type Context = {
  picked: string[];
  clashes: (c: Course) => Course[];
  known: (c: Course) => boolean;
  pending: (c: Course) => number;
};
export function FamilyCard({
  courses,
  total,eligibility,
  picked,
  clashes,
  known,
  pending,
  quick,
  open,
}: Context & {
  courses: Course[];
  total: Course[];eligibility:React.ReactNode;
  quick?: {
    preview?: Course;
    tryCourse: (c: Course) => void;
    toggle: (id: string) => void;
  };
  open: (c?: Course) => void;
}) {
  const c = courses[0],
    current = total.find((x) => picked.includes(x.id));
  const free = courses.filter((x) => known(x) && !clashes(x).length).length;
  const groups = slots(courses);
  return (
    <article
      className="family-card"
      data-picked={!!current}
      data-quick={!!quick}
    >
      <div className="family-info">
        <h3>
          <button onClick={() => open()}>{courseTitle(c)}</button>
          <strong>{c.credits} 学分</strong>
        </h3>
        <p>
          {eligibility} <em>{c.category}</em> {total.length} 个班 · 限选 1 个　{c.examMode}
        </p>
      </div>
      {quick ? (
        <div className="quick-list" aria-label="班次与冲突">
          {pending(c) > 0 && (
            <p className="pending-classes">
              仍有 {pending(c)} 门排课待定，仅核对已知时段。
            </p>
          )}
          {courses.map((item) => {
            const selected = picked.includes(item.id),
              peers = clashes(item);
            return (
              <fieldset
                key={item.id}
                aria-label={item.name + ' · ' + item.teacher}
                className="quick-section"
                data-picked={selected}
                data-preview={quick.preview === item}
                data-busy={!!peers.length}
              >
                <button
                  className="quick-info"
                  onClick={() => open(item)}
                  aria-label={'查看' + item.name + '班次详情'}
                >
                  <b>
                    {sectionNumber(item)}
                    {' · '}
                    {item.name.split('班-')[1] || item.teacher}
                  </b>
                  <span>
                    {item.name.includes('班-') ? item.teacher + ' · ' : ''}
                    {item.schedules.map(time).join('、') || '待排课'}
                  </span>
                  <small>
                    {item.schedules
                      .map((s) =>
                        [s.weeksText, s.room].filter(Boolean).join(' · '),
                      )
                      .join('、')}
                  </small>
                  {peers.length > 0 && (
                    <em>与{peers.map(courseTitle).join('、')}冲突</em>
                  )}
                </button>
                {selected ? (
                  <strong>✓ 已选</strong>
                ) : (
                  <>
                    <button
                      className="quick-try"
                      onClick={() => quick.tryCourse(item)}
                    >
                      试排
                    </button>
                    <button
                      className="quick-join"
                      onClick={() => quick.toggle(item.id)}
                    >
                      {peers.length ? '核对' : current ? '换班' : '加入'}
                    </button>
                  </>
                )}
              </fieldset>
            );
          })}
        </div>
      ) : (
        <div className="family-times">
          {groups.map((items) => {
            const first = items[0],
              active = items.some((x) => picked.includes(x.id)),
              conflict = clashes(first).length > 0;
            return (
              <button
                key={first.id}
                data-active={active}
                data-clash={conflict}
                onClick={() =>
                  open(items.find((x) => picked.includes(x.id)) ?? first)
                }
              >
                {first.schedules.map((s, i) => (
                  <span key={i}>
                    {time(s)}
                    {groups.some(
                      (g) =>
                        g[0] !== first &&
                        g[0].schedules.some((t) => time(t) === time(s)),
                    ) && ' ' + s.weeksText}
                  </span>
                ))}
                {!first.schedules.length && '时间待定'}
                {active ? ' ✓' : ''}
                {conflict ? ' 冲突' : ''}
              </button>
            );
          })}
        </div>
      )}
      <div className="family-action">
        <span>
          {current
            ? '已选 ' + sectionNumber(current) + ' · ' + current.teacher
            : courses.length < total.length
              ? courses.length + ' 个班符合筛选'
              : free + ' 个班无已知冲突'}
        </span>
        <button onClick={() => open()}>
          {current ? '更换' : '选择'}班次 <ArrowRight size={16} />
        </button>
      </div>
    </article>
  );
}
export function SectionGroups({
  courses,
  focus,
  picked,
  clashes,
  known,
  pending,
  shared,
  select,
  detail,
}: Context & {
  courses: Course[];
  focus?: Course;
  shared?: string;
  select: (c: Course) => void;
  detail: (c: Course) => void;
}) {
  return (
    <div className="slot-groups">
      {slots(courses).map((items) => {
        const first = items[0],
          peers = clashes(first),
          current = items.some((c) => picked.includes(c.id));
        return (
          <section key={first.id} className="slot-group">
            <header>
              <div>
                {first.schedules.map((s, i) => (
                  <div key={i}>
                    {time(s)} {!shared && <small>{s.weeksText}</small>}
                  </div>
                ))}
                {!first.schedules.length && '时间待定'}
              </div>
              <span data-clash={!!peers.length}>
                {peers.length
                  ? '与' + peers.map(courseTitle).join('、') + '冲突'
                  : current
                    ? '当前时段'
                    : known(first)
                      ? pending(first)
                        ? '无已知冲突'
                        : '无冲突'
                      : '待排课'}
              </span>
            </header>
            <div className="slot-options">
              {items.map((c) => (
                <div
                  key={c.id}
                  className="hs-class"
                  data-current={focus === c}
                  data-picked={picked.includes(c.id)}
                >
                  <label>
                    <input
                      type="radio"
                      name="section"
                      aria-label={c.name}
                      checked={focus === c}
                      onChange={() => select(c)}
                    />
                    <strong>
                      {sectionNumber(c)}　{c.name.split('班-')[1]}
                    </strong>
                    <span>
                      {c.teacher}{' '}
                      {c.schedules.map((s, i) => (
                        <span key={i}>
                          <MapPin />
                          {s.room || '地点待定'}
                        </span>
                      ))}
                    </span>
                    {picked.includes(c.id) && <small>✓ 已选</small>}
                  </label>
                  <button
                    aria-label={c.name + '详情'}
                    onClick={() => detail(c)}
                  >
                    详情
                  </button>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
