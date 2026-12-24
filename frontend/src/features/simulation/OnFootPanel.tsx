import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useT, type T } from '../../i18n';
import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import type { FootAction } from '../../simulation/player/OnFoot';
import { PRODUCT_BY_ID } from '../../simulation/player/shops';
import { StartupChecklist, type VoiceMode } from './Instructor';
import { useLang } from '../../i18n';
import { speak, stopSpeaking } from './voice';
import { playNote } from './uiSound';

const yen = (n: number) => `¥${n.toLocaleString('ja-JP')}`;

export function footActionText(a: FootAction, t: T): string {
  switch (a.kind) {
    case 'get_in':
      return t('Get in', '乗る');
    case 'enter_shop':
      return t(`Go into ${a.shop.name}`, `${a.shop.nameJa}に入る`);
    case 'take':
      return t(`Take: ${a.product.en} ${yen(a.product.price)}`, `取る：${a.product.ja} ${yen(a.product.price)}`);
    case 'pay':
      return t(`Pay ${yen(a.total)}`, `${yen(a.total)} を支払う`);
    case 'leave_shop':
      return t('Leave the shop', '店を出る');
  }
}

function Key({ children }: { children: ReactNode }) {
  return <kbd className="rounded-md border border-white/25 bg-white/10 px-1.5 py-0.5 font-mono text-xs">{children}</kbd>;
}

/**
 * Everything outside normal driving: the offer to get out, the shopping list and controls on foot, and
 * the start-up steps when getting back in.
 */
export function OnFootPanel({ engine, voice: setting, onAct }: { engine: SimulationEngine; voice: VoiceMode; onAct: () => void }) {
  const t = useT();
  const lang = useLang();
  const voice = setting === 'auto' ? lang : setting;
  const [, tick] = useState(0);
  const spoken = useRef('');
  useEffect(() => {
    const iv = setInterval(() => {
      // Without an instructor on board the start-up routine still talks you through the steps.
      if (!engine.lesson)
        for (let q = engine.instructorQueue.shift(); q; q = engine.instructorQueue.shift()) {
          if (q.kind === 'warning') playNote('attention');
          const text = voice === 'en' ? q.say.en : q.say.ja;
          if (voice === 'off' || (text === spoken.current && q.kind !== 'warning')) continue;
          stopSpeaking();
          speak(text, voice === 'en' ? 'en' : 'ja');
          spoken.current = text;
        }
      tick((x) => x + 1);
    }, 120);
    return () => clearInterval(iv);
  }, [engine, voice]);
  if (engine.lesson) return null;

  const w = engine.walker;
  const errand = engine.mission?.def.errand;
  const bought = engine.mission?.bought;
  const button = 'pointer-events-auto flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-base font-semibold text-white shadow-xl hover:bg-brand-500';
  const bottom = 'absolute bottom-32 left-1/2 -translate-x-1/2';

  if (!w) {
    const su = engine.startup;
    if (su && !su.complete)
      return (
        <div className="absolute top-24 right-4 left-4 mx-auto max-w-[540px] lg:top-[13.5rem] rounded-2xl border border-white/15 bg-slate-950/85 p-3 text-white shadow-2xl">
          <div className="flex items-baseline justify-between gap-3">
            <b>{t('Before you drive on', '発進前の手順')}</b>
            <span className="font-mono text-xs text-slate-400">
              {Math.min(su.index + 1, su.items.length)}/{su.items.length}
            </span>
          </div>
          <p className={`mt-0.5 text-sm ${su.messageKind === 'feedback' ? 'text-amber-200' : 'text-slate-200'}`}>{t(su.message.en, su.message.ja)}</p>
          <StartupChecklist engine={engine} />
          {su.current?.id === 'go' && <p className="mt-2 text-sm text-brand-200">{t('Parked facing the shop? Hold S / ↓ to back out, and watch behind you.', '前向き駐車のときは S / ↓ を長押しして後退で出ます。後ろに注意しましょう。')}</p>}
        </div>
      );
    // At a standstill: near a shop, or where the errand wants you to get out.
    const v = engine.vehicle;
    const shopNear = engine.shops.some((s) => Math.hypot(s.door.x - v.pos.x, s.door.z - v.pos.z) < 40);
    const shopping = engine.mission?.stage === 'shop';
    if (engine.stayReason() || engine.simTime < 4 || (!shopNear && !shopping)) return shopping ? <p className={`${bottom} rounded-lg bg-slate-950/80 px-4 py-2 text-sm text-white`}>{t('Park in the car park and stop completely, then press F to get out.', '駐車場に入れて完全に停止し、F キーで車を降りましょう。')}</p> : null;
    return (
      <button type="button" onClick={onAct} className={`${bottom} ${button}`}>
        <Key>F</Key> {engine.params.kind && engine.params.kind !== 'car' ? t('Get off', '降りる') : t('Get out', '車を降りる')}
      </button>
    );
  }

  const a = engine.footAction();
  const goal = w.shop
    ? w.basket.length
      ? t('Take your things to the counter and pay.', '商品をレジに持っていき、支払いましょう。')
      : w.bag.length
        ? t('Leave by the door you came in.', '入口から外に出ましょう。')
        : t('Walk up to a shelf and take what you need.', '棚の前へ行き、必要な物を取りましょう。')
    : engine.mission?.stage === 'shop'
      ? t('Walk to the shop door (blue light).', '店の入口（青い光）まで歩きましょう。')
      : t('Your vehicle is at the blue light.', '車は青い光のところにあります。');
  return (
    <>
      <div className="absolute bottom-4 left-4 w-72 rounded-xl border border-white/15 bg-slate-950/85 p-4 text-sm text-white shadow-2xl">
        <p className="font-semibold">{goal}</p>
        {errand && (
          <ul className="mt-2 space-y-1">
            {errand.items.map((id) => {
              const p = PRODUCT_BY_ID[id];
              const done = bought!.has(id);
              const inBasket = w.basket.some((x) => x.id === id);
              return (
                <li key={id} className={done ? 'text-emerald-300' : inBasket ? 'text-brand-200' : 'text-slate-200'}>
                  {done ? '✓' : inBasket ? '🧺' : '○'} {t(p.en, p.ja)}
                  {inBasket && !done ? ` · ${t('in the basket', 'かごの中')}` : ''}
                </li>
              );
            })}
          </ul>
        )}
        {!errand && w.basket.length > 0 && <p className="mt-2 text-brand-200">🧺 {w.basket.map((x) => t(x.en, x.ja)).join(', ')}</p>}
        <dl className="mt-3 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 border-t border-white/10 pt-3 text-xs text-slate-300">
          <dt><Key>W</Key> <Key>S</Key></dt><dd>{t('Walk forward / back', '前へ・後ろへ歩く')}</dd>
          <dt><Key>A</Key> <Key>D</Key></dt><dd>{t('Turn left / right', '左・右を向く')}</dd>
          <dt><Key>{t('Space', 'スペース')}</Key></dt><dd>{t('Run (outside)', '走る（屋外）')}</dd>
          <dt><Key>F</Key></dt><dd>{t('Get in, enter, take, pay', '乗る・入る・取る・支払う')}</dd>
          <dt><Key>C</Key></dt><dd>{t('Change the view', '視点を切り替える')}</dd>
        </dl>
      </div>
      {a && (
        <button type="button" onClick={onAct} className={`${bottom} ${button}`}>
          <Key>F</Key> {footActionText(a, t)}
        </button>
      )}
    </>
  );
}
