import type { Say } from './lessons';

/**
 * 乗車前の確認と発進手順 — the start-up routine taught on the first day at a
 * Japanese driving school, in the order instructors teach it:
 *
 *   1. 周囲の安全確認   look all round the car (left, right, behind)
 *   2. シートベルト      fasten the seatbelt
 *   3. ブレーキ          press and hold the brake
 *   4. エンジン始動      start the engine (only with the brake held)
 *   5. ギアをDへ         shift from P to D (brake held)
 *   6. サイドブレーキ解除 release the parking brake
 *   7. 合図と後方確認    right indicator, then check right / behind (目視)
 *   8. 発進              pull away gently
 *
 * The car cannot move until step 8. Doing a step out of order gives spoken
 * feedback and is reported through `onMistake` (lessons deduct points).
 */
export type StartupItemId = 'look' | 'seatbelt' | 'brake' | 'ignition' | 'shift' | 'release' | 'signal' | 'go';
export type StartupAction = 'seatbelt' | 'ignition' | 'shift' | 'release';

export interface StartupItem {
  id: StartupItemId;
  label: Say;
  /** Keys / controls that perform the step. */
  keys: Say;
  done: boolean;
}

export interface StartupInput {
  /** Brake pedal 0..1. */
  brake: number;
  speed: number;
  indicator: 'left' | 'right' | null;
  /** Head yaw (rad, + = left) from keys or mouse look. */
  headYaw: number;
}

const s = (ja: string, en: string): Say => ({ ja, en });

const ITEMS: Omit<StartupItem, 'done'>[] = [
  { id: 'look', label: s('車の周りの安全確認（左・右・後ろ）', 'Look all round: left, right and behind'), keys: s('Z・X・G を押して見る', 'Hold Z, X and G to look') },
  { id: 'seatbelt', label: s('シートベルトを締める', 'Fasten your seatbelt'), keys: s('F キー', 'F key') },
  { id: 'brake', label: s('ブレーキペダルを踏む', 'Press and hold the brake'), keys: s('S / ↓ を押し続ける', 'Hold S / ↓') },
  { id: 'ignition', label: s('エンジンをかける', 'Start the engine'), keys: s('ブレーキを踏んだまま I キー', 'I key, brake held') },
  { id: 'shift', label: s('ギアを P から D に入れる', 'Shift from P to D'), keys: s('ブレーキを踏んだまま Shift キー', 'Shift key, brake held') },
  { id: 'release', label: s('サイドブレーキを戻す', 'Release the parking brake'), keys: s('スペースキー', 'Space bar') },
  { id: 'signal', label: s('右の合図を出し、右後方を目で確認', 'Signal right, then look over your right shoulder'), keys: s('E キー → X または G', 'E key, then X or G') },
  { id: 'go', label: s('ブレーキを離して、ゆっくり発進', 'Release the brake and pull away gently'), keys: s('W / ↑', 'W / ↑') },
];

const INTRO = s(
  'では、乗車してからの発進の手順を確認します。順番にやってみましょう。まず、車の周りの安全を確認してください。',
  'Let’s go through the start-up routine, step by step. First, look all round the car.',
);

export class StartupRoutine {
  readonly items: StartupItem[] = ITEMS.map((i) => ({ ...i, done: false }));
  index = 0;
  engineOn = false;
  seatbelt = false;
  gear: 'P' | 'D' = 'P';
  parkingBrake = true;
  mistakes = 0;
  private looked = { left: false, right: false, back: false };
  private brakeHeld = 0;
  private signalSince = -1;
  /** Latest line for the UI. */
  message: Say = INTRO;
  messageKind: 'instruction' | 'feedback' = 'instruction';
  private readonly onSay: (s: Say, kind: 'instruction' | 'feedback') => void;

  constructor(
    onSay: (s: Say, kind: 'instruction' | 'feedback') => void,
    private readonly onMistake: (ja: string, en: string) => void = () => {},
  ) {
    this.onSay = (say, kind) => {
      this.message = say;
      this.messageKind = kind;
      onSay(say, kind);
    };
  }

  get complete(): boolean {
    return this.index >= this.items.length;
  }

  get current(): StartupItem | null {
    return this.items[this.index] ?? null;
  }

  /** True while the car must stay put (everything before "pull away"). */
  get holdsCar(): boolean {
    return !this.complete && this.current!.id !== 'go';
  }

  start(): void {
    this.onSay(INTRO, 'instruction');
  }

  private advance(): void {
    this.items[this.index].done = true;
    this.index++;
    const next = this.current;
    if (next) this.onSay(next.label, 'instruction');
    else this.onSay(s('上手に発進できました。', 'Nicely done — you are on your way.'), 'feedback');
  }

