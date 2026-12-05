// カジュアルモード（人生シミュレーションの遊び方の1つ）
// - 基本は「1歳年を取る」で進む。給与・税・生活費・投資・家族の成長は本格モードと同じエンジンで毎日処理する（省略しない）
// - 毎年の「重点行動」（最大3つ）が成長の方向を決める。誕生日に選択肢イベントが1つ届く
// - ここは LifeSim から呼ばれる処理だけを持つ。お金・投資・仕事の操作は casualOps.ts（Game を使う）
import { FOCUS_MAP, type FocusDef, type StatId } from './data';
import type { SkillId } from '../career/skills';
import type { CasualState, LifeState } from './types';
import type { LifeSim } from './sim';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const R = Math.round;

export function newCasualState(): CasualState {
  return { acts: [], keep: true, actsAge: -1, done: {}, goalsDone: {}, travel: 0, hobby: 0, certs: 0, hist: [], lastNet: 0, moveAge: -99, picks: 0 };
}

// ===== 年間の重点行動 =====
export interface YearAct {
  id: string; name: string; icon: string; from: number; to: number;
  /** メリット・デメリット（画面に出す） */
  good: string; bad: string;
  /** 成長のもとにする過ごし方（本格モードの過ごし方を流用） */
  focus: string;
  /** 毎月の追加の増減（能力） */
  s?: Partial<Record<StatId, number>>;
  /** 毎月の費用（円・基準物価） */
  cost?: number;
  /** 仕事のスキル（時間/月） */
  skill?: [SkillId, number][];
  /** 条件 */
  need?: 'job' | 'adult' | 'family' | 'student';
}
export const YEAR_ACTS: YearAct[] = [
  { id: 'play', name: '思いきり遊ぶ', icon: 'Smile', from: 0, to: 11, focus: 'play', good: '幸福度・コミュニケーション・体力', bad: '学力の伸びは小さい', s: { happy: 0.4 } },
  { id: 'study', name: '勉強に集中する', icon: 'BookOpen', from: 6, to: 99, focus: 'study', good: '学力・知力が大きく伸びる', bad: 'ストレスが増え、幸福度が下がる', s: { acad: 0.25, stress: 0.6, happy: -0.2 } },
  { id: 'work', name: '仕事を頑張る', icon: 'Briefcase', from: 15, to: 99, focus: 'self', need: 'job', good: '勤務評価が上がり、昇進・昇給しやすい', bad: 'ストレス・健康に負担', s: { drive: 0.2, stress: 0.9, health: -0.1 }, skill: [['comm', 4], ['office', 4]] },
  { id: 'cert', name: '資格の勉強をする', icon: 'Award', from: 12, to: 80, focus: 'study', good: '仕事のスキルと知力。年に1回、検定の合格を狙う', bad: '費用（月5千円）とストレス', s: { intel: 0.12, stress: 0.5 }, cost: 5000, skill: [['office', 6], ['finance', 3], ['itbasic', 4]] },
  { id: 'health', name: '健康を改善する', icon: 'HeartPulse', from: 6, to: 120, focus: 'sport', good: '健康・体力が上がり、ストレスが下がる', bad: '費用（月3千円）。ほかの伸びはゆるやか', s: { health: 0.2, stress: -0.5 }, cost: 3000 },
  { id: 'social', name: '人間関係を広げる', icon: 'Users', from: 6, to: 120, focus: 'friends', good: '友人ができやすく、人脈が広がる', bad: '交際費（月5千円）', s: { comm: 0.12 }, cost: 5000 },
  { id: 'love', name: '恋愛を楽しむ', icon: 'Heart', from: 15, to: 75, focus: 'self', good: '出会いが増え、恋人・配偶者との仲が深まる', bad: '交際費（月8千円）', s: { looks: 0.1, happy: 0.2 }, cost: 8000 },
  { id: 'money', name: '資産形成に集中する', icon: 'PiggyBank', from: 15, to: 120, focus: 'money', good: '金融リテラシー。毎月、生活費の3か月分を超えた現金の一部をおまかせ投資へ', bad: '幸福度が少し下がる', s: { happy: -0.15 } },
  { id: 'hobby', name: '趣味を楽しむ', icon: 'Palette', from: 8, to: 120, focus: 'hobby', good: '幸福度・創造力。ストレスが大きく下がる', bad: '費用（月1万円）', s: { stress: -0.6 }, cost: 10000 },
  { id: 'family', name: '家族との時間を増やす', icon: 'Home', from: 0, to: 120, focus: 'family', good: '家族・配偶者・子どもとの仲がよくなる', bad: '仕事や勉強の時間が少し減る（働いていれば評価が少し下がる）', s: { happy: 0.2 } },
  { id: 'none', name: '特に何もしない', icon: 'Coffee', from: 0, to: 120, focus: 'rest', good: 'ゆっくり休んで、ストレスが下がる', bad: '能力はあまり伸びない', s: { stress: -0.4, drive: -0.05 } },
];
export const YEAR_ACT_MAP = Object.fromEntries(YEAR_ACTS.map((a) => [a.id, a])) as Record<string, YearAct>;
export const MAX_ACTS = 3;

