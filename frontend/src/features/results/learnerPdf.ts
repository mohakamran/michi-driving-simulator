import type { T } from '../../i18n';
import { AREAS, type BehaviourArea } from '../../simulation/lessons/behaviour';
import { LESSONS } from '../../simulation/lessons/lessons';
import { adviceFor } from '../../simulation/skilltest/testAnalysis';
import { jpegPagesToPdf } from '../../utils/pdf';
import { COURSE } from '../simulation/lessonProgress';
import { faultRates, lessonRows, recurringFaults, type Attempt } from './learnerLog';
import { CW, M, PH, PW, Page } from './pdfReport';
import { wrap } from './testPdf';

const AREA: Record<BehaviourArea, [string, string]> = {
  rules: ['Following the rules', '交通ルールを守る'],
  speed: ['Speed', '速度'],
  distance: ['Distance and people', '車間距離・歩行者への配慮'],
  observation: ['Signals and looking', '合図と安全確認'],
  control: ['Handling the vehicle', '運転操作'],
};
const GREY = '#666666';
const total = (a: Attempt) => a.faults.reduce((s, f) => s + f.n, 0);
const rate = (a: Attempt) => (total(a) * 10) / Math.max(1, a.minutes);

export interface LearnerPdfInput {
  name: string;
  attempts: Attempt[];
  /** Passed lessons with their best score (also covers lessons from before the record was kept). */
  passed: Record<string, number>;
  t: T;
}

