// カジュアルモード：Game 全体を使う操作（おまかせ投資・自動積立・転職・目標・アドバイザー）
// 売買は既存の投資信託・株式の処理を通す（取引履歴に同じ額が残る）。独自の値動きや乱数は足さない
import type { Game } from '../game';
import { JOB_MAP, ladderOf } from '../career/jobs';
import { GOALS, GOAL_MAP, type GoalCtx } from './casual';

const R = Math.round;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// ===== おまかせ投資 =====
export interface Policy { id: string; name: string; icon: string; desc: string; risk: number; items: { id: string; w: number }[] }
export const POLICIES: Policy[] = [
  { id: 'stable', name: '安定重視', icon: 'Shield', risk: 1, desc: '債券とバランス型が中心。値動きは小さめ', items: [{ id: 'bond', w: 50 }, { id: 'binc', w: 30 }, { id: 'gold', w: 20 }] },
  { id: 'balance', name: 'バランス重視', icon: 'Scale', risk: 2, desc: '株式と債券を組み合わせる。迷ったらこれ', items: [{ id: 'bal', w: 60 }, { id: 'gac', w: 40 }] },
  { id: 'growth', name: '成長重視', icon: 'TrendingUp', risk: 3, desc: '世界の株式に広く投資。長く持つほど有利', items: [{ id: 'gac', w: 60 }, { id: 'dm', w: 25 }, { id: 't100', w: 15 }] },
  { id: 'aggressive', name: '高リスク・高リターン', icon: 'Rocket', risk: 5, desc: 'テック・半導体・新興国。大きく増えることも減ることも', items: [{ id: 'nt10', w: 35 }, { id: 'semi', w: 35 }, { id: 'em', w: 30 }] },
  { id: 'dividend', name: '高配当重視', icon: 'Coins', risk: 3, desc: '配当の多い株とリートで、毎年の分配金を受け取る', items: [{ id: 'hdv', w: 50 }, { id: 'dgr', w: 30 }, { id: 'mreit', w: 20 }] },
];
export const POLICY_MAP = Object.fromEntries(POLICIES.map((p) => [p.id, p])) as Record<string, Policy>;
/** 自動積立の金額（月）。pct は給与の割合 */
export const PLAN_PRESETS: { id: string; label: string; amount?: number; pct?: number }[] = [
  { id: 'm1', label: '毎月1万円', amount: 10_000 }, { id: 'm3', label: '毎月3万円', amount: 30_000 }, { id: 'm5', label: '毎月5万円', amount: 50_000 },
  { id: 'm10', label: '毎月10万円', amount: 100_000 }, { id: 'p10', label: '給料の10%', pct: 10 }, { id: 'p20', label: '給料の20%', pct: 20 },
];

/** 方針に沿って、金額（円）を配分して買う */
export function omakaseBuy(g: Game, policyId: string, yen: number): string | null {
  const p = POLICY_MAP[policyId];
  if (!p) return '方針を選んでください';
  const a = Math.floor(yen);
  if (!(a >= 1000)) return '1,000円以上で指定してください';
  if (a > g.s.cash) return '現金が足りません';
  const L = g.s.life;
  if (L?.cz) L.cz.policy = policyId;
  let spent = 0;
  for (const [i, it] of p.items.entries()) {
    const amt = i === p.items.length - 1 ? a - spent : Math.floor(a * it.w / 100);
    if (amt < 100) continue;
    const r = g.funds.buy(it.id, amt, 'manual');
    if (!r.ok) return r.error;
    spent += amt;
  }
  g.afterChange();
  return null;
}

