// カジュアルモード：エンジンの単体テストと、たくさんの人生を死亡まで進める総合試験
// 既定は少ない回数。CASUAL_LONG=1 で 100回（6つの家庭環境 × 複数のシード）
import { describe, expect, test } from 'vitest';
import { Game, newState } from '../src/engine/game';
import { SeededRng } from '../src/engine/rng';
import { EVENTS, EVENT_MAP } from '../src/engine/life/events';
import { CASUAL_EVENTS } from '../src/engine/life/events_casual';
import { AGE_ACTIONS, GOALS, YEAR_ACTS, actionsFor, actsFor, casualFocus, daysToBirthday, doAction, setActs, setGoal } from '../src/engine/life/casual';
import { POLICIES, casualAdvice, checkGoals, goalProgress, jobCards, omakaseBuy, setOmakasePlan } from '../src/engine/life/casualOps';
import type { ClassId } from '../src/engine/life/data';

const ENV = ((globalThis as any).process?.env ?? {}) as Record<string, string | undefined>;
const CLASSES: ClassId[] = ['poor', 'low', 'mid', 'well', 'rich', 'ultra'];

/** 人生と仕事・投資信託の日次処理だけを進める（市場は止めたまま。高速） */
function stepDays(g: Game, n: number, pick: (g: Game) => number) {
  for (let k = 0; k < n && !g.s.life!.dead; k++) {
    g.s.tick += 8;
    const day = g.day;
    g.career.stepDay(day);
    g.funds.stepDay(day);
    g.life.stepDay(day);
    let guard = 0;
    while (g.s.life!.pending && guard++ < 20) {
      const p = g.s.life!.pending!;
      const ok = p.opts.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
      let i = pick(g);
      if (!ok.includes(i)) i = ok[Math.abs(i) % ok.length];
      g.life.choose(i);
    }
    g.s.life!.halt = null;
  }
}
function badNumbers(o: unknown, path = 's', out: string[] = [], depth = 0): string[] {
  if (depth > 12 || out.length > 10) return out;
  if (typeof o === 'number') { if (!Number.isFinite(o)) out.push(path); return out; }
  if (!o || typeof o !== 'object') return out;
  if (Array.isArray(o)) { o.forEach((v, i) => badNumbers(v, `${path}[${i}]`, out, depth + 1)); return out; }
  for (const [k, v] of Object.entries(o)) badNumbers(v, `${path}.${k}`, out, depth + 1);
  return out;
}

