import { useEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import type { RawControls } from '../../simulation/controls/InputShaper';
import type { ControlAction } from '../../simulation/controls/KeyboardControls';
import { HEAD_LOOK } from '../../simulation/controls/headLook';
import { HORN } from '../../simulation/controls/horn';
import { TOUCH_STEER } from '../../simulation/controls/touchInput';
import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import { useSimStore } from '../../stores/simStore';
import { useT } from '../../i18n';

/** True on phones and tablets (a finger is the main pointer). `?touch=1` / `?touch=0` overrides. */
export function useTouchDevice(): boolean {
  const [touch, setTouch] = useState(() => detect());
  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    const on = () => setTouch(detect());
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return touch;
}

/** Phone-sized touch screen (short side under 600 px): the HUD is cut down to the essentials. */
export function usePhoneLayout(touch: boolean): boolean {
  const calc = () => touch && Math.min(window.innerWidth, window.innerHeight) < 600;
  const [phone, setPhone] = useState(calc);
  useEffect(() => {
    const on = () => setPhone(touch && Math.min(window.innerWidth, window.innerHeight) < 600);
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [touch]);
  return phone;
}

function detect(): boolean {
  const q = new URLSearchParams(window.location.search).get('touch');
  if (q === '1') return true;
  if (q === '0') return false;
  return window.matchMedia('(pointer: coarse)').matches;
}

/** Keep receiving a finger's events even when it slides off the control. */
function capture(e: RPointerEvent): void {
  try {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  } catch {
    // Not an active pointer (synthetic event): fine, just no capture.
  }
}

/** Lock-to-lock of the on-screen wheel: ±150° of finger rotation is full steering lock. */
const WHEEL_LOCK = (150 * Math.PI) / 180;

/**
 * On-screen driving controls for phones and tablets: a steering wheel you turn with a finger
 * (left), brake and accelerator pedals (right) and a strip of buttons for the keys
 * (indicators, gear, parking brake, camera, lights, rear camera, look left / right).
 */
export function TouchControls({ raw, engine, onAction }: { raw: RawControls; engine: SimulationEngine; onAction: (a: ControlAction) => void }) {
  const t = useT();
  const hud = useSimStore((s) => s.hud);
  const rearCam = useSimStore((s) => s.rearCam);
  const compact = useSimStore((s) => s.compact);
  const [more, setMore] = useState(false);
  const [phoneNote, setPhoneNote] = useState(true);
  useEffect(() => {
    const id = window.setTimeout(() => setPhoneNote(false), 7000);
    return () => window.clearTimeout(id);
  }, []);
  const [needsStart, setNeedsStart] = useState(() => !!engine.startup && !engine.startup.complete);
  const [lights, setLights] = useState(() => engine.headlightsOn);
  const [portrait, setPortrait] = useState(() => window.innerHeight > window.innerWidth);
  const kind = engine.params.kind ?? 'car';
  const twoWheel = kind !== 'car';

  useEffect(() => {
    const id = window.setInterval(() => {
      setNeedsStart(!!engine.startup && !engine.startup.complete);
      setLights(engine.headlightsOn);
    }, 300);
    const onResize = () => setPortrait(window.innerHeight > window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('resize', onResize);
      TOUCH_STEER.steer = null;
      raw.up = raw.down = raw.handbrake = false;
    };
  }, [engine, raw]);

  const hold = (key: 'up' | 'down' | 'handbrake') => ({
    onPointerDown: (e: RPointerEvent) => {
      capture(e);
      raw[key] = true;
    },
    onPointerUp: () => (raw[key] = false),
    onPointerCancel: () => (raw[key] = false),
  });
  const horn = {
    onPointerDown: (e: RPointerEvent) => {
      capture(e);
      HORN.touch = true;
    },
    onPointerUp: () => (HORN.touch = false),
    onPointerCancel: () => (HORN.touch = false),
  };
  // Look back over the left or right shoulder (same as G / G + X).
  const lookBack = (side: 'left' | 'right') => {
    const set = (on: boolean) => {
      HEAD_LOOK.back = on;
      if (side === 'right') HEAD_LOOK.right = on;
    };
    return {
      onPointerDown: (e: RPointerEvent) => {
        capture(e);
        set(true);
      },
      onPointerUp: () => set(false),
      onPointerCancel: () => set(false),
    };
  };
  const look = (side: 'left' | 'right') => ({
    onPointerDown: (e: RPointerEvent) => {
      capture(e);
      HEAD_LOOK[side] = true;
    },
    onPointerUp: () => (HEAD_LOOK[side] = false),
    onPointerCancel: () => (HEAD_LOOK[side] = false),
  });

  return (
    <div className="pointer-events-none absolute inset-0 z-20 select-none" style={{ touchAction: 'none' }}>
      {compact && phoneNote && (
        <button
          type="button"
          onClick={() => setPhoneNote(false)}
          className="pointer-events-auto absolute inset-x-3 top-24 rounded-lg bg-slate-950/85 px-3 py-2 text-center text-xs text-brand-100 shadow"
        >
          💻 {t('Best on a PC or tablet — phones may lag. (tap to close)', 'PC・タブレット推奨。スマホでは重くなることがあります（タップで閉じる）')}
        </button>
      )}

      {twoWheel ? (
        <>
          {/* Motorbike / bicycle: no steering wheel or car pedals. Hold to lean left or right, and a
              throttle (motorbike) or pedal (bicycle) with a brake lever on the right. */}
          <LeanButtons compact={compact} />
          <div className={`pointer-events-auto absolute right-3 bottom-3 flex items-end ${compact ? 'gap-2' : 'gap-3'}`}>
            <Pedal
              label={t('Brake', 'ブレーキ')}
              sub={compact ? undefined : t('front + rear lever', '前後ブレーキ')}
              className={compact ? 'h-20 w-20 rounded-full' : 'h-24 w-24 rounded-full sm:h-28 sm:w-28'}
              {...hold('down')}
            />
            <Pedal
              label={kind === 'bicycle' ? t('Pedal', 'こぐ') : t('Throttle', 'アクセル')}
              sub={compact ? undefined : kind === 'bicycle' ? t('hold to pedal', '長押しでこぐ') : t('twist grip', 'スロットル')}
              className={compact ? 'h-24 w-20 rounded-full' : 'h-28 w-24 rounded-full sm:h-32 sm:w-28'}
              {...hold('up')}
            />
          </div>
        </>
      ) : (
        <>
          <SteeringWheel size={compact ? (portrait ? 'h-32 w-32' : 'h-28 w-28') : 'h-36 w-36 sm:h-44 sm:w-44'} />

          {/* Pedals: brake (wide) and accelerator (tall), like a real car's right foot. */}
          <div className={`pointer-events-auto absolute right-3 bottom-3 flex items-end ${compact ? 'gap-2' : 'gap-3'}`}>
            <Pedal
              label={t('Brake', 'ブレーキ')}
              sub={compact ? undefined : t('hold at a stop: reverse', '停止中に長押し：後退')}
              className={compact ? 'h-20 w-20' : 'h-24 w-24 sm:h-28 sm:w-28'}
              {...hold('down')}
            />
            <Pedal label={t('Accel', 'アクセル')} className={compact ? 'h-28 w-14' : 'h-32 w-16 sm:h-40 sm:w-20'} {...hold('up')} />
          </div>
        </>
      )}

      {/* Button strip: bottom centre; on an upright phone, a row above the wheel and pedals. */}
      <div
        className={`pointer-events-auto absolute flex flex-wrap justify-center gap-1.5 ${
          compact && portrait ? 'inset-x-2 bottom-40' : `bottom-3 left-1/2 -translate-x-1/2 ${compact ? 'max-w-[44vw]' : 'max-w-[52vw]'}`
        }`}
      >
        <Btn on={hud.indicator === 'left'} onClick={() => onAction('indicator_left')} title={t('Left indicator', '左ウインカー')}>◀</Btn>
        <Btn on={hud.indicator === 'right'} onClick={() => onAction('indicator_right')} title={t('Right indicator', '右ウインカー')}>▶</Btn>
        {!twoWheel && (
          <>
            <Btn onClick={() => onAction('shift_down')} title={t('Gear down / reverse', 'シフトダウン / R')}>
              {hud.manual ? '▼' : 'R'}
            </Btn>
            <span className="flex h-11 min-w-11 items-center justify-center rounded-lg bg-slate-950/70 px-2 font-mono text-lg font-bold text-white">{hud.gear}</span>
            <Btn onClick={() => onAction('shift_up')} title={t('Gear up / drive', 'シフトアップ / D')}>
              {hud.manual ? '▲' : 'D'}
            </Btn>
          </>
        )}
        <HoldBtn title={t('Horn (hold) — bell on a bicycle', 'クラクション（長押し）— 自転車はベル')} {...horn}>
          📯
        </HoldBtn>
        {compact && (
          <Btn on={more} onClick={() => setMore((m) => !m)} title={t('More controls', 'その他の操作')}>
            ⋯
          </Btn>
        )}
        {(!compact || more) && (
          <>
        {!twoWheel && (
          <HoldBtn title={t('Parking brake (hold)', 'サイドブレーキ（長押し）')} {...hold('handbrake')}>
            P
          </HoldBtn>
        )}
        <HoldBtn title={t('Look left (hold)', '左を見る（長押し）')} {...look('left')}>
          👀◀
        </HoldBtn>
        <HoldBtn title={t('Look right (hold)', '右を見る（長押し）')} {...look('right')}>
          ▶👀
        </HoldBtn>
        <HoldBtn title={t('Look back over the left shoulder (hold)', '左肩越しに後方確認（長押し）')} {...lookBack('left')}>
          ↰👀
        </HoldBtn>
        <HoldBtn title={t('Look back over the right shoulder (hold)', '右肩越しに後方確認（長押し）')} {...lookBack('right')}>
          👀↱
        </HoldBtn>
        <Btn onClick={() => onAction('camera')} title={t('Camera view', '視点切替')}>🎥</Btn>
        <Btn on={lights} onClick={() => onAction('headlights')} title={t('Headlights', 'ライト')}>💡</Btn>
        {!twoWheel && <Btn on={rearCam} onClick={() => onAction('rear_camera')} title={t('Rear camera', 'バックモニター')}>📷</Btn>}
          </>
        )}
      </div>

      {needsStart && (
        <button
          type="button"
          onClick={() => onAction('autostart')}
          className="pointer-events-auto absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-xl bg-emerald-600 px-5 py-3 text-base font-semibold text-white shadow-lg"
        >
          🔑 {t('Get ready & start the engine', '発進準備・エンジン始動')}
        </button>
      )}
    </div>
  );
}

/**
 * Two-wheeler steering: two large hold buttons. Holding one leans the bike that way, building up over
 * about half a second like a real rider's lean; letting go brings it upright again.
 */
function LeanButtons({ compact }: { compact: boolean }) {
  const t = useT();
  const held = useRef<{ left: boolean; right: boolean }>({ left: false, right: false });
  const [shown, setShown] = useState<'left' | 'right' | null>(null);
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lean = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const target = (held.current.left ? 1 : 0) - (held.current.right ? 1 : 0); // left = positive steer
      const rate = target === 0 ? 4 : 2.2;
      lean += Math.sign(target - lean) * Math.min(Math.abs(target - lean), rate * dt);
      TOUCH_STEER.steer = target === 0 && Math.abs(lean) < 0.01 ? null : lean;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      TOUCH_STEER.steer = null;
    };
  }, []);
  const press = (side: 'left' | 'right') => ({
    onPointerDown: (e: RPointerEvent) => {
      capture(e);
      held.current[side] = true;
      setShown(side);
    },
    onPointerUp: () => {
      held.current[side] = false;
      setShown(null);
    },
    onPointerCancel: () => {
      held.current[side] = false;
      setShown(null);
    },
  });
  const size = compact ? 'h-20 w-20 text-2xl' : 'h-24 w-24 text-3xl sm:h-28 sm:w-28';
  const cls = (side: 'left' | 'right') =>
    `flex items-center justify-center rounded-full border-2 font-bold text-white shadow-lg transition ${size} ${
      shown === side ? 'scale-95 border-brand-300 bg-slate-700/90' : 'border-white/25 bg-slate-900/70'
    }`;
  return (
    <div className={`pointer-events-auto absolute bottom-3 left-3 flex items-end ${compact ? 'gap-2' : 'gap-3'}`} style={{ touchAction: 'none' }}>
      <div role="button" aria-label={t('Lean left (hold)', '左に傾ける（長押し）')} className={cls('left')} {...press('left')}>
        ↶
      </div>
      <div role="button" aria-label={t('Lean right (hold)', '右に傾ける（長押し）')} className={cls('right')} {...press('right')}>
        ↷
      </div>
    </div>
  );
}