/** おまかせ積立を設定（既存のおまかせ積立は置き換える）。amount（月額）か pct（給与の割合） */
export function setOmakasePlan(g: Game, policyId: string, opt: { amount?: number; pct?: number } | null): string | null {
  const L = g.s.life, cz = L?.cz;
  if (!cz) return 'カジュアルモードではありません';
  // 既存のおまかせ積立を外す（買った資産はそのまま）
  if (cz.plan !== undefined) { g.funds.removePlan(cz.plan); cz.plan = undefined; }
  if (!opt) { g.afterChange(); return null; }
  const p = POLICY_MAP[policyId];
  if (!p) return '方針を選んでください';
  const items = p.items.map((x) => ({ t: 'fund' as const, id: x.id, w: x.w }));
  const r = opt.pct
    ? g.funds.createPlan({ name: `おまかせ積立（${p.name}・給料の${opt.pct}%）`, enabled: true, mode: 'income', pct: opt.pct, incomeSrc: ['salary', 'bonus'], items, freq: 'payday', onShort: 'skip' })
    : g.funds.createPlan({ name: `おまかせ積立（${p.name}・月${(opt.amount ?? 0).toLocaleString()}円）`, enabled: true, mode: 'fixed', amount: opt.amount ?? 10_000, items, freq: 'monthly', dom: 1, onShort: 'skip' });
  if (!r.ok) return r.error;
  cz.plan = r.plan.id; cz.policy = policyId;
  g.afterChange();
  return null;
}
export function omakasePlan(g: Game) {
  const id = g.s.life?.cz?.plan;
  return id === undefined ? null : g.funds.st.plans.find((x) => x.id === id) ?? null;
}

/** 値動きのある資産（投資信託・株式）の一部を売る（frac 0〜1）。受け取った額を返す */
export function sellRisk(g: Game, frac: number): number {
  const f = clamp(frac, 0, 1);
  let got = 0;
  for (const [id, h] of Object.entries(g.funds.st.hold)) {
    const u = f >= 0.999 ? h.u : h.u * f;
    if (u <= 0) continue;
    const r = g.funds.sell(id, u);
    if (r.ok) got += r.amount;
  }
  for (const [id, h] of Object.entries(g.s.holdings)) {
    const free = h.shares - h.reserved;
    const q = f >= 0.999 ? free : Math.floor(free * f);
    if (q <= 0) continue;
    const before = g.s.cash;
    const r = g.marketOrder(id, 'sell', q);
    if (r.ok) got += Math.max(0, g.s.cash - before);
  }
  return got;
}

/** 選択肢イベントの結果（LifeHost.cz）。結果の一文を返す */
export function casualOp(g: Game, op: string, arg: number): string | null {
  const L = g.s.life, cz = L?.cz, c = g.career;
  switch (op) {
    case 'invest': {
      if (!g.life.unlocked('funds')) return null;
      const amt = Math.floor(g.s.cash * clamp(arg, 0, 1));
      if (amt < 10_000) return null;
      const pol = cz?.policy ?? 'balance';
      const e = omakaseBuy(g, pol, amt);
      return e ? null : `おまかせ投資（${POLICY_MAP[pol].name}）で${amt.toLocaleString()}円分を買った`;
    }
    case 'sellRisk': {
      const got = sellRisk(g, arg);
      return got > 0 ? `投資を売却して${R(got).toLocaleString()}円を受け取った` : null;
    }
    case 'raise': {
      const e = c.st.job;
      if (!e) return null;
      const old = c.monthlyPay();
      e.base = R(e.base * (1 + clamp(arg, 0, 0.5)));
      e.eval = clamp(e.eval + 5, 0, 100);
      return `月給が${old.toLocaleString()}円から${c.monthlyPay().toLocaleString()}円に上がった`;
    }
    case 'switchJob': {
      const e = c.st.job;
      if (!e) return null;
      const old = c.monthlyPay();
      // 同じ職種の別の会社の求人があれば、その会社に移る（なければ同業他社として扱う）
      const l = c.st.listings.find((x) => x.job === e.job && x.type !== 'part' && x.name !== e.name);
      if (l) { e.emp = l.emp; e.name = l.name; e.city = l.city; e.traits = l.traits; }
      else e.name = `${e.name.replace(/（.*?）$/, '')}（同業他社）`;
      e.base = R(e.base * (1 + clamp(arg, 0, 0.6)));
      e.start = g.day; e.eval = 55; e.rankSince = g.day;
      return `${e.name}に転職した。月給は${old.toLocaleString()}円から${c.monthlyPay().toLocaleString()}円に`;
    }
    case 'quit': {
      if (!c.st.job) return null;
      const r = c.quit();
      return r.ok ? '会社を退職した' : null;
    }
    case 'travel': if (cz) cz.travel++; return null;
    case 'hobby': if (cz) cz.hobby++; return null;
  }
  return null;
}