/** その年齢・状況で選べる重点行動 */
export function actsFor(L: LifeSim): YearAct[] {
  const a = L.age, job = !!L.car().st.job;
  return YEAR_ACTS.filter((x) => a >= x.from && a <= x.to && (x.need !== 'job' || job) && (x.id !== 'family' || a < 18 || L.st.indep || L.st.people.some((p) => p.rel === 'spouse' || p.rel === 'child')));
}

/** 重点行動を選ぶ（最大3つ）。空なら「特に何もしない」 */
export function setActs(L: LifeSim, ids: string[]): string | null {
  const ok = new Set(actsFor(L).map((x) => x.id));
  const pick = [...new Set(ids)].filter((id) => ok.has(id));
  if (pick.length > MAX_ACTS) return `重点行動は${MAX_ACTS}つまでです`;
  const cz = L.st.cz!;
  cz.acts = pick; cz.actsAge = L.age;
  L.h.changed();
  return null;
}

/** 毎月の成長のもと：選んだ行動の過ごし方を合わせる（多く選ぶほど1つあたりは薄くなる） */
export function casualFocus(L: LifeSim, age: number): FocusDef {
  const cz = L.st.cz!;
  let ids = cz.acts.filter((id) => { const a = YEAR_ACT_MAP[id]; return a && age >= a.from && age <= a.to; });
  if (!ids.length) ids = [age < 6 ? 'play' : 'none'];
  const defs = ids.map((id) => FOCUS_MAP[YEAR_ACT_MAP[id].focus] ?? FOCUS_MAP.rest);
  // 1つなら1.0倍、2つなら0.65倍ずつ、3つなら0.5倍ずつ（合計は増えるが、すべてを最大にはできない）
  const w = ids.length === 1 ? 1 : ids.length === 2 ? 0.65 : 0.5;
  const grow: Partial<Record<StatId, number>> = {};
  let happy = 0, stress = 0;
  for (const f of defs) {
    for (const [k, v] of Object.entries(f.grow) as [StatId, number][]) grow[k] = (grow[k] ?? 0) + v * w;
    happy += f.happy * w; stress += f.stress * w;
  }
  // 行動を詰め込むと疲れる
  if (ids.length === 3) stress += 1.2;
  return { id: 'casual', name: '重点行動', desc: '', from: 0, to: 120, grow, happy, stress };
}