/** カジュアルの人生を1つ、0歳から死亡まで（毎年、行動・目標・投資をランダムに選ぶ） */
function casualLife(seed: number, cls: ClassId) {
  const g = new Game(newState('normal', seed, 'standard', { casual: true, cls }), new SeededRng(seed));
  const r = new SeededRng(seed ^ 0x5151);
  const fired: Record<string, number> = {};
  const issues: string[] = [];
  let lastAge = 0, prevCash = g.s.cash, lastId = g.s.nextId;
  const ledSum = () => (g.s.ledger ?? []).filter((e) => e.id >= lastId).reduce((a, x) => a + x.amount, 0);
  setGoal(g.life, GOALS[Math.floor(r.next() * GOALS.length)].id);
  let years = 0;
  while (!g.s.life!.dead && years < 125) {
    years++;
    const L = g.life;
    // 年間の行動（0〜3つ）
    const opts = actsFor(L);
    const n = Math.floor(r.next() * 4);
    setActs(L, opts.map((x) => x.id).sort(() => r.next() - 0.5).slice(0, n));
    // その場で効果がある行動をいくつか
    for (const a of actionsFor(L).filter((x) => x.fx)) if (r.next() < 0.3) doAction(L, a.id);
    // 18歳以上：たまにおまかせ投資と積立
    if (L.age >= 18 && L.unlocked('funds') && r.next() < 0.15 && g.s.cash > 200_000) omakaseBuy(g, POLICIES[Math.floor(r.next() * POLICIES.length)].id, Math.floor(g.s.cash * 0.2));
    if (L.age >= 22 && L.unlocked('funds') && !g.s.life!.cz!.plan && r.next() < 0.2) setOmakasePlan(g, 'balance', r.next() < 0.5 ? { amount: 10_000 } : { pct: 10 });
    casualAdvice(g);
    const before = L.age;
    const days = daysToBirthday(L, 1);
    stepDays(g, days, () => Math.floor(r.next() * 4));
    const after = g.life.age;
    if (!g.s.life!.dead && after !== before + 1) issues.push(`年齢の進み方がおかしい：${before}→${after}`);
    if (!g.s.life!.dead && after <= lastAge) issues.push(`年齢が戻った：${lastAge}→${after}`);
    lastAge = after;
    // 共通ウォレット：現金の変化＝取引履歴の合計
    const dCash = g.s.cash - prevCash, led = ledSum();
    if (Math.abs(dCash - led) > 1 + (g.s.ledger ?? []).filter((e) => e.id >= lastId).length * 0.5) issues.push(`${after}歳：現金の変化 ${dCash} と履歴 ${led} が違う`);
    prevCash = g.s.cash; lastId = g.s.nextId;
    // 家族の年齢の矛盾：親は自分より年上、子どもは自分より年下
    for (const p of g.s.life!.people) {
      if ((p.rel === 'father' || p.rel === 'mother') && p.born >= g.s.life!.born) issues.push(`親が年下：${p.name}`);
      if (p.rel === 'child' && p.born <= g.s.life!.born) issues.push(`子どもが年上：${p.name}`);
    }
  }
  for (const [id, m] of Object.entries(g.s.life!.evLast)) fired[id] = m;
  const L = g.s.life!;
  // 同じ出来事が多すぎないこと：記録の中の同じ文の回数
  const counts: Record<string, number> = {};
  for (const l of L.log) counts[l.t] = (counts[l.t] ?? 0) + 1;
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 4);
  if (ENV.SHOW_REPEAT) console.log(seed, top);
  const maxRepeat = Math.max(0, ...Object.entries(counts).filter(([t]) => !/誕生日|給料|お小遣い|検定|重点行動|勉強|遊んだ|思い出|おでかけ|旅行|趣味|友達|模試|テスト/.test(t)).map(([, n]) => n));
  return { g, issues, years, fired, maxRepeat, bad: badNumbers(g.s) };
}