/** Steering wheel turned by dragging a finger round it; springs back to centre when released. */
function SteeringWheel({ size }: { size: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [angle, setAngle] = useState(0);
  const drag = useRef<{ id: number; last: number; rot: number } | null>(null);
  const raf = useRef(0);

  const centreAngle = (e: RPointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
  };
  const apply = (rot: number) => {
    const clamped = Math.max(-WHEEL_LOCK, Math.min(WHEEL_LOCK, rot));
    TOUCH_STEER.steer = -clamped / WHEEL_LOCK; // clockwise (right) = negative steer
    setAngle(clamped);
    return clamped;
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  return (
    <div
      ref={ref}
      className={`pointer-events-auto absolute bottom-3 left-3 ${size}`}
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        cancelAnimationFrame(raf.current);
        capture(e);
        drag.current = { id: e.pointerId, last: centreAngle(e), rot: angle };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const a = centreAngle(e);
        let delta = a - d.last;
        if (delta > Math.PI) delta -= 2 * Math.PI;
        if (delta < -Math.PI) delta += 2 * Math.PI;
        d.last = a;
        d.rot = apply(d.rot + delta);
      }}
      onPointerUp={() => {
        // Self-centring, like a real wheel when you relax your grip.
        let rot = drag.current?.rot ?? angle;
        drag.current = null;
        let prev = performance.now();
        const back = (now: number) => {
          const dt = (now - prev) / 1000;
          prev = now;
          rot *= Math.exp(-dt * 6);
          if (Math.abs(rot) < 0.01) {
            setAngle(0);
            TOUCH_STEER.steer = null;
            return;
          }
          apply(rot);
          raf.current = requestAnimationFrame(back);
        };
        raf.current = requestAnimationFrame(back);
      }}
      onPointerCancel={() => {
        drag.current = null;
        setAngle(0);
        TOUCH_STEER.steer = null;
      }}
    >
      <svg viewBox="-50 -50 100 100" className="h-full w-full drop-shadow-lg" style={{ transform: `rotate(${(angle * 180) / Math.PI}deg)` }}>
        <circle r="45" fill="none" stroke="rgba(15,23,42,0.75)" strokeWidth="9" />
        <circle r="45" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" />
        <path d="M-41 4 L-12 8 L12 8 L41 4" fill="none" stroke="rgba(15,23,42,0.75)" strokeWidth="7" strokeLinecap="round" />
        <path d="M0 10 L0 42" stroke="rgba(15,23,42,0.75)" strokeWidth="7" strokeLinecap="round" />
        <circle r="11" fill="rgba(15,23,42,0.85)" stroke="rgba(255,255,255,0.3)" />
        <rect x="-3" y="-49" width="6" height="9" rx="2" fill="#f59e0b" />
      </svg>
    </div>
  );
}