/** 毎月：行動ごとの追加の効果と費用 */
export function casualMonth(L: LifeSim, d: number) {
  const st = L.st, cz = st.cz!, age = L.ageAt(d), idx = L.idx();
  for (const id of cz.acts) {
    const a = YEAR_ACT_MAP[id];
    if (!a || age < a.from || age > a.to) continue;
    for (const [k, v] of Object.entries(a.s ?? {}) as [StatId, number][]) L.bump(k, v);
    for (const [k, h] of a.skill ?? []) L.skillHours(k, h, 60);
    // 費用：子どものうちは親が出す（本人の現金は動かさない）
    if (a.cost && st.indep) L.spend(R(a.cost * idx), `重点行動：${a.name}`, 'other');
    const job = L.car().st.job;
    if (id === 'work' && job) job.eval = clamp(job.eval + 1.2, 0, 100);
    if (id === 'family') {
      if (job) job.eval = clamp(job.eval - 0.4, 0, 100);
      for (const p of st.people) if (p.alive && (p.rel === 'spouse' || p.rel === 'partner')) p.love = clamp((p.love ?? 50) + 0.6, 0, 100);
      for (const k of st.people) if (k.alive && k.rel === 'child' && k.kid) { k.kid.happy = clamp(k.kid.happy + 0.5, 0, 100); k.close = clamp(k.close + 0.4, 0, 100); }
      for (const p of L.livingParents()) p.like = clamp(p.like + 0.3, 0, 100);
    }
    if (id === 'social') for (const f of L.friends()) f.close = clamp(f.close + 0.4, 0, 100);
    if (id === 'love') { const sp = L.spouse() ?? L.partner(); if (sp) sp.love = clamp((sp.love ?? 50) + 0.5, 0, 100); }
    if (id === 'money' && st.indep && L.unlocked('funds')) {
      // 生活費の3か月分を手元に残し、それを超えた分の3割を投資（投資信託の購入。取引履歴に残る）
      const cash = L.h.s.cash, keep = L.livingCost().total * 3;
      const amt = Math.floor((cash - keep) * 0.3);
      if (amt >= 10_000 && cash > 0) L.h.cz?.('invest', amt / cash);
    }
  }
}

/** 年に1回（誕生日）：行動の結果。友人・出会い・検定 */
function yearResult(L: LifeSim, age: number) {
  const st = L.st, cz = st.cz!;
  const acts = new Set(cz.acts);
  if (acts.has('social') && age >= 6) L.makeFriend(age < 22 ? '学校' : '地域の集まり');
  if (acts.has('love') && age >= 16 && !L.partner() && !L.spouse() && !st.pending && L.rnd() < 0.35 + st.stats.looks / 300 + st.stats.comm / 300) L.meet(age < 22 ? '友達の紹介' : '趣味の集まり');
  if (acts.has('cert') && age >= 12) {
    const p = clamp(0.25 + (st.stats.intel - 50) / 120 + (st.stats.acad - 50) / 200, 0.08, 0.85);
    if (L.rnd() < p) {
      cz.certs++;
      const names = ['英語検定', '簿記検定', 'IT基礎試験', 'ファイナンシャル検定', '秘書検定', '漢字検定', '統計検定', '宅建の基礎講座'];
      L.log(`${names[(cz.certs - 1) % names.length]}に合格した（重点行動：資格の勉強）`, 'pos', false, '資格');
      const job = L.car().st.job; if (job) job.eval = clamp(job.eval + 4, 0, 100);
      L.bump('happy', 3);
    } else L.log('検定は不合格だった。来年また挑戦しよう', 'neu', false, '資格');
  }
  if (acts.has('hobby')) cz.hobby++;
}

/** 誕生日（カジュアルのみ）：1年の記録・行動の結果・職探し・選択肢イベント */
export function casualBirthday(L: LifeSim, age: number) {
  const st = L.st, cz = st.cz!;
  const c = L.car();
  const income = c.st.job ? c.monthlyPay() * 12 : 0;
  cz.hist.push({ age, net: R(L.h.netWorth()), happy: R(st.stats.happy), income: R(income) });
  if (cz.hist.length > 130) cz.hist.shift();
  yearResult(L, age);
  // 前年の方針を続けないとき：年齢に合わない行動を外す（選び直しは画面から）
  cz.acts = cz.acts.filter((id) => { const a = YEAR_ACT_MAP[id]; return a && age >= a.from && age <= a.to; });
  if (!cz.keep) cz.acts = [];
  // 仕事がない大人は、毎年、就職の話が来る（自分で求人を探すこともできる）
  const e = st.edu;
  if (!st.dead && age >= 18 && age < 65 && e.stage === 'done' && !c.st.job && !st.biz && c.st.mode === 'normal' && !st.pending && !st.flags.retired) L.jobHunt();
  // 選択肢イベント（1年に1つ。ほかの選択が控えていれば出さない。早送り中は出さない）
  if (!st.dead && age >= 1 && !st.pending && !cz.ff) L.rollChoice();
  L.h.goalCheck?.();
}