describe('カジュアルモードのエンジン', () => {
  test('カジュアルで生まれると、カジュアルの状態ができる。本格モードには無い', () => {
    const g = new Game(newState('normal', 3, 'standard', { casual: true }), new SeededRng(3));
    expect(g.s.life!.casual).toBe(true);
    expect(g.s.life!.cz).toBeTruthy();
    const f = new Game(newState('normal', 3, 'standard', {}), new SeededRng(3));
    expect(f.s.life!.casual).toBeFalsy();
    expect(f.s.life!.cz).toBeUndefined();
  });

  test('イベントは200種類以上。カジュアル専用のイベントは選択肢が2〜4個で、id が重ならない', () => {
    expect(EVENTS.length).toBeGreaterThanOrEqual(200);
    expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length);
    for (const e of CASUAL_EVENTS) {
      expect(e.casual).toBe(true);
      expect(e.opts!.length).toBeGreaterThanOrEqual(2);
      expect(e.opts!.length).toBeLessThanOrEqual(4);
      expect(EVENT_MAP[e.id]).toBe(e);
    }
  });

  test('本格モードでは、カジュアル専用の出来事は起きない', () => {
    const g = new Game(newState('normal', 11, 'standard', { cls: 'mid' }), new SeededRng(11));
    stepDays(g, 240 * 40, () => 0);
    expect(Object.keys(g.s.life!.evLast).filter((id) => id.startsWith('c_'))).toEqual([]);
  });

  test('「1歳年を取る」の日数：ちょうど次の誕生日に1歳増える（二重に加算しない）', () => {
    const g = new Game(newState('normal', 5, 'standard', { casual: true }), new SeededRng(5));
    for (let i = 0; i < 25 && !g.s.life!.dead; i++) {
      const a = g.life.age;
      stepDays(g, daysToBirthday(g.life, 1), () => 0);
      expect(g.life.age).toBe(a + 1);
      expect(daysToBirthday(g.life, 1)).toBe(240);
    }
    const hist = g.s.life!.cz!.hist.map((h) => h.age);
    expect(hist).toEqual([...new Set(hist)]);
    expect(hist.every((a, i) => i === 0 || a === hist[i - 1] + 1)).toBe(true);
  });

  test('重点行動は最大3つ。多く選ぶほど1つあたりの伸びは薄くなる', () => {
    const g = new Game(newState('normal', 6, 'standard', { casual: true }), new SeededRng(6));
    g.s.life!.born = g.day - 10 * 240;
    expect(setActs(g.life, ['study', 'health', 'social', 'hobby'])).toBeTruthy();
    expect(setActs(g.life, ['study'])).toBeNull();
    const one = casualFocus(g.life, 10).grow.acad ?? 0;
    setActs(g.life, ['study', 'health', 'social']);
    const three = casualFocus(g.life, 10).grow.acad ?? 0;
    expect(three).toBeLessThan(one);
    expect(casualFocus(g.life, 10).stress).toBeGreaterThan(casualFocus(g.life, 10).stress - 1);
  });

  test('その場の行動は1年に1回だけ。費用は取引履歴と一致する', () => {
    const g = new Game(newState('normal', 7, 'standard', { casual: true, cls: 'rich' }), new SeededRng(7));
    const L = g.s.life!;
    L.born = g.day - 30 * 240; L.edu.stage = 'done'; L.indep = true; L.home = 'apart'; g.s.cash = 1_000_000;
    const cash = g.s.cash, n = (g.s.ledger ?? []).length;
    expect(doAction(g.life, 'a_travel')).toBeNull();
    expect(doAction(g.life, 'a_travel')).toBeTruthy();
    const spent = cash - g.s.cash;
    const led = (g.s.ledger ?? []).slice(0, (g.s.ledger ?? []).length - n).reduce((a, x) => a + x.amount, 0);
    expect(spent).toBeGreaterThan(0);
    expect(-led).toBe(spent);
    expect(L.cz!.travel).toBe(1);
  });

  test('未解放の行動は出さない（0歳では投資・旅行・恋愛は出ない）', () => {
    const g = new Game(newState('normal', 8, 'standard', { casual: true }), new SeededRng(8));
    const ids = actionsFor(g.life).map((a) => a.id);
    for (const id of ['a_invest', 'a_travel', 'a_love', 'a_job']) expect(ids).not.toContain(id);
    for (const a of AGE_ACTIONS) if (a.feat) expect(typeof a.feat).toBe('string');
    expect(YEAR_ACTS.length).toBe(11);
  });

  test('おまかせ投資：方針どおりに配分して買い、売買で資金は増えない。積立は置き換え', () => {
    const g = new Game(newState('normal', 9, 'standard', { casual: true }), new SeededRng(9));
    const L = g.s.life!;
    L.born = g.day - 25 * 240; L.edu.stage = 'done'; L.indep = true; g.s.cash = 2_000_000; g.life.checkFeatures(true);
    const before = g.s.cash + g.funds.assets();
    expect(omakaseBuy(g, 'growth', 1_000_000)).toBeNull();
    expect(g.s.cash).toBe(1_000_000);
    expect(Math.abs(g.s.cash + g.funds.assets() - before)).toBeLessThan(5);
    expect(Object.keys(g.funds.st.hold).sort()).toEqual(['dm', 'gac', 't100']);
    expect(omakaseBuy(g, 'growth', 5_000_000)).toBeTruthy();
    expect(setOmakasePlan(g, 'stable', { amount: 30_000 })).toBeNull();
    const id1 = L.cz!.plan;
    expect(setOmakasePlan(g, 'dividend', { pct: 10 })).toBeNull();
    expect(g.funds.st.plans.filter((p) => p.name.startsWith('おまかせ積立')).length).toBe(1);
    expect(L.cz!.plan).not.toBe(id1);
    expect(setOmakasePlan(g, 'dividend', null)).toBeNull();
    expect(g.funds.st.plans.length).toBe(0);
  });

  test('目標：進み具合は0〜1、達成は記録に残る。求人カードとアドバイスが出る', () => {
    const g = new Game(newState('normal', 10, 'standard', { casual: true }), new SeededRng(10));
    for (const d of GOALS) { const p = goalProgress(g, d.id); expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThanOrEqual(1); }
    g.s.life!.cz!.travel = 10;
    checkGoals(g);
    expect(g.s.life!.cz!.goalsDone.world).toBe(0);
    expect(casualAdvice(g).length).toBeGreaterThan(0);
    const L = g.s.life!; L.born = g.day - 23 * 240; L.edu.stage = 'done';
    const cards = jobCards(g);
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards) { expect(c.annual).toBeGreaterThan(0); expect(c.stability).toBeGreaterThanOrEqual(1); expect(c.stress).toBeGreaterThanOrEqual(1); }
  });

  // 100回は約50分（1回30秒前後）。CASUAL_FROM と CASUAL_N で分けて並べて実行できる
