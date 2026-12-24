import type { BehaviourEvent } from '../../simulation/telemetry/types';
import type { EnvironmentConfig } from '../../simulation/scenarios/types';
import { envDarkness, envIntensity } from '../../simulation/scenarios/types';
import { SITUATION_TEXT, outcomeText } from '../../simulation/situations/texts';
import type { SituationKind, SituationOutcome } from '../../simulation/situations/SituationSystem';
import type { DrivePrompt } from '../../stores/simStore';

type PromptIn = Omit<DrivePrompt, 'id' | 'shownAt' | 'durationMs'> & {
  durationMs?: number;
};

/** A prompt for a driving event (null = nothing to show). Shown in free drives, missions and lessons alike. */
export function promptForEvent(e: BehaviourEvent): PromptIn | null {
  switch (e.type) {
    case 'situation_start': {
      const x = SITUATION_TEXT[e.data.situation as SituationKind];
      return { key: 'situation', icon: x.icon, tone: 'warn', ...x.start, durationMs: 7000 };
    }
    case 'situation_result': {
      const kind = e.data.situation as SituationKind;
      const good = e.data.outcome === 'good';
      return { key: 'situation', icon: good ? '👍' : SITUATION_TEXT[kind].icon, tone: good ? 'info' : 'warn', ...outcomeText(kind, e.data.outcome as SituationOutcome), durationMs: 5500 };
    }
    case 'battery_low':
      return { key: 'battery', icon: '🔋', tone: 'warn', en: 'Battery at 20 %. Stop and press J to swap in a charged battery, or the assist will stop soon.', ja: 'バッテリー残り20%。止まって J で交換しないと、まもなくアシストが止まります。' };
    case 'battery_charge_start':
      return { key: 'battery', icon: '🔌', tone: 'info', en: 'Swapping the battery… stay stopped for about 4 seconds.', ja: 'バッテリー交換中… 約4秒そのまま止まっていてください。' };
    case 'battery_charge_refused':
      return { key: 'battery', icon: '🔌', tone: 'warn', en: 'Stop first, then press J to swap the battery.', ja: 'まず止まってから J でバッテリーを交換してください。' };
    case 'battery_recharged':
      return { key: 'battery', icon: '🔋', tone: 'info', en: 'Battery full — electric assist is back.', ja: 'バッテリー満タン。アシストが復活しました。' };
    case 'cycle_on_sidewalk':
      return {
        key: 'cycle_walk',
        icon: '🚲',
        tone: 'info',
        en: 'On the pavement: ride slowly (walking pace) on the roadway side and give way to pedestrians. Faster than ~10 km/h is a ¥3,000 blue ticket.',
        ja: '歩道では車道寄りを徐行し、歩行者優先で。約10 km/h を超えると青切符（3,000円）。',
      };
    case 'cycle_sidewalk_fast':
      return {
        key: 'cycle_walk',
        icon: '🚲',
        tone: 'warn',
        en: `Too fast on the pavement (${e.data.speed_kmh} km/h)! Slow down or ride on the left of the road.`,
        ja: `歩道で速すぎます（${e.data.speed_kmh} km/h）！ 減速するか、車道の左側を走りましょう。`,
      };
    case 'following_close':
      return {
        key: 'following',
        icon: '↔',
        tone: 'warn',
        en: `Too close! ${e.data.gap_m} m to the car ahead — keep at least ${e.data.guide_m} m (車間距離). Ease off the accelerator.`,
        ja: `車間距離が短すぎます：前の車まで ${e.data.gap_m} m。${e.data.guide_m} m 以上あけましょう（アクセルを緩めて）。`,
      };
    case 'signal_reminder': {
      const left = e.data.turn === 'left';
      return {
        key: 'signal',
        icon: left ? '◀' : '▶',
        tone: 'warn',
        en: `Indicate ${left ? 'LEFT — press Q' : 'RIGHT — press E'} before you turn`,
        ja: `${left ? '左' : '右'}折の合図を出しましょう（${left ? 'Q' : 'E'} キー）`,
      };
    }
    case 'gear_refused':
      return e.data.reason === 'over_rev'
        ? {
            key: 'gear',
            icon: '⚙',
            tone: 'warn',
            en: `Too fast for gear ${e.data.gear} — the engine would over-rev. Slow down first, then shift down.`,
            ja: `${e.data.gear}速には速すぎます（オーバーレブ）。先に減速してからシフトダウンしましょう。`,
          }
        : {
            key: 'gear',
            icon: '⚙',
            tone: 'warn',
            en: `Stop the car completely before selecting ${e.data.gear === 'R' ? 'reverse (R)' : 'a forward gear'}.`,
            ja: `${e.data.gear === 'R' ? 'R（後退）' : '前進ギア'}に入れる前に、完全に停止しましょう。`,
          };
    case 'gear_change':
      if (e.data.to !== 'N') return null;
      return {
        key: 'gear',
        icon: 'N',
        tone: 'info',
        en: 'Neutral (N): the engine is not driving the wheels. Press . to select a gear.',
        ja: 'ニュートラル（N）：エンジンの力はタイヤに伝わりません。. でギアに入れます。',
        durationMs: 4000,
      };
    case 'crossing_button_pressed':
      return {
        key: 'crossing',
        icon: '🚸',
        tone: 'warn',
        en: `A pedestrian pressed the crossing button ${Math.round(Number(e.data.distance_m))} m ahead. The light will turn red — slow down, stop at the line and wait until they have crossed.`,
        ja: `${Math.round(Number(e.data.distance_m))} m 先の押しボタン信号が押されました。まもなく赤になります。減速して停止線で止まり、歩行者が渡り終えるまで待ちましょう。`,
        durationMs: 8000,
      };
    case 'stopped_at_red':
      if (!String(e.data.intersection_id).startsWith('xw_')) return null;
      return {
        key: 'crossing',
        icon: '🚶',
        tone: 'info',
        en: 'Good — wait here while the pedestrians cross. Go when your light is green again.',
        ja: 'よくできました。歩行者が渡り終えるまで待ち、青になってから発進しましょう。',
        durationMs: 6000,
      };
    case 'turn_without_signal':
    case 'lane_change_without_signal':
      return {
        key: 'signal',
        icon: '⚠',
        tone: 'warn',
        en: `No indicator (合図不履行). Signal 30 m before a turn and 3 s before a lane change: Q = left, E = right.`,
        ja: '合図不履行です。右左折は30m手前、進路変更は3秒前に合図を：Q＝左、E＝右',
        durationMs: 6000,
      };
    case 'headlights_off_in_dark':
      return {
        key: 'lights',
        icon: '💡',
        tone: 'warn',
        en: 'Headlights off in the dark (無灯火) — press L to turn them on.',
        ja: '無灯火です — L キーでライトをつけてください。',
        durationMs: 6000,
      };
    case 'high_beam_glare':
      return {
        key: 'beam',
        icon: '🔦',
        tone: 'warn',
        en: 'Oncoming car — dip your high beam (press K).',
        ja: '対向車がいます — ハイビームを下向きに（K キー）。',
      };
    case 'safety_check':
      if (e.data.done) return null;
      return e.data.check === 'left_turn_shoulder'
        ? {
            key: 'check',
            icon: '👀',
            tone: 'info',
            en: 'Tip: before a left turn, glance over your left shoulder for bikes (巻き込み確認) — hold Z.',
            ja: 'ヒント：左折の前に左後方を目視して自転車を確認（巻き込み確認）— Z キー長押し。',
            durationMs: 5000,
          }
        : {
            key: 'check',
            icon: '👀',
            tone: 'info',
            en: `Tip: glance over your ${e.data.side} shoulder before changing lanes — hold ${e.data.side === 'left' ? 'Z' : 'X'}.`,
            ja: `ヒント：進路変更の前に${e.data.side === 'left' ? '左' : '右'}後方を目視 — ${e.data.side === 'left' ? 'Z' : 'X'} キー長押し。`,
            durationMs: 5000,
          };
    case 'skid_start':
      return {
        key: 'skid',
        icon: '⟲',
        tone: 'warn',
        en: 'Skidding! Ease off the pedals and steer gently where you want to go.',
        ja: 'スリップ！ペダルをゆるめ、行きたい方向へ穏やかにハンドルを。',
      };
    case 'headlights_change':
      return {
        key: 'lights',
        icon: e.data.headlights === 'off' ? '○' : e.data.headlights === 'high' ? '🔦' : '💡',
        tone: 'info',
        en: e.data.headlights === 'off' ? 'Lights off' : e.data.headlights === 'high' ? 'High beam on (K to dip)' : 'Headlights on (low beam)',
        ja: e.data.headlights === 'off' ? 'ライト消灯' : e.data.headlights === 'high' ? 'ハイビーム（K で下向き）' : 'ライト点灯（ロービーム）',
        durationMs: 1800,
      };
  }
  return null;
}