// ===== 人生の目標 =====
export function goalCtx(g: Game): GoalCtx {
  const L = g.s.life!, life = g.life, c = g.career, e = c.st.job;
  const j = e ? JOB_MAP[e.job] : null;
  const lad = j ? ladderOf(j) : [];
  const top = lad.length - 1;
  const rankFrac = e && top > 0 ? e.rank / top : 0;
  const sp = L.people.find((p) => p.rel === 'spouse' && p.alive);
  return {
    age: life.age, net: g.totalAssets(), idx: life.idx(), dead: !!L.dead,
    rankFrac, ceo: !!e && top > 0 && e.rank === top && (j?.track === 'mgmt'),
    doctor: !!e && e.job === 'doctor' || c.st.history.some((h) => h.job === 'doctor'),
    investPL: g.investmentPL(), investAssets: g.stockValue() + g.funds.assets(), fi: c.fiRatio().ratio,
    married: !!sp, kids: L.people.filter((p) => p.rel === 'child' && p.alive).length, bond: sp?.love ?? 0, happy: L.stats.happy,
    travel: L.cz?.travel ?? 0, free: !e || c.st.mode !== 'normal' || !!L.biz, hobby: L.cz?.hobby ?? 0,
  };
}
export function goalProgress(g: Game, id: string): number {
  const d = GOAL_MAP[id];
  if (!d || !g.s.life) return 0;
  if (g.s.life.cz?.goalsDone[id] !== undefined) return 1;
  return clamp(d.progress(goalCtx(g)), 0, 1);
}
/** 誕生日ごとに、すべての目標の達成を確かめる（設定していない目標も記録に残る） */
export function checkGoals(g: Game) {
  const L = g.s.life, cz = L?.cz;
  if (!cz || L!.dead) return;
  const ctx = goalCtx(g);
  for (const d of GOALS) {
    if (cz.goalsDone[d.id] !== undefined) continue;
    if (d.id === 'fire40' && ctx.age > 40) continue;
    if (d.progress(ctx) >= 1) {
      cz.goalsDone[d.id] = ctx.age;
      if (cz.goal === d.id) g.life.log(`人生の目標「${d.name}」を達成した！`, 'gold', true, '節目');
      else g.life.log(`「${d.name}」を達成した`, 'gold', false, '節目');
    }
  }
}