/** A progress report over everything the learner has driven, written for a driving school instructor. */
export async function makeLearnerPdf({ name, attempts: list, passed, t }: LearnerPdfInput): Promise<Uint8Array> {
  const pages: Page[] = [];
  const day = (iso: string) => new Date(iso).toLocaleDateString(t('en-GB', 'ja-JP'), { year: 'numeric', month: 'short', day: 'numeric' });
  const stamp = day(new Date().toISOString());
  const add = () => {
    const p = new Page();
    pages.push(p);
    return p;
  };

  // ── Page 1: who, how much, how well ──
  let p = add();
  p.g.fillStyle = '#1e3a8a';
  p.g.fillRect(0, 0, PW, 12);
  p.text(t('LEARNER PROGRESS REPORT', '運転練習 進度レポート'), M, M + 10, 18, { color: '#1e40af', bold: true });
  p.text(name || t('Learner', '練習者'), M, M + 56, 40, { bold: true });
  p.text(list.length ? `${day(list[0].at)} – ${day(list[list.length - 1].at)}` : stamp, M, M + 92, 20, { color: GREY });
  p.y = M + 120;
  const minutes = list.reduce((s, a) => s + a.minutes, 0);
  const tests = list.filter((a) => a.kind === 'test');
  const done = COURSE.filter((l) => passed[l.id] !== undefined).length;
  const kpis: [string, string][] = [
    [t('Lessons passed', '合格した教習'), `${done} / ${COURSE.length}`],
    [t('Time driven', '運転時間'), t(`${Math.floor(minutes / 60)} h ${Math.round(minutes % 60)} min`, `${Math.floor(minutes / 60)}時間${Math.round(minutes % 60)}分`)],
    [t('Distance', '走行距離'), `${list.reduce((s, a) => s + a.km, 0).toFixed(1)} km`],
    [t('Drives recorded', '記録された走行'), String(list.length)],
    [t('Last driving test', '直近の技能チェック'), tests.length ? `${tests[tests.length - 1].score} / 100` : '—'],
    [t('Faults per 10 min (last 5)', '10分あたりのミス（直近5回）'), list.length ? Object.values(faultRates(list.slice(-5))).reduce((a, b) => a + b, 0).toFixed(1) : '—'],
  ];
  const bw = (CW - 40) / 3;
  kpis.forEach(([k, v], i) => {
    const x = M + (i % 3) * (bw + 20);
    const y = p.y + Math.floor(i / 3) * 104;
    p.g.strokeStyle = '#e2e8f0';
    p.g.lineWidth = 2;
    p.g.strokeRect(x, y, bw, 90);
    p.text(k, x + 16, y + 32, 17, { color: GREY });
    p.text(v, x + 16, y + 70, 28, { bold: true });
  });
  p.y += 214;

  // Faults per ten minutes, drive by drive.
  p.heading(t('Is the driving getting safer?', '運転は安全になっているか'));
  const last = list.slice(-24);
  const h = 230;
  const top = Math.max(4, ...last.map(rate));
  p.y += wrap(p, t('Faults per 10 minutes of driving, one bar per drive (oldest on the left). Lower is better.', '運転10分あたりのミスの数。1本が1回の走行（左が古い）。低いほど良い。'), M, p.y + 6, CW, 17, { color: GREY }) + 6;
  const x0 = M + 50;
  const w = (CW - 50) / Math.max(8, last.length);
  for (let k = 0; k <= 2; k++) {
    const y = p.y + h - (h * k) / 2;
    p.g.fillStyle = '#e7e7e7';
    p.g.fillRect(x0, y, CW - 50, 1);
    p.text(((top * k) / 2).toFixed(0), x0 - 12, y + 6, 16, { color: GREY, align: 'right' });
  }
  last.forEach((a, i) => {
    const bh = Math.max(3, (h * rate(a)) / top);
    p.g.fillStyle = '#2563eb';
    p.g.fillRect(x0 + i * w + w * 0.18, p.y + h - bh, Math.min(w * 0.64, 60), bh);
  });
  if (!last.length) p.text(t('No drives recorded yet.', 'まだ走行の記録がありません。'), x0 + 20, p.y + h / 2, 20, { color: GREY });
  p.y += h + 20;

  // Areas: the first drives against the latest ones.
  p.heading(t('By area', '分野別'));
  const n = Math.min(5, Math.floor(list.length / 2));
  const first = faultRates(list.slice(0, n));
  const now = faultRates(list.slice(-Math.max(1, n)));
  p.text(t('Faults per 10 min', '10分あたりのミス'), M, p.y + 4, 16, { color: GREY });
  p.text(n ? t(`First ${n}`, `最初の${n}回`) : '', PW - M - 330, p.y + 4, 16, { color: GREY, align: 'right' });
  p.text(n ? t(`Latest ${n}`, `直近${n}回`) : t('So far', 'これまで'), PW - M - 190, p.y + 4, 16, { color: GREY, align: 'right' });
  p.y += 18;
  for (const a of AREAS) {
    const verdict: [string, string, string] = !list.length ? ['—', '—', GREY] : now[a] < 0.5 ? ['Safe', '良好', '#047857'] : now[a] < 2 ? ['Practise', '要練習', '#b45309'] : ['Needs work', '重点練習', '#b91c1c'];
    p.text(t(...AREA[a]), M, p.y + 18, 20, { bold: true });
    if (n) p.text(first[a].toFixed(1), PW - M - 330, p.y + 18, 20, { align: 'right', mono: true });
    p.text(list.length ? now[a].toFixed(1) : '—', PW - M - 190, p.y + 18, 20, { align: 'right', mono: true });
    p.text(t(verdict[0], verdict[1]), PW - M, p.y + 18, 20, { align: 'right', bold: true, color: verdict[2] });
    p.rule(p.y + 32);
    p.y += 44;
  }

  p.heading(t('What to practise next', '次に練習すること'));
  const next = COURSE.find((l) => passed[l.id] === undefined);
  const todo = recurringFaults(list.slice(-10)).slice(0, 3).flatMap((f) => {
    const tip = adviceFor(f.key, 'car');
    return tip ? [t(...tip)] : [];
  });
  if (next) todo.push(t(`Next lesson: ${next.title}. ${next.summary}`, `次の教習：${next.titleJa}。${next.summaryJa}`));
  for (const line of todo) {
    p.text('•', M, p.y + 12, 19, { bold: true });
    p.y += wrap(p, line, M + 28, p.y + 12, CW - 28, 19) + 8;
  }
  if (!todo.length) p.text(t('The whole course is passed: keep driving in all kinds of weather and traffic.', '全教習に合格しています。いろいろな天気・交通の中で練習を続けましょう。'), M, p.y + 12, 19);

  // ── Page 2: the course ──
  p = add();
  p.heading(t('Lessons', '教習の記録'));
  const cols = [PW - M - 420, PW - M - 270, PW - M - 130, PW - M];
  [t('Tries', '回数'), t('Passed on', '合格'), t('Best', '最高点'), t('Minutes', '時間（分）')].forEach((c, i) => p.text(c, cols[i], p.y, 16, { color: GREY, align: 'right' }));
  p.y += 12;
  const extra = LESSONS.filter((l) => l.challenge && list.some((a) => a.id === l.id));
  const defs = [...COURSE, ...extra];
  lessonRows(list, defs.map((l) => l.id)).forEach((r, i) => {
    if (p.y > PH - 130) {
      p = add();
      p.heading(t('Lessons (continued)', '教習の記録（続き）'));
    }
    const l = defs[i];
    const best = r.best ?? passed[l.id] ?? null;
    const y = p.y + 20;
    p.text(best !== null ? '✓' : r.tries ? '△' : '·', M, y, 19, { bold: true, color: best !== null ? '#047857' : r.tries ? '#b45309' : GREY });
    p.text(`${i < COURSE.length ? `${i + 1}. ` : ''}${t(l.title, l.titleJa)}`, M + 30, y, 18, { color: r.tries || best !== null ? undefined : GREY });
    p.text(r.tries ? String(r.tries) : '—', cols[0], y, 18, { align: 'right', mono: true });
    p.text(r.passedOnTry ? t(`try ${r.passedOnTry}`, `${r.passedOnTry}回目`) : '—', cols[1], y, 18, { align: 'right' });
    p.text(best !== null ? String(best) : '—', cols[2], y, 18, { align: 'right', mono: true });
    p.text(r.tries ? r.minutes.toFixed(0) : '—', cols[3], y, 18, { align: 'right', mono: true });
    p.rule(p.y + 32);
    p.y += 40;
  });

  // ── Page 3: habits and advice ──
  p = add();
  p.heading(t('Faults that keep coming back', '繰り返しているミス'));
  const habits = recurringFaults(list);
  if (!habits.length) {
    p.text(t('None recorded.', '記録されたミスはありません。'), M, p.y + 10, 20, { color: '#047857' });
    p.y += 34;
  }
  for (const f of habits.slice(0, 9)) {
    if (p.y > PH - 330) break;
    const tr: [string, string, string] = f.trend === 'better' ? ['↓ getting better', '↓ 減っている', '#047857'] : f.trend === 'worse' ? ['↑ more often lately', '↑ 増えている', '#b91c1c'] : ['→ unchanged', '→ 変化なし', GREY];
    p.text(`${f.n}×`, M, p.y + 12, 20, { bold: true, mono: true });
    p.text(t(f.en, f.ja), M + 80, p.y + 12, 20, { bold: true });
    p.text(`${t(tr[0], tr[1])} (${f.early} → ${f.late})`, PW - M, p.y + 12, 17, { align: 'right', color: tr[2] });
    p.y += 34;
    const tip = adviceFor(f.key, 'car');
    if (tip) p.y += wrap(p, t(...tip), M + 80, p.y + 6, CW - 80, 17, { color: '#333333' });
    p.rule(p.y + 4);
    p.y += 22;
  }
  if (habits.length) p.y += wrap(p, t('(a → b): times in the first half of the drives and in the second half.', '（a → b）：走行の前半と後半での回数。'), M, p.y + 8, CW, 16, { color: GREY });
  p.y = Math.max(p.y, PH - 330);
  p.heading(t('Instructor’s notes', '教官の所見'));
  for (let k = 1; k <= 3; k++) p.rule(p.y + k * 40);

  // ── The drives themselves, newest first ──
  p = add();
  p.heading(t('Recent drives', '最近の走行'));
  for (const a of [...list].reverse().slice(0, 60)) {
    if (p.y > PH - 150) {
      if (pages.length >= 6) break;
      p = add();
      p.heading(t('Recent drives (continued)', '最近の走行（続き）'));
    }
    p.text(day(a.at), M, p.y + 12, 16, { color: GREY });
    p.text(t(a.en, a.ja), M + 150, p.y + 12, 18, { bold: true });
    const result = a.ok === null ? '' : a.ok ? t('passed', '合格') : t('not passed', '不合格');
    p.text([result, a.score === null ? '' : `${a.score}/100`, `${a.minutes} ${t('min', '分')}`, `${a.km} km`, t(`${total(a)} faults`, `ミス${total(a)}回`)].filter(Boolean).join(' · '), PW - M, p.y + 12, 16, { color: GREY, align: 'right' });
    p.rule(p.y + 26);
    p.y += 38;
  }
  if (!list.length) p.text(t('No drives recorded yet.', 'まだ走行の記録がありません。'), M, p.y + 12, 18, { color: GREY });
  p.y = Math.max(p.y + 10, PH - 130);
  wrap(p, t('Recorded by the MICHI simulator in the learner’s own browser. It shows practice in a simulator; it is not an official assessment or licence.', 'MICHIシミュレーターが練習者のブラウザに記録した内容です。シミュレーターでの練習の記録であり、公式の技能評価・免許ではありません。'), M, p.y, CW, 15, { color: GREY });

  const footer = `MICHI 道 · ${t('Learner progress report', '運転練習 進度レポート')}${name ? ` · ${name}` : ''} · ${stamp}`;
  pages.forEach((q, i) => q.footer(i + 1, pages.length, footer));
  return jpegPagesToPdf(pages.map((q) => q.jpeg()), { title: 'MICHI learner progress report' });
}