/** 毎日（カジュアルのみ）：内定が出たら、その場で選択肢を出す（1年ずつ進めても、内定の回答期限を逃さない） */
export function casualDay(L: LifeSim) {
  const st = L.st, c = L.car();
  if (st.dead) return;
  for (const a of c.st.apps) {
    if (a.stage !== 'offer' || !a.offer || st.flags[`offer${a.id}`] !== undefined) continue;
    st.flags[`offer${a.id}`] = L.day;
    const name = a.listing.name;
    L.ask({ kind: 'czOffer', title: '内定が出た', body: `${name}から内定が出た（月給 ${a.offer.pay.toLocaleString()}円）。回答期限は1週間。`, icon: '仕事', data: a.id,
      opts: [{ label: '承諾する', sub: c.st.job ? 'いまの仕事を辞めて移る' : 'この会社で働く' }, { label: '条件交渉してから承諾する', sub: '給料が上がることも、そのままのこともある' }, { label: '辞退する' }] });
  }
}

/** 大きな資産変動（月末）：純資産が短期間で大きく動いたら知らせて止める（1年に1回まで） */
export function casualMoneyWatch(L: LifeSim, age: number) {
  const cz = L.st.cz!, idx = L.idx();
  const net = L.h.netWorth();
  const prev = cz.lastNet;
  cz.lastNet = net;
  if (prev <= 0 || cz.moveAge === age) return;
  const diff = net - prev;
  const big = Math.max(3_000_000 * idx, Math.abs(prev) * 0.2);
  if (Math.abs(diff) < big) return;
  cz.moveAge = age;
  L.log(diff > 0 ? `資産が大きく増えた（1か月で＋${Math.round(diff / 10_000).toLocaleString()}万円）` : `資産が大きく減った（1か月で−${Math.round(-diff / 10_000).toLocaleString()}万円）`, diff > 0 ? 'gold' : 'neg', true, 'お金');
}