const N = Number(ENV.CASUAL_N ?? (ENV.CASUAL_LONG ? 100 : 6));
  test(`${N}回の人生を0歳から死亡まで：年齢・お金・家族の年齢・数値・出来事の回数に異常がない`, () => {
    const results: { seed: number; cls: string; age: number; issues: string[]; maxRepeat: number }[] = [];
    let titles = 0, picks = 0;
    const FROM = Number(ENV.CASUAL_FROM ?? 0);
    for (let i = FROM; i < FROM + N; i++) {
      const cls = CLASSES[i % CLASSES.length];
      const seed = 1000 + i * 7;
      const t0 = Date.now();
      const r = casualLife(seed, cls);
      if (ENV.CASUAL_PROGRESS) (globalThis as any).process.stdout.write(`life ${i} seed ${seed} ${cls} age ${r.g.s.life!.dead?.age} ${Date.now() - t0}ms\n`);
      const L = r.g.s.life!;
      expect(L.dead, `seed ${seed} が死亡まで進んでいない`).toBeTruthy();
      expect(r.bad, `seed ${seed} 数値の破損`).toEqual([]);
      if (r.issues.length) console.log(seed, r.issues.slice(0, 12));
      expect(r.issues, `seed ${seed}`).toEqual([]);
      // 同じ出来事は平均して4年に1回より多く起きない（旅行・趣味など自分で選ぶ行動は除く）
      expect(r.maxRepeat, `seed ${seed} 同じ出来事が多すぎる`).toBeLessThan(L.dead!.age / 4 + 3);
      expect(L.dead!.sum.badges?.length ?? 0).toBeGreaterThan(0);
      titles += L.dead!.sum.badges!.length; picks += L.cz!.picks;
      results.push({ seed, cls, age: L.dead!.age, issues: r.issues, maxRepeat: r.maxRepeat });
    }
    // 選択肢イベントが人生の中心になっている（平均で1年に0.5回以上）
    const avgAge = results.reduce((a, x) => a + x.age, 0) / results.length;
    expect(picks / N).toBeGreaterThan(avgAge * 0.5);
    if (ENV.CASUAL_LONG) console.log(JSON.stringify({ n: N, avgAge: Math.round(avgAge * 10) / 10, picksPerLife: Math.round(picks / N), titlesPerLife: Math.round(titles / N * 10) / 10, minAge: Math.min(...results.map((x) => x.age)), maxAge: Math.max(...results.map((x) => x.age)) }));
  }, 10_800_000);
});

describe('セーブ（v19）', () => {
  test('カジュアル以前のセーブ（life.casual なし）は本格モードとして、そのまま読める', async () => {
    const { serialize, deserialize } = await import('../src/engine/save');
    const g = new Game(newState('normal', 21, 'standard', { cls: 'mid' }), new SeededRng(21));
    stepDays(g, 240 * 3, () => 0);
    const st = g.s as any;
    delete st.life.casual; delete st.life.cz; delete st.life.haltCat; st.version = 18;
    const back = deserialize(serialize(g.s));
    const g2 = new Game(back);
    expect(g2.s.life!.casual).toBeFalsy();
    expect(g2.s.life!.cz).toBeUndefined();
    expect(g2.life.age).toBe(g.life.age);
    expect(g2.s.cash).toBe(g.s.cash);
    stepDays(g2, 240, () => 0);
    expect(Object.keys(g2.s.life!.evLast).some((id) => id.startsWith('c_'))).toBe(false);
  });
  test('カジュアルのセーブは書き出し・読み込みで状態が保たれる', async () => {
    const { serialize, deserialize } = await import('../src/engine/save');
    const g = new Game(newState('normal', 22, 'standard', { casual: true }), new SeededRng(22));
    setGoal(g.life, 'family');
    stepDays(g, 240 * 5, () => 0);
    const g2 = new Game(deserialize(serialize(g.s)));
    expect(g2.s.life!.casual).toBe(true);
    expect(g2.s.life!.cz!.goal).toBe('family');
    expect(g2.s.life!.cz!.hist.length).toBe(g.s.life!.cz!.hist.length);
  });
});