// ===== AI人生アドバイザー（ゲーム内のデータだけを使うルールベース。外部のAIは使わない） =====
export interface Advice { id: string; text: string; route?: string; action?: string; tone: 'pos' | 'neu' | 'warn'; label: string }
export function casualAdvice(g: Game): Advice[] {
  const L = g.s.life;
  if (!L || L.dead) return [];
  const life = g.life, c = g.career, s = L.stats, age = life.age, idx = life.idx(), cash = g.s.cash;
  const out: Advice[] = [];
  const job = c.st.job;
  const living = L.indep ? life.livingCost().total : 0;
  const dev = life.hensachi();
  if (s.stress >= 65) out.push({ id: 'stress', tone: 'warn', label: '休む', text: `ストレスが高め（${R(s.stress)}）です。今年の重点行動に「健康を改善する」か「特に何もしない」を入れて、休みを取ることをおすすめします。`, route: '/act' });
  if (s.health < 45) out.push({ id: 'health', tone: 'warn', label: '健康', text: `健康が下がっています（${R(s.health)}）。健康を改善する行動を選びましょう。病気になると医療費がかかり、寿命にも影響します。`, route: '/act' });
  if (['jhs', 'hs', 'ronin'].includes(L.edu.stage) && dev >= 62) out.push({ id: 'univ', tone: 'pos', label: '進路', text: `偏差値の目安が${dev.toFixed(1)}です。難関大学を目指せる学力があります。`, route: '/life/school' });
  else if (['jhs', 'hs'].includes(L.edu.stage) && dev < 45) out.push({ id: 'study', tone: 'neu', label: '勉強', text: `偏差値の目安は${dev.toFixed(1)}。重点行動に「勉強に集中する」を入れると、進学の選択肢が広がります。`, route: '/act' });
  if (job && age >= 23 && age < 60) {
    const pay = c.monthlyPay();
    const better = c.st.listings.filter((l) => l.type !== 'part' && !l.intern && l.cty === 'mizuho' && l.base > pay * 1.12 && c.check(JOB_MAP[l.job], l).blocks.length === 0).length;
    if (better >= 2) out.push({ id: 'career', tone: 'pos', label: '転職', text: `いまのスキルで応募できる、いまより月給が高い求人が${better}件あります。`, route: '/jobs' });
  }
  if (!job && L.edu.stage === 'done' && age >= 18 && age < 65 && !L.biz) out.push({ id: 'nojob', tone: 'warn', label: '仕事', text: '仕事がありません。求人から応募しましょう（毎年、就職の話も届きます）。', route: '/jobs' });
  if (life.unlocked('funds') && L.indep && cash > Math.max(living * 6, 1_000_000 * idx) && !L.cz?.plan) out.push({ id: 'invest', tone: 'pos', label: '投資', text: `現金に余裕があります（生活費の${living ? Math.floor(cash / living) : '十数'}か月分）。おまかせ積立を検討できます。`, route: '/money' });
  const fi = c.fiRatio().ratio;
  if (age < 60 && fi >= 0.9) out.push({ id: 'fire', tone: 'pos', label: '早期退職', text: `資産からの収入で生活費の${R(fi * 100)}%をまかなえます。早期退職を検討できます。`, route: '/career/fi' });
  if (L.debt > 0) out.push({ id: 'debt', tone: 'warn', label: '借入', text: `生活費の借入が${R(L.debt).toLocaleString()}円あります。暮らしの水準を下げるか、収入を増やしましょう。`, route: '/life/living' });
  if (age >= 25 && age < 45 && !L.people.some((p) => (p.rel === 'spouse' || p.rel === 'partner') && p.alive) && life.unlocked('marriage') && s.happy < 60) out.push({ id: 'love', tone: 'neu', label: '恋愛', text: '重点行動に「恋愛を楽しむ」を入れると、出会いが増えます。', route: '/act' });
  if (age >= 60 && life.unlocked('will') && L.will == null && L.people.some((p) => p.rel === 'child' && p.alive)) out.push({ id: 'will', tone: 'neu', label: '相続', text: '遺言を作っておくと、相続のときに財産を残す子どもを決められます。', route: '/life/living' });
  if (!out.length) out.push({ id: 'ok', tone: 'pos', label: '順調', text: age < 6 ? 'すくすく育っています。「＋1歳」で人生を進めましょう。' : '人生は順調です。この調子で「＋1歳」を押して進めましょう。' });
  return out.slice(0, 4);
}

// ===== 求人のわかりやすい表示 =====
export interface JobCard { id: number; name: string; job: string; annual: number; stability: number; stress: number; future: number; need: string[]; ok: boolean; type: string; chance: number }
export function jobCards(g: Game, limit = 30): JobCard[] {
  const c = g.career;
  c.refreshListings(g.day);
  const age = g.life.age;
  return c.st.listings
    .filter((l) => l.cty === 'mizuho' && !l.intern && (age >= 18 || l.type === 'part'))
    .map((l) => {
      const j = JOB_MAP[l.job];
      const chk = c.check(j, l);
      return { id: l.id, name: l.name, job: j.name, annual: R(l.base * (12 + (l.type === 'part' ? 0 : l.traits.bonusMonths))), stability: R((j.stability + l.traits.stability) / 2), stress: j.stress, future: R((j.future + l.traits.growth) / 2), need: chk.blocks, ok: !chk.blocks.length, type: l.type === 'part' ? 'アルバイト' : l.type === 'contract' ? '契約社員' : '正社員', chance: chk.blocks.length ? 0 : c.chance(l) };
    })
    .sort((a, b) => Number(b.ok) - Number(a.ok) || b.annual - a.annual)
    .slice(0, limit);
}