function Pedal({ label, sub, className, ...h }: { label: string; sub?: string; className: string } & Record<string, unknown>) {
  const [down, setDown] = useState(false);
  const p = h as { onPointerDown: (e: RPointerEvent) => void; onPointerUp: () => void; onPointerCancel: () => void };
  return (
    <div
      role="button"
      aria-label={label}
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        setDown(true);
        p.onPointerDown(e);
      }}
      onPointerUp={() => {
        setDown(false);
        p.onPointerUp();
      }}
      onPointerCancel={() => {
        setDown(false);
        p.onPointerCancel();
      }}
      className={`flex flex-col items-center justify-end rounded-xl border-2 pb-2 text-center text-xs font-semibold text-white shadow-lg transition ${className} ${
        down ? 'scale-95 border-brand-300 bg-slate-700/90' : 'border-white/25 bg-slate-900/70'
      } bg-[repeating-linear-gradient(0deg,transparent_0_9px,rgba(255,255,255,0.08)_9px_11px)]`}
    >
      <span>{label}</span>
      {sub && <span className="px-1 text-[9px] leading-tight font-normal text-slate-300">{sub}</span>}
    </div>
  );
}

function Btn({ children, onClick, on, title }: { children: ReactNode; onClick: () => void; on?: boolean; title: string }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={`flex h-11 min-w-11 items-center justify-center rounded-lg px-2 text-base font-bold shadow ${on ? 'bg-amber-400 text-slate-900' : 'bg-slate-950/70 text-white active:bg-slate-700'}`}
    >
      {children}
    </button>
  );
}

function HoldBtn({ children, title, ...h }: { children: ReactNode; title: string } & Record<string, unknown>) {
  const [down, setDown] = useState(false);
  const p = h as { onPointerDown: (e: RPointerEvent) => void; onPointerUp: () => void; onPointerCancel: () => void };
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        setDown(true);
        p.onPointerDown(e);
      }}
      onPointerUp={() => {
        setDown(false);
        p.onPointerUp();
      }}
      onPointerCancel={() => {
        setDown(false);
        p.onPointerCancel();
      }}
      className={`flex h-11 min-w-11 items-center justify-center rounded-lg px-2 text-sm font-bold shadow ${down ? 'bg-brand-500 text-white' : 'bg-slate-950/70 text-white'}`}
    >
      {children}
    </button>
  );
}