/** Driving advice for the conditions, shown at the start of a drive and when the weather changes. */
export function promptForConditions(env: EnvironmentConfig, lightsOn: boolean): PromptIn | null {
  const k = envIntensity(env);
  const dark = env.timeOfDay === 'night' || (env.timeOfDay === 'dusk' && envDarkness(env) >= 0.4);
  const lights = dark && !lightsOn ? { en: ' Press L for headlights.', ja: ' L キーでライトを。' } : { en: '', ja: '' };
  if (env.weather === 'snow')
    return {
      key: 'weather',
      icon: '❄',
      tone: 'warn',
      en: `Snow${k > 0.6 ? ' (heavy)' : ''}: very little grip. Brake early and gently, keep 3× the distance, no sudden steering.${lights.en}`,
      ja: `雪${k > 0.6 ? '（大雪）' : ''}：路面が非常に滑りやすい。早めにやさしくブレーキ、車間は3倍、急ハンドル禁止。${lights.ja}`,
      durationMs: 7000,
    };
  if (env.weather === 'rain')
    return {
      key: 'weather',
      icon: '🌧',
      tone: k > 0.6 ? 'warn' : 'info',
      en: `${k > 0.6 ? 'Heavy rain' : 'Rain'}: wet road, longer braking. Slow down and keep a bigger gap.${lights.en}`,
      ja: `${k > 0.6 ? '大雨' : '雨'}：路面が濡れて止まりにくい。速度を落とし、車間を広めに。${lights.ja}`,
      durationMs: 6000,
    };
  if (env.weather === 'fog')
    return {
      key: 'weather',
      icon: '🌫',
      tone: 'warn',
      en: `Fog: low visibility. Headlights on (low beam), slow down, watch for pedestrians.${lightsOn ? '' : ' Press L.'}`,
      ja: `霧：見通しが悪い。ライトはロービームで、速度を落として歩行者に注意。${lightsOn ? '' : ' L キーで点灯。'}`,
      durationMs: 6000,
    };
  if (dark)
    return {
      key: 'weather',
      icon: '🌙',
      tone: lightsOn ? 'info' : 'warn',
      en: `It's dark.${lightsOn ? '' : ' Press L to turn on your headlights.'} Use high beam (K) on empty roads, low beam near other cars.`,
      ja: `暗くなっています。${lightsOn ? '' : 'L キーでライトをつけましょう。'}対向車がなければハイビーム（K）、いればロービームに。`,
      durationMs: 7000,
    };
  return null;
}