// ===== 年齢に応じた行動（1年に1回。すぐ効果が出るもの） =====
export interface AgeAction {
  id: string; name: string; icon: string; from: number; to: number;
  desc: string;
  /** 解放が必要な機能（未解放なら画面に出さない） */
  feat?: string;
  /** 画面へ移動する（効果はその画面で） */
  route?: string;
  /** その場で効果（1年に1回） */
  fx?: { s?: Partial<Record<StatId, number>>; cost?: number; skill?: [SkillId, number][]; kidsHappy?: number; like?: number; bond?: number; text: string; travel?: boolean; hobby?: boolean };
  need?: (L: LifeSim) => boolean;
}
const hasJob = (L: LifeSim) => !!L.car().st.job;
const noJob = (L: LifeSim) => !L.car().st.job && L.st.edu.stage === 'done';
export const AGE_ACTIONS: AgeAction[] = [
  // 0〜5歳
  { id: 'a_play', name: '遊ぶ', icon: 'Smile', from: 0, to: 5, desc: '公園で思いきり遊ぶ', fx: { s: { happy: 5, stamina: 1.5, comm: 1 }, text: '公園で思いきり遊んだ' } },
  { id: 'a_book', name: '絵本を読む', icon: 'BookOpen', from: 1, to: 5, desc: '寝る前に絵本を読んでもらう', fx: { s: { intel: 1.5, creat: 1, happy: 2 }, text: 'お気に入りの絵本を何度も読んでもらった' } },
  { id: 'a_family', name: '家族と過ごす', icon: 'Home', from: 0, to: 11, desc: '家族でおでかけ', fx: { s: { happy: 4, mental: 1 }, like: 3, text: '家族でおでかけした' } },
  { id: 'a_lesson', name: '習い事を始める', icon: 'Music', from: 3, to: 14, desc: '水泳・ピアノ・英会話など（学校の画面）', feat: 'lessons', route: '/life/school' },
  // 6〜11歳
  { id: 'a_study', name: '勉強する', icon: 'Pencil', from: 6, to: 17, desc: '机に向かって集中', fx: { s: { acad: 2, intel: 0.8, stress: 3, happy: -1 }, text: '集中して勉強した' } },
  { id: 'a_friends', name: '友達と遊ぶ', icon: 'Users', from: 6, to: 17, desc: '友達と過ごす', fx: { s: { comm: 1.5, happy: 4, stress: -3 }, text: '友達と思いきり遊んだ' } },
  { id: 'a_sport', name: 'スポーツをする', icon: 'Trophy', from: 6, to: 17, desc: '体を動かす', fx: { s: { sport: 2, stamina: 1.5, health: 1, stress: -2 }, text: 'スポーツで汗を流した' } },
  { id: 'a_cram', name: '塾に通う', icon: 'School', from: 9, to: 17, desc: '親が費用を出す（学校の画面）', feat: 'cram', route: '/life/school' },
  // 12〜17歳
  { id: 'a_club', name: '部活動', icon: 'Flag', from: 12, to: 17, desc: '部活を選ぶ（学校の画面）', route: '/life/school' },
  { id: 'a_exam', name: '受験勉強', icon: 'GraduationCap', from: 14, to: 19, desc: '本番に向けて追い込む', fx: { s: { acad: 3, stress: 5, happy: -2 }, text: '受験に向けて追い込んだ' }, need: (L) => ['jhs', 'hs', 'ronin'].includes(L.st.edu.stage) },
  { id: 'a_love', name: '恋愛', icon: 'Heart', from: 15, to: 99, desc: '出会い・デート・結婚', feat: 'marriage', route: '/people' },
  { id: 'a_cert', name: '資格・講座', icon: 'Award', from: 12, to: 80, desc: '講座と資格の学習', feat: 'learn', route: '/learn' },
  { id: 'a_part', name: 'アルバイト', icon: 'Store', from: 15, to: 25, desc: '求人を探す', feat: 'parttime', route: '/jobs', need: (L) => !hasJob(L) },
  { id: 'a_path', name: '進路を確認', icon: 'Compass', from: 14, to: 18, desc: '志望校・進路（学校の画面）', route: '/life/school', need: (L) => ['jhs', 'hs'].includes(L.st.edu.stage) },
  // 18歳以降
  { id: 'a_job', name: '就職・求人を探す', icon: 'Briefcase', from: 18, to: 69, desc: '年収・安定性・ストレスで比べる', feat: 'jobhunt', route: '/jobs', need: noJob },
  { id: 'a_change', name: '転職する', icon: 'Repeat', from: 22, to: 64, desc: 'より条件のよい仕事を探す', feat: 'jobhunt', route: '/jobs', need: hasJob },
  { id: 'a_invest', name: '資産運用', icon: 'TrendingUp', from: 15, to: 120, desc: 'おまかせ投資・自動積立', feat: 'funds', route: '/money' },
  { id: 'a_indep', name: '暮らし・住まい', icon: 'Building', from: 18, to: 120, desc: '一人暮らし・住まい・家計', feat: 'living', route: '/life/living' },
  { id: 'a_side', name: '副業・起業', icon: 'Rocket', from: 18, to: 80, desc: '会社をつくる・副業', feat: 'biz', route: '/biz' },
  { id: 'a_home', name: '不動産・自宅', icon: 'Landmark', from: 22, to: 90, desc: '自宅の購入・不動産投資', feat: 'home', route: '/life/living' },
  { id: 'a_kids', name: '子育て', icon: 'Baby', from: 18, to: 90, desc: '子どもの教育と時間', feat: 'childcare', route: '/people' },
  { id: 'a_travel', name: '旅行', icon: 'Plane', from: 18, to: 110, desc: '国内外を旅する（費用がかかる）', fx: { s: { happy: 8, stress: -10, creat: 1 }, cost: 150_000, bond: 4, kidsHappy: 4, text: '旅行に出かけた。いい思い出ができた', travel: true }, need: (L) => L.st.indep },
  { id: 'a_hobby', name: '趣味', icon: 'Palette', from: 18, to: 120, desc: '好きなことに打ち込む', fx: { s: { happy: 5, stress: -6, creat: 1.5 }, cost: 30_000, text: '趣味の時間をたっぷり取った', hobby: true }, need: (L) => L.st.indep },
  { id: 'a_retire', name: '退職する', icon: 'Sunset', from: 55, to: 120, desc: '仕事を辞めて年金・資産で暮らす', route: '/career', need: hasJob },
  { id: 'a_pension', name: '年金生活', icon: 'Wallet', from: 65, to: 120, desc: '年金と生活費の確認', feat: 'pension', route: '/life/living' },
  { id: 'a_draw', name: '資産の取り崩し', icon: 'ArrowDownCircle', from: 60, to: 120, desc: 'おまかせ投資を一部売る', feat: 'funds', route: '/money' },
  { id: 'a_will', name: '相続・遺言', icon: 'FileSignature', from: 60, to: 120, desc: '遺言で財産の行き先を決める', feat: 'will', route: '/life/living' },
];
export const AGE_ACTION_MAP = Object.fromEntries(AGE_ACTIONS.map((a) => [a.id, a])) as Record<string, AgeAction>;

