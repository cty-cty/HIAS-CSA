import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';

type Gesture = {
  id: number;
  x: number;
  y: number;
  lastX: number;
  lastTime: number;
  speed: number;
  locked: boolean;
  width: number;
};

export function DateStrip({
  renderWeek,
  turn,
}: {
  renderWeek: (offset: number) => ReactNode;
  turn: (direction: number) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const suppress = useRef(false);
  const motion = useRef<Animation | null>(null);

  function reset() {
    gesture.current = null;
    motion.current?.cancel();
    if (track.current) track.current.style.transform = '';
  }
  useEffect(() => {
    window.addEventListener('blur', reset);
    window.addEventListener('pagehide', reset);
    return () => {
      window.removeEventListener('blur', reset);
      window.removeEventListener('pagehide', reset);
      reset();
    };
  }, []);

  function start(e: PointerEvent<HTMLElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    suppress.current = false;
    gesture.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      lastX: e.clientX,
      lastTime: e.timeStamp,
      speed: 0,
      locked: false,
      width: e.currentTarget.clientWidth,
    };
  }
  function move(e: PointerEvent<HTMLElement>) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId || !track.current) return;
    const dx = e.clientX - g.x;
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      reset();
      return;
    }
    if (!g.locked) {
      const dy = Math.abs(e.clientY - g.y);
      if (Math.max(Math.abs(dx), dy) < 7) return;
      if (Math.abs(dx) < dy * 1.35) {
        gesture.current = null;
        return;
      }
      g.locked = true;
      suppress.current = true;
      e.currentTarget.setPointerCapture(g.id);
      motion.current?.cancel();
    }
    g.speed = (e.clientX - g.lastX) / Math.max(8, e.timeStamp - g.lastTime);
    g.lastX = e.clientX;
    g.lastTime = e.timeStamp;
    const distance = Math.max(-g.width, Math.min(g.width, dx));
    track.current.style.transform = 'translate3d(' + distance + 'px,0,0)';
  }
  function finish(e: PointerEvent<HTMLElement>, cancelled = false) {
    const g = gesture.current;
    const el = track.current;
    if (!g || g.id !== e.pointerId || !el) return;
    gesture.current = null;
    if (!g.locked) return;
    const dx = Math.max(-g.width, Math.min(g.width, g.lastX - g.x));
    const flick =
      e.timeStamp - g.lastTime < 90 &&
      Math.abs(dx) >= 24 &&
      g.speed * Math.sign(dx) >= 0.55;
    const change = !cancelled && (Math.abs(dx) >= g.width * 0.23 || flick);
    const direction = change ? -Math.sign(dx) : 0;
    if (e.currentTarget.hasPointerCapture(g.id))
      e.currentTarget.releasePointerCapture(g.id);
    // Rebase one week before paint, then glide the remaining distance.
    if (direction) flushSync(() => turn(direction));
    el.style.transform = '';
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    motion.current = el.animate(
      [
        { transform: 'translate3d(' + (dx + direction * g.width) + 'px,0,0)' },
        { transform: 'translate3d(0,0,0)' },
      ],
      { duration: change ? 270 : 180, easing: 'cubic-bezier(.2,.75,.25,1)' },
    );
  }

  return (
    <section
      className="date-strip"
      aria-label="按日期查看安排，可左右滑动翻周"
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={(e) => finish(e)}
      onPointerCancel={(e) => finish(e, true)}
      onLostPointerCapture={(e) => {
        if (e.target === e.currentTarget && gesture.current?.locked)
          finish(e, true);
      }}
      onClickCapture={(e) => {
        if (e.detail && suppress.current) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <div className="date-track" ref={track}>
        <div className="days">{renderWeek(0)}</div>
        {[-1, 1].map((offset) => (
          <div
            className="days"
            key={offset}
            inert
            aria-hidden="true"
            style={{ transform: 'translateX(' + offset * 100 + '%)' }}
          >
            {renderWeek(offset)}
          </div>
        ))}
      </div>
    </section>
  );
}