  private mistake(ja: string, en: string): void {
    this.mistakes++;
    this.onSay(s(ja, en), 'feedback');
    this.onMistake(ja, en);
  }

  /** A discrete control (key / button). */
  action(a: StartupAction, brake: number): void {
    const cur = this.current?.id;
    const braking = brake > 0.3;
    switch (a) {
      case 'seatbelt':
        if (this.seatbelt) return;
        if (cur === 'look') {
          this.mistake('先に車の周りの安全を確認しましょう', 'Look all round the car first');
          return;
        }
        this.seatbelt = true;
        if (cur === 'seatbelt') this.advance();
        return;
      case 'ignition':
        if (this.engineOn) return;
        if (!this.seatbelt) {
          this.mistake('シートベルトを締めてからエンジンをかけます', 'Fasten your seatbelt before starting the engine');
          return;
        }
        if (!braking) {
          this.mistake('ブレーキを踏んだままエンジンをかけてください', 'Hold the brake while you start the engine');
          return;
        }
        this.engineOn = true;
        if (cur === 'brake') {
          this.items[this.index].done = true;
          this.index++;
        }
        if (this.current?.id === 'ignition') this.advance();
        return;
      case 'shift':
        if (this.gear === 'D') return;
        if (!this.engineOn) {
          this.mistake('まずエンジンをかけてください', 'Start the engine first');
          return;
        }
        if (!braking) {
          this.mistake('ブレーキを踏んだままギアを入れてください', 'Keep the brake pressed while you shift');
          return;
        }
        this.gear = 'D';
        if (cur === 'shift') this.advance();
        return;
      case 'release':
        if (!this.parkingBrake) return;
        if (this.gear !== 'D') {
          this.mistake('ギアを D に入れてからサイドブレーキを戻します', 'Shift to D before releasing the parking brake');
          return;
        }
        this.parkingBrake = false;
        if (cur === 'release') this.advance();
        return;
    }
  }

  /** Continuous checks, once per physics step. */
  update(dt: number, inp: StartupInput): void {
    const cur = this.current;
    if (!cur) return;
    switch (cur.id) {
      case 'look':
        if (inp.headYaw > 0.8) this.looked.left = true;
        if (inp.headYaw < -0.8) this.looked.right = true;
        if (Math.abs(inp.headYaw) > 2.0) this.looked.back = true;
        if (this.looked.left && this.looked.right && this.looked.back) this.advance();
        break;
      case 'brake':
        this.brakeHeld = inp.brake > 0.5 ? this.brakeHeld + dt : 0;
        if (this.brakeHeld > 0.4) this.advance();
        break;
      case 'signal':
        if (inp.indicator === 'right' && this.signalSince < 0) this.signalSince = 0;
        if (inp.indicator !== 'right') this.signalSince = -1;
        if (this.signalSince >= 0) {
          this.signalSince += dt;
          if (inp.headYaw < -0.8) this.advance();
        }
        break;
      case 'go':
        if (inp.speed > 1.5) this.advance();
        break;
    }
  }

  private lastNudge = -99;
  /** True if the student pressed the accelerator before the routine let the car go. */
  get canNudge(): boolean {
    return this.holdsCar;
  }

  /**
   * The accelerator was pressed while the car is still held: explain why it
   * does not move and what to do next (at most every 4 s, no deduction).
   */
  nudge(now: number): boolean {
    if (!this.holdsCar || now - this.lastNudge < 4) return false;
    this.lastNudge = now;
    const cur = this.current!;
    this.onSay(
      s(
        `まだ発進できません。次は「${cur.label.ja}」（${cur.keys.ja}）。Enter キーで自動的に発進準備もできます。`,
        `The car won't move yet — finish the checklist first. Next: ${cur.label.en} (${cur.keys.en}). Or press Enter to start the car for you.`,
      ),
      'feedback',
    );
    return true;
  }

  /** Skipped by the student: do every remaining step at once (no deduction, but noted). */
  skipped = false;
  autoComplete(): void {
    if (this.complete) return;
    this.skipped = true;
    this.looked = { left: true, right: true, back: true };
    this.seatbelt = true;
    this.engineOn = true;
    this.gear = 'D';
    this.parkingBrake = false;
    while (this.index < this.items.length - 1) this.items[this.index++].done = true;
    this.onSay(s('発進準備ができました。周りを確認して、ゆっくり発進しましょう。', 'The car is ready. Check around you and pull away gently (W / ↑).'), 'instruction');
  }

  /** Which directions have been checked during the look-round step. */
  get lookedProgress(): { left: boolean; right: boolean; back: boolean } {
    return { ...this.looked };
  }
}