/** いま表示する行動（年齢・解放・条件） */
export function actionsFor(L: LifeSim): AgeAction[] {
  const a = L.age;
  return AGE_ACTIONS.filter((x) => a >= x.from && a <= x.to && (!x.feat || L.unlocked(x.feat)) && (!x.need || x.need(L)));
}
/** その場で効果がある行動を、今年まだ使っていないか */
export function actionUsed(L: LifeSim, id: string): boolean { return L.st.cz?.done[id] === L.age; }

/** その場で効果がある行動を行う（1年に1回） */
export function doAction(L: LifeSim, id: string): string | null {
  const st = L.st, cz = st.cz, a = AGE_ACTION_MAP[id];
  if (!cz || !a || !a.fx) return '行動が見つかりません';
  if (st.dead) return '人生は終わっています';
  if (!actionsFor(L).some((x) => x.id === id)) return 'いまはできません';
  if (actionUsed(L, id)) return 'この行動は今年もう行いました（1歳年を取ると、また選べます）';
  const fx = a.fx, idx = L.idx();
  if (fx.cost) {
    const cost = R(fx.cost * idx);
    if (L.h.s.cash < cost) return `お金が足りません（${cost.toLocaleString()}円）`;
    L.spend(cost, a.name, 'other');
  }
  for (const [k, v] of Object.entries(fx.s ?? {}) as [StatId, number][]) L.bump(k, v);
  for (const [k, h] of fx.skill ?? []) L.skillHours(k, h, 60);
  if (fx.like) for (const p of L.livingParents()) p.like = clamp(p.like + fx.like, 0, 100);
  if (fx.bond) { const sp = L.spouse() ?? L.partner(); if (sp) sp.love = clamp((sp.love ?? 50) + fx.bond, 0, 100); }
  if (fx.kidsHappy) for (const k of st.people) if (k.alive && k.rel === 'child' && k.kid) k.kid.happy = clamp(k.kid.happy + fx.kidsHappy, 0, 100);
  if (fx.travel) cz.travel++;
  if (fx.hobby) cz.hobby++;
  cz.done[id] = L.age;
  L.log(fx.text, 'pos', false, '日常');
  L.h.changed();
  return null;
}

// ===== 人生の目標 =====
export interface GoalCtx {
  age: number; net: number; idx: number; dead: boolean;
  /** 役職の高さ（0〜1）・社長／役員 */
  rankFrac: number; ceo: boolean;
  doctor: boolean; investPL: number; investAssets: number; fi: number;
  married: boolean; kids: number; bond: number; happy: number;
  travel: number; free: boolean; hobby: number;
}
export interface GoalDef { id: string; name: string; icon: string; desc: string; progress: (c: GoalCtx) => number }
const frac = (v: number, t: number) => clamp(v / t, 0, 1);
export const GOALS: GoalDef[] = [
  { id: 'rich', name: '億万長者になる', icon: 'Gem', desc: '純資産1億円（物価で調整）', progress: (c) => frac(c.net / c.idx, 100_000_000) },
  { id: 'ceo', name: '大企業の社長になる', icon: 'Building2', desc: '会社で最上位の役職に就く（起業した会社は含まない）', progress: (c) => (c.ceo ? 1 : c.rankFrac * 0.95) },
  { id: 'doctor', name: '医師になる', icon: 'Stethoscope', desc: '医学部を出て医師として働く', progress: (c) => (c.doctor ? 1 : 0) },
  { id: 'investor', name: '投資家になる', icon: 'TrendingUp', desc: '投資の利益の累計5,000万円', progress: (c) => frac(Math.max(0, c.investPL) / c.idx, 50_000_000) },
  { id: 'fire40', name: '40歳までにFIREする', icon: 'Flame', desc: '40歳までに、資産の運用益で生活費をまかなえる状態に', progress: (c) => (c.age > 40 && c.fi < 1 ? Math.min(0.99, c.fi) : frac(c.fi, 1)) },
  { id: 'family', name: '幸せな家庭を築く', icon: 'Home', desc: '結婚し、子どもを育て、家族の仲がよい', progress: (c) => (c.married ? 0.4 : 0) + Math.min(2, c.kids) * 0.15 + (c.married ? frac(c.bond, 70) * 0.3 : 0) },
  { id: 'world', name: '世界一周旅行をする', icon: 'Plane', desc: '旅行を10回（世界をめぐる）', progress: (c) => frac(c.travel, 10) },
  { id: 'century', name: '100歳まで生きる', icon: 'Cake', desc: '100歳の誕生日を迎える', progress: (c) => frac(c.age, 100) },
  { id: 'free', name: '自由な人生を送る', icon: 'Feather', desc: '会社に縛られず（無職・起業・フリーランス・引退）、趣味を10回、幸福度70以上', progress: (c) => (c.free ? 0.4 : 0) + frac(c.hobby, 10) * 0.3 + frac(c.happy, 70) * 0.3 },
];
export const GOAL_MAP = Object.fromEntries(GOALS.map((g) => [g.id, g])) as Record<string, GoalDef>;

export function setGoal(L: LifeSim, id: string | null): string | null {
  const cz = L.st.cz;
  if (!cz) return 'カジュアルモードではありません';
  if (id !== null && !GOAL_MAP[id]) return '目標が見つかりません';
  cz.goal = id ?? undefined; cz.goalAge = id ? L.age : undefined;
  L.h.changed();
  return null;
}

// ===== 称号（本格モードでも使う。資産だけで決めない） =====
export interface BadgeCtx {
  age: number; cls0: string; clsRank0: number; netReal: number; maxNetReal: number; investPLReal: number; avgHappy: number;
  edu: string; topUniv: boolean; married: boolean; kids: number; travel: number; workedAt70: boolean; parentsLike: number;
  biz: boolean; poorStart: boolean; achievements: number; goals: number; picks: number; friends: number; maxIncomeReal: number;
}
export function lifeBadges(c: BadgeCtx): string[] {
  const out: string[] = [];
  if (c.poorStart && c.maxNetReal >= 100_000_000) out.push('一代で築いた富豪');
  else if (c.maxNetReal >= 300_000_000) out.push('名家の当主');
  if (c.investPLReal >= 50_000_000) out.push('伝説の投資家');
  else if (c.investPLReal >= 10_000_000) out.push('堅実な投資家');
  if (c.topUniv && c.clsRank0 <= 1) out.push('努力の天才');
  if (c.avgHappy >= 62 && c.maxNetReal < 50_000_000) out.push('平凡で幸せな人生');
  if (c.travel >= 8) out.push('自由な旅人');
  if (c.workedAt70) out.push('生涯現役');
  if (c.parentsLike >= 75) out.push('親孝行な人生');
  if (c.poorStart && (c.maxIncomeReal >= 10_000_000 || c.maxNetReal >= 50_000_000)) out.push('華麗なる逆転人生');
  if (c.biz) out.push('起業家精神');
  if (c.married && c.kids >= 3) out.push('にぎやかな大家族');
  if (c.age >= 100) out.push('百寿の人生');
  else if (c.age >= 90) out.push('長寿の人生');
  if (c.friends >= 5) out.push('友に恵まれた人生');
  if (c.goals >= 1) out.push('夢をかなえた人');
  if (c.avgHappy < 40 && c.age >= 60) out.push('苦難を越えた人生');
  if (!out.length) out.push(c.avgHappy >= 50 ? '穏やかな人生' : 'ひたむきな人生');
  return [...new Set(out)].slice(0, 6);
}

/** 進める日数：次の誕生日まで（n年分） */
export function daysToBirthday(L: LifeSim, years = 1): number {
  const into = (((L.day - L.st.born) % 240) + 240) % 240;
  return 240 - into + (Math.max(1, years) - 1) * 240;
}
/** 次のライフステージの始まりの年齢 */
export const STAGE_STARTS = [3, 6, 12, 15, 18, 22, 30, 40, 50, 65, 75, 90];
export function nextStageAge(age: number): number | null { return STAGE_STARTS.find((a) => a > age) ?? null; }
export const STAGE_NAME: Record<number, string> = { 3: '幼稚園', 6: '小学生', 12: '中学生', 15: '高校生', 18: '大人（18歳）', 22: '社会人', 30: '30代', 40: '40代', 50: '50代', 65: '老後', 75: '75歳', 90: '90歳' };
