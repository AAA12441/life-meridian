import { signal } from '@preact/signals';
import { newsImpact, type NewsImpact } from '../engine/newsImpact';
import { Game, newState, type GameEvent } from '../engine/game';
import { RANKS } from '../engine/data';
import { loadGame, loadSettings, saveGame, saveLocalSync, saveSettings, clearSave, serialize, deserialize, setCloudStore, hasCloud, currentSlot, setSlot, setMode, currentMode, type PlayMode } from '../engine/save';
import { connectCloud } from './cloud';
import type { Difficulty, Settings } from '../engine/types';
import type { BirthOpts, DeathInfo } from '../engine/life/types';
import { STAGE_NAME, daysToBirthday, nextStageAge } from '../engine/life/casual';
import { sfx } from './sfx';
import { SCENARIOS } from '../engine/wx/scenarios';

export const ready = signal(false);
export const rev = signal(0);          // 状態変化のたびに増える（描画トリガー）
export const tickRev = signal(0);      // 市場ティックごとに増える
export const settings = signal<Settings>(loadSettings());
/** ルートとURLハッシュの相互変換（ハッシュはスラッシュなしの英数字とハイフンのみ） */
export function pathToHash(path: string): string {
  if (path === '/' || !path) return 'home';
  const h = path.replace(/^\//, '').replace(/\//g, '-');
  return h === 'settings' ? 'options' : h;
}
export function hashToPath(hash: string): string {
  const h = hash.replace(/^#/, '');
  if (!h || h === 'home') return '/';
  if (h.startsWith('/')) return h;
  if (h === 'options') return '/settings';
  return '/' + h.replace(/-/g, '/');
}
export const hrefOf = (path: string) => `#${pathToHash(path)}`;
export const route = signal<string>(hashToPath(location.hash));
export const rankUp = signal<number | null>(null);
export const bankrupt = signal(false);
/** 出生画面を出す（はじめて遊ぶとき・新しい人生を始めるとき） */
export const needBirth = signal(false);
export interface Toast { id: number; text: string; tone: 'pos' | 'neg' | 'neu' | 'gold'; sub?: string; /** 保有銘柄に関係する通知（文字色を変える） */ mine?: boolean; /** 株価への影響（見込み） */ impact?: NewsImpact; /** タップしたときに開く画面（銘柄ニュースなら銘柄詳細） */ go?: string; goLabel?: string }
export const toasts = signal<Toast[]>([]);
let toastId = 1;
export function toast(text: string, tone: Toast['tone'] = 'neu', sub?: string, mine?: boolean, impact?: NewsImpact | null, go?: { path: string; label: string } | null) {
  const t: Toast = { id: toastId++, text, tone, sub, mine, impact: impact ?? undefined, go: go?.path, goLabel: go?.label };
  toasts.value = [...toasts.value.slice(-3), t];
  // タップできる通知は少し長めに出す
  setTimeout(() => dismissToast(t.id), go ? 7000 : 4200);
}
export function dismissToast(id: number) { toasts.value = toasts.value.filter((x) => x.id !== id); }
/** ニュース・通知に関係する銘柄のうち、詳細画面を開ける最初の1社 */
function stockLink(ids: (string | undefined)[] | undefined): { path: string; label: string } | null {
  for (const id of ids ?? []) {
    const c = id ? game.company(id) : undefined;
    if (c) return { path: `/stock/${c.id}`, label: `${c.ticker}の詳細を見る` };
  }
  return null;
}

export let game: Game = new Game(newState('normal'));
let stepping = false;       // 時間の進行中か（操作による変化と区別する）
let unsub: (() => void) | null = null;

let raf = 0;
let lastStepDraw = 0;
let stepDrawTimer: ReturnType<typeof setTimeout> | null = null;
/** 時間の進行で描き直す最短間隔（ms）。16倍速では1ティック約94msごとに画面全体を描き直すと遅い端末で追いつかないため */
const STEP_DRAW_GAP = 280;
function bump() {
  if (stepping && settings.value.speed >= 8) {
    if (raf || stepDrawTimer) return;
    const wait = STEP_DRAW_GAP - (performance.now() - lastStepDraw);
    if (wait > 0) { stepDrawTimer = setTimeout(() => { stepDrawTimer = null; bump(); }, wait); return; }
  }
  if (raf) return;
  raf = requestAnimationFrame(() => { raf = 0; lastStepDraw = performance.now(); if (stepDrawTimer) { clearTimeout(stepDrawTimer); stepDrawTimer = null; } rev.value++; });
}

function attach(g: Game) {
  unsub?.();
  game = g;
  unsub = g.on(onEvent);
  rev.value++;
}

/** 操作のたびに少し待ってから同期保存（連続操作は1回にまとめる） */
let quickSave: ReturnType<typeof setTimeout> | null = null;
function scheduleQuickSave() {
  if (quickSave) return;
  quickSave = setTimeout(() => { quickSave = null; if (!needBirth.peek()) saveLocalSync(game.s); }, 400);
}
export const cloudReady = signal(false);

/**
 * ニュースが保有銘柄に関係するか。株を持っているか、上場廃止の精算・株式交換のように
 * 通知の時点では保有がなくなっている企業（wasHeld=true のときは関係する通知とみなす）
 */
function holdsAny(ids: string[] | undefined, wasHeld = false): boolean {
  if (!ids?.length) return false;
  if (wasHeld) return true;
  return ids.some((id) => (game.s.holdings[id]?.shares ?? 0) > 0);
}

function onEvent(e: GameEvent) {
  // 時間の一括進行中は、音・通知・描き直しをまとめる（止まったあとにホームで確認できる）
  if (advancing.peek()) { if (e.type === 'achievement') toast(`実績を解除：${e.name}`, 'gold'); else if (e.type === 'rank') rankUp.value = e.index; return; }
  // 操作の直後だけすぐ保存する。時間の進行で起きた変化は5秒ごとの自動保存と、閉じる・切り替えるときの保存に任せる
  // （以前は進行中の変化でも毎回セーブ全体を圧縮しており、16倍速では1秒に2〜3回になって遅い端末で処理が追いつかなかった）
  if (!stepping && e.type !== 'tick') scheduleQuickSave();
  sfx.event(e);
  switch (e.type) {
    case 'tick': tickRev.value++; bump(); break;
    case 'change': bump(); break;
    case 'trade':
      toast(`${e.ticker} ${e.qty.toLocaleString()}株を${e.side === 'buy' ? '購入' : '売却'}しました`, e.side === 'buy' ? 'neu' : (e.realized ?? 0) >= 0 ? 'pos' : 'neg',
        `${e.orderType === 'market' ? '成行' : e.orderType === 'limit' ? '指値' : '逆指値'}・約定 ¥${e.price.toLocaleString(undefined, { maximumFractionDigits: 1 })}${e.realized !== undefined ? `・確定損益 ${e.realized >= 0 ? '+' : ''}¥${Math.round(e.realized).toLocaleString()}` : ''}`);
      break;
    case 'dividend': toast(`配当金 ¥${e.amount.toLocaleString()} を受け取りました`, 'gold'); break;
    case 'rank': rankUp.value = e.index; break;
    case 'achievement': toast(`実績を解除：${e.name}`, 'gold'); break;
    case 'news': if (e.importance >= 3) {
      const mine = holdsAny(e.companies);
      const im = e.item ? newsImpact(e.item, (id) => game.company(id)?.ticker) : null;
      toast(e.title, 'neu', mine ? '保有銘柄の重要ニュース' : '重要ニュース', mine, im, stockLink(e.companies));
    } break;
    case 'delist': toast(`${e.name}の上場廃止で ¥${Math.round(e.loss).toLocaleString()} の損失`, 'neg', undefined, true); break;
    case 'life': toast(e.text, e.tone ?? 'neu', undefined, false, null, { path: '/', label: 'ホームで確認' }); bump(); break;
    case 'notice': toast(e.text, e.tone ?? 'neu', undefined, !!e.cid && holdsAny([e.cid], true), null, stockLink([e.cid])); break;
  }
}

// ===== 時間の進行（人生シミュレーション：ボタンで進める） =====
/** 一括進行の進み具合（進行中だけ値が入る） */
export const advancing = signal<{ done: number; total: number; label: string } | null>(null);
/** 自動進行（1か月ずつ進め、重要な出来事で止まる） */
export const autoPlay = signal(false);
/** 直前の進行が止まった理由（ホームに表示） */
export const haltNote = signal<string | null>(null);
let autoTimer: ReturnType<typeof setTimeout> | null = null;
let cancelAdvance = false;
export const BASE_INTERVAL = 1500;
/** 旧来の実時間ループは使わない（互換のために関数だけ残す） */
export function startLoop() { /* 時間は advance() で進める */ }
const TICKS_DAY = 8, DAYS_MONTH = 20;
const yieldUi = () => new Promise<void>((r) => setTimeout(r, 0));
/** 進められない理由（なければ null） */
export function advanceBlock(): string | null {
  const L = game.s.life;
  if (tabInactive.value) return '別のタブで開かれています';
  if (!L) return null;
  if (L.dead) return '人生は幕を閉じました';
  if (L.newFeats?.length) return '新しく解放された機能を確認してください';
  if (L.pending) return '先に選択が必要です';
  return null;
}
/**
 * ゲーム内の時間を months か月進める。途中の給与・配当・学費・税金・イベントは1日ずつ通常どおり処理する
 * （まとめて進めても計算を省略しない）。重要な出来事・選択が発生したら、その日で止まる。
 */
export async function advance(months: number, label = `${months}か月`): Promise<boolean> {
  return advanceDays(months * DAYS_MONTH, label);
}

// ===== 進める幅（前回の選択を覚える） =====
export type StepId = 'w' | 'm' | 'q' | 'h' | 'y';
export const STEPS: { id: StepId; days: number; short: string; label: string }[] = [
  { id: 'w', days: 5, short: '1週', label: '1週間' },
  { id: 'm', days: 20, short: '1か月', label: '1か月' },
  { id: 'q', days: 60, short: '3か月', label: '3か月' },
  { id: 'h', days: 120, short: '半年', label: '半年' },
  { id: 'y', days: 240, short: '1年', label: '1年' },
];
const STEP_KEY = 'jinsei.step';
function loadStep(): StepId { try { const v = localStorage.getItem(STEP_KEY); if (STEPS.some((s) => s.id === v)) return v as StepId; } catch { /* noop */ } return 'm'; }
export const timeStep = signal<StepId>(loadStep());
export function setTimeStep(id: StepId) { timeStep.value = id; try { localStorage.setItem(STEP_KEY, id); } catch { /* noop */ } }

/** 次の節目（給料日は除く。5年以内）。「次の節目へ」ボタンの行き先 */
export function nextMilestone(): { label: string; days: number } | null {
  const L = game.s.life;
  if (!L || L.dead) return null;
  const e = game.life.nextEvents().find((x) => x.label !== '給料日' && x.days >= 1 && x.days <= 5 * 240);
  return e ? { label: e.label, days: e.days } : null;
}
export function advanceToMilestone() {
  const m = nextMilestone();
  if (m) void advanceDays(m.days, `「${m.label}」まで`);
}

// ===== 自動進行の速さ =====
export type AutoSpeed = 'slow' | 'normal' | 'fast';
export const AUTO_SPEEDS: { id: AutoSpeed; label: string; pause: number; days: number }[] = [
  { id: 'slow', label: 'ゆっくり', pause: 1200, days: 20 },
  { id: 'normal', label: 'ふつう', pause: 450, days: 20 },
  { id: 'fast', label: 'はやい', pause: 60, days: 60 },
];
export const autoSpeed = signal<AutoSpeed>((() => { try { const v = localStorage.getItem('jinsei.auto'); if (v === 'slow' || v === 'fast') return v; } catch { /* noop */ } return 'normal'; })());
export function cycleAutoSpeed() {
  const i = AUTO_SPEEDS.findIndex((s) => s.id === autoSpeed.value);
  autoSpeed.value = AUTO_SPEEDS[(i + 1) % AUTO_SPEEDS.length].id;
  try { localStorage.setItem('jinsei.auto', autoSpeed.value); } catch { /* noop */ }
}

/** ゲーム内の時間を days 日進める（1か月＝20日）。advance() の本体 */
/**
 * カジュアルの早送りで止めなくてよい出来事（誕生日・人脈・子どもの節目）。
 * 進学・受験・就職・結婚・転職・病気・大きな資産変動・機能の解放・退職・死亡・選択肢では止まる
 */
const SOFT_HALT = new Set(['節目', '人脈', '子育て', '日常', '資格', '暮らし', '恋愛']);
export async function advanceDays(days: number, label: string, opt: { soft?: boolean; ff?: boolean } = {}): Promise<boolean> {
  if (advancing.value || advanceBlock()) return false;
  const cz = game.s.life?.cz;
  if (cz) cz.ff = !!opt.ff;
  const total = Math.max(1, Math.round(days));
  cancelAdvance = false;
  game.s.life!.halt = null;
  haltNote.value = null;
  advancing.value = { done: 0, total, label };
  stepping = true;
  let done = 0, halted: string | null = null;
  try {
    let last = performance.now();
    outer: while (done < total) {
      for (let i = 0; i < TICKS_DAY; i++) game.step();
      done++;
      const L = game.s.life!;
      if (L.halt && opt.soft && !L.pending && !L.dead && !L.newFeats?.length && SOFT_HALT.has(L.haltCat ?? '')) { L.halt = null; L.haltCat = null; }
      if (L.halt || L.pending || L.dead) { halted = L.halt ?? L.pending?.title ?? null; L.halt = null; L.haltCat = null; break outer; }
      if (cancelAdvance) break;
      const now = performance.now();
      if (now - last > 40) { advancing.value = { done, total, label }; await yieldUi(); last = performance.now(); }
    }
  } finally {
    stepping = false;
    if (cz) cz.ff = false;
    advancing.value = null;
    game.s.life!.halt = null;
    haltNote.value = halted;
    if (halted) maybeCelebrate();
    if (halted || cancelAdvance) stopAuto();
    rev.value++; tickRev.value++;
    saveLocalSync(game.s);
    if (game.s.life!.dead) recordLegacy();
  }
  return !halted;
}
export function stopAdvance() { cancelAdvance = true; stopAuto(); }
function stopAuto() { autoPlay.value = false; if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; } }
export function toggleAuto() {
  if (autoPlay.value) { stopAdvance(); return; }
  if (advanceBlock()) return;
  autoPlay.value = true;
  const run = async () => {
    autoTimer = null;
    if (!autoPlay.value) return;
    const sp = AUTO_SPEEDS.find((s) => s.id === autoSpeed.value) ?? AUTO_SPEEDS[1];
    // カジュアル：1歳ずつ（誕生日ごとに一息つく）。止めなくてよい出来事では止めない
    const ok = isCasual() ? await advanceDays(daysToBirthday(game.life, 1), 'おまかせ自動進行', { soft: true, ff: true }) : await advanceDays(sp.days, '自動進行');
    const pause = (AUTO_SPEEDS.find((s) => s.id === autoSpeed.value) ?? sp).pause;
    if (ok && autoPlay.value && !advanceBlock()) autoTimer = setTimeout(run, pause); else stopAuto();
  };
  void run();
}

// ===== 節目の演出（スキップ可） =====
export interface Celebration { title: string; sub: string }
export const celebrate = signal<Celebration | null>(null);
/** 進行が止まった理由が節目の出来事なら、演出を出す（store.advance から呼ぶ） */
export function maybeCelebrate() {
  const L = game.s.life;
  if (!L || L.dead || settings.value.skipAnimations || settings.value.reduceMotion) return;
  const top = L.log[0];
  if (!top || !top.big || top.d !== game.day) return;
  const t = top.t;
  const kind = /に入学|に入園/.test(t) ? '入学おめでとう！' : /を卒業/.test(t) ? '卒業おめでとう！' : /入社|として働き始め/.test(t) && top.cat === '仕事' ? '就職おめでとう！'
    : /と結婚した/.test(t) ? '結婚おめでとう！' : /が生まれた/.test(t) && top.cat === '子育て' ? '誕生おめでとう！' : top.cat === '節目' && /誕生日|歳になった/.test(t) ? 'お誕生日おめでとう！' : '';
  if (kind) celebrate.value = { title: kind, sub: t };
}

// ===== 過去の人生の記録（セーブとは別に残す。初期化しても消えない） =====
const LEGACY_KEY = 'jinsei-sim:legacy';
export interface LegacyRec { at: number; gen: number; sex: 'm' | 'f'; info: DeathInfo }
export const legacy = signal<LegacyRec[]>(loadLegacy());
function loadLegacy(): LegacyRec[] { try { const v = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
function recordLegacy() {
  const L = game.s.life;
  if (!L?.dead || L.flags.legacySaved) return;
  L.flags.legacySaved = 1;
  const rec: LegacyRec = { at: Date.now(), gen: L.gen, sex: L.sex, info: { ...L.dead, sum: { ...L.dead.sum, events: L.dead.sum.events.slice(-30) } } };
  legacy.value = [rec, ...legacy.value].slice(0, 30);
  try { localStorage.setItem(LEGACY_KEY, JSON.stringify(legacy.value)); } catch { /* 保存できなくてもゲームは続けられる */ }
}
/** 亡くなったあと、子どもとして人生を続ける */
export async function continueAsChild(id: number): Promise<string | null> {
  recordLegacy();
  const e = game.life.succeed(id);
  if (e) return e;
  haltNote.value = null;
  rev.value++; tickRev.value++;
  await saveNow();
  navigate('/');
  return null;
}
// ===== 共通の実績コレクション（カジュアル・本格・すべてのスロットで共有。この端末のブラウザに保存） =====
const COLLECTION_KEY = 'jinsei-sim:collection';
export interface Collection { ach: Record<string, number>; badges: Record<string, number>; goals: Record<string, number>; lives: number }
function loadCollection(): Collection {
  try { const v = JSON.parse(localStorage.getItem(COLLECTION_KEY) ?? 'null'); if (v && typeof v === 'object') return { ach: v.ach ?? {}, badges: v.badges ?? {}, goals: v.goals ?? {}, lives: v.lives ?? 0 }; } catch { /* noop */ }
  return { ach: {}, badges: {}, goals: {}, lives: 0 };
}
export const collection = signal<Collection>(loadCollection());
/** いまの人生の実績・称号・目標をコレクションに加える（増えるだけ。消えない） */
export function updateCollection() {
  const s = game?.s; if (!s) return;
  const c = collection.value;
  let changed = false;
  const now = Date.now();
  for (const id of Object.keys(s.achievements ?? {})) if (!c.ach[id]) { c.ach[id] = now; changed = true; }
  for (const id of Object.keys(s.life?.cz?.goalsDone ?? {})) if (!c.goals[id]) { c.goals[id] = now; changed = true; }
  const L = s.life;
  if (L?.dead && !L.flags.collected) {
    L.flags.collected = 1; c.lives++;
    for (const b of L.dead.sum.badges ?? []) c.badges[b] = (c.badges[b] ?? 0) + 1;
    changed = true;
  }
  if (!changed) return;
  collection.value = { ...c };
  try { localStorage.setItem(COLLECTION_KEY, JSON.stringify(c)); } catch { /* noop */ }
}
export function clearLegacy() { legacy.value = []; try { localStorage.removeItem(LEGACY_KEY); } catch { /* noop */ } }

export function setSettings(patch: Partial<Settings>) {
  const prev = settings.value;
  settings.value = { ...prev, ...patch };
  saveSettings(settings.value);
  sfx.setVolume(settings.value.muted ? 0 : settings.value.volume);
  applyMotionClass();
}

export function applyMotionClass() {
  const s = settings.value;
  document.documentElement.classList.toggle('reduce-motion', s.reduceMotion);
  document.documentElement.classList.toggle('no-flash', s.noFlash);
}

export function toggleFavorite(id: string) {
  const f = settings.value.favorites;
  setSettings({ favorites: f.includes(id) ? f.filter((x) => x !== id) : [...f, id] });
}

// ===== 保存 =====
let saveTimer: ReturnType<typeof setInterval> | null = null;
export async function saveNow() { if (tabInactive.value || advancing.peek() || needBirth.peek()) return false; try { updateCollection(); } catch { /* noop */ } return saveGame(game.s); }

// ===== 複数タブ：同じセーブを同時に進めない =====
// 以前は2つのタブがそれぞれ時間を進めて5秒ごとに保存し、後から保存した方が他方の進行（売買・購入など）を上書きしていた。
// 新しく開いたタブが「開始」を知らせると、それまでのタブは直ちに保存して停止し、「このタブで続ける」を表示する。
export const tabInactive = signal(false);
const TAB_ID = Math.random().toString(36).slice(2, 10);
const HB_KEY = 'jinsei.activeTab';
let chan: BroadcastChannel | null = null;
let hbTimer: ReturnType<typeof setInterval> | null = null;
function goInactive() {
  if (tabInactive.value) return;
  try { if (ready.value) saveLocalSync(game.s); } catch { /* noop */ }
  tabInactive.value = true;
  stopAdvance();
  if (saveTimer) clearInterval(saveTimer);
  saveTimer = null;
  if (hbTimer) clearInterval(hbTimer);
  hbTimer = null;
}
async function claimTab() {
  try { chan = new BroadcastChannel('jinsei-tab'); } catch { return; }
  let acked = false;
  chan.onmessage = (ev) => {
    const m = ev.data as { type?: string; id?: string; to?: string } | null;
    if (m?.type === 'hello' && m.id !== TAB_ID) { goInactive(); chan?.postMessage({ type: 'ack', to: m.id }); }
    else if (m?.type === 'ack' && m.to === TAB_ID) acked = true;
  };
  let other = false;
  try { const hb = JSON.parse(localStorage.getItem(HB_KEY) ?? 'null'); other = !!hb && hb.id !== TAB_ID && Date.now() - hb.t < 4000; } catch { /* noop */ }
  chan.postMessage({ type: 'hello', id: TAB_ID });
  // ほかのタブが動いていれば、そのタブが保存し終えるのを待ってから読み込む
  if (other) { const t0 = Date.now(); while (!acked && Date.now() - t0 < 1500) await new Promise((r) => setTimeout(r, 40)); }
  const beat = () => { if (!tabInactive.value) try { localStorage.setItem(HB_KEY, JSON.stringify({ id: TAB_ID, t: Date.now() })); } catch { /* noop */ } };
  beat();
  hbTimer = setInterval(beat, 1500);
}

export async function boot() {
  sfx.setVolume(settings.value.muted ? 0 : settings.value.volume);
  applyMotionClass();
  await claimTab();
  const cloud = await connectCloud();
  cloudRef = cloud;
  // クラウドへの複製はスロット1だけ（ほかのスロットは、この端末のブラウザ内に保存）
  setCloudStore(currentSlot() === 1 ? cloud : null);
  cloudReady.value = !!cloud && currentSlot() === 1;
  const res = await loadGame();
  if (res.state) {
    attach(new Game(res.state));
    if (res.recovered) toast('セーブデータの破損を検出したため、バックアップから復元しました', 'neg', res.error);
  } else {
    attach(new Game(newState('normal')));
    needBirth.value = true;
    if (res.error) toast('セーブデータを読み込めなかったため、新しいゲームを開始しました', 'neg', res.error);
  }
  ready.value = true;
  startLoop();
  saveTimer = setInterval(saveNow, 5000);
  // 閉じる・切り替える瞬間は同期で書き込む（非同期の保存は完了しないことがあるため）
  const flushSync = () => { if (tabInactive.value || needBirth.peek()) return; saveLocalSync(game.s); void saveGame(game.s, true); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushSync(); });
  window.addEventListener('pagehide', flushSync);
  window.addEventListener('beforeunload', () => { if (!tabInactive.value && !needBirth.peek()) saveLocalSync(game.s); });
  window.addEventListener('hashchange', () => { const prev = route.value; route.value = hashToPath(location.hash); onRoute(prev, route.value); });
  game.life?.visit(route.value);
}

// ===== 画面の移動：スクロール位置の保持と、NEWマークの消去 =====
const scrollMemo = new Map<string, number>();
/** 画面を移ったとき：前の画面のスクロール位置を覚え、戻ってきたら復元する（初めての画面は先頭から） */
function onRoute(prev: string, next: string) {
  if (prev === next) return;
  scrollMemo.set(prev, window.scrollY);
  if (scrollMemo.size > 60) scrollMemo.delete(scrollMemo.keys().next().value!);
  const y = scrollMemo.get(next) ?? 0;
  requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
  try { game.life?.visit(next); } catch { /* noop */ }
  navCount++;
}
let navCount = 0;
/** 戻る：履歴があれば1つ前へ。なければ、そのカテゴリーの先頭へ */
export function goBack(fallback: string) {
  // このタブで画面を移ったことがあるときだけ「1つ前」へ（外から直接開いたときは、カテゴリーの先頭へ）
  if (navCount > 0 && history.length > 1) { navCount -= 2; history.back(); } else navigate(fallback);
}

export function navigate(path: string) {
  const h = pathToHash(path);
  const prev = route.value;
  try { if (location.hash.slice(1) !== h) { location.hash = h; return; } } catch { /* noop */ }
  route.value = path;
  onRoute(prev, path);
}

// ===== カジュアルモード =====
export const isCasual = () => !!game?.s?.life?.casual;
/** n 歳分進める（次の誕生日まで＋(n−1)年） */
export function ageUp(n = 1) {
  if (!game.s.life || game.s.life.dead) return;
  const days = daysToBirthday(game.life, n);
  void advanceDays(days, n === 1 ? '1歳' : `${n}歳分`, { soft: true, ff: n > 1 });
}
/** 次のライフステージの始まり（の誕生日）まで */
export function toNextStage(): { age: number; name: string } | null {
  const a = nextStageAge(game.life.age);
  return a === null ? null : { age: a, name: STAGE_NAME[a] ?? `${a}歳` };
}
export function advanceToStage() {
  const n = toNextStage();
  if (n) void advanceDays(daysToBirthday(game.life, n.age - game.life.age), `${n.name}まで`, { soft: true, ff: true });
}
/** 次の重要イベント（試験・入学・出産予定・年金など）まで */
export function advanceToImportant() {
  const m = nextMilestone();
  if (m) void advanceDays(m.days, `「${m.label}」まで`, { soft: true, ff: true });
}

/** 遊び方（モード）を切り替える：いまの人生を保存してから読み込み直す（セーブは別々） */
let cloudRef: Awaited<ReturnType<typeof connectCloud>> | null = null;
export const switching = signal(false);
/**
 * 遊び方（モード）を切り替える。ページを読み込み直さず、その場でセーブを入れ替える（速い）。
 * いまの人生は保存してから切り替える。切り替え先にセーブがなければ出生画面へ
 */
export async function switchMode(m: PlayMode) {
  if (m === currentMode()) return;
  await swapSave(() => setMode(m));
}
/** いまの人生を保存してから、保存先（モード・スロット）を変えて読み込む。ページは読み込み直さない */
async function swapSave(change: () => void) {
  if (switching.value || tabInactive.value) return;
  switching.value = true;
  try {
    stopAdvance();
    if (!needBirth.peek()) { try { saveLocalSync(game.s); await saveGame(game.s, true); } catch { /* noop */ } }
    change();
    setCloudStore(currentSlot() === 1 ? cloudRef : null);
    cloudReady.value = !!cloudRef && currentSlot() === 1;
    haltNote.value = null; rankUp.value = null; bankrupt.value = false;
    const res = await loadGame();
    if (res.state) { attach(new Game(res.state)); needBirth.value = false; }
    else { attach(new Game(newState('normal'))); needBirth.value = true; }
    navigate('/');
    tickRev.value++;
  } catch (e) {
    toast('切り替えられませんでした。ページを読み込み直します', 'neg', String(e));
    tabInactive.value = true; location.reload();
  } finally { switching.value = false; }
}
export { currentMode };

export async function newGame(difficulty: Difficulty, scenario?: string, birth: BirthOpts = {}, seed?: number) {
  stopAdvance();
  haltNote.value = null;
  attach(new Game(newState(difficulty, seed, scenario, birth)));
  rankUp.value = null;
  bankrupt.value = false;
  await saveNow();
  navigate('/');
}

export async function resetSave() {
  await clearSave();
  needBirth.value = true;
}

/** セーブスロットを切り替える（いまの人生を保存してから読み込み直す） */
export async function switchSlot(n: number) {
  if (n === currentSlot()) return;
  await swapSave(() => setSlot(n));
}

export function exportSave(): string { return serialize(game.s); }

export async function importSave(text: string) {
  const st = deserialize(text);
  // モードの違うセーブは読み込まない（カジュアルと本格のセーブを混ぜない）
  const casual = !!st.life?.casual;
  if (casual !== (currentMode() === 'casual')) throw new Error(casual ? 'これはカジュアルモードのセーブです。タイトル画面でカジュアルモードを選んでから読み込んでください' : 'これは本格モードのセーブです。タイトル画面で本格モードを選んでから読み込んでください');
  attach(new Game(st));
  await saveNow();
  toast('セーブデータを読み込みました', 'pos');
}

export const nextRank = () => RANKS[game.s.rankIndex + 1];
export { saveTimer, hasCloud };

// 動作確認用（URLに ?debug を付けた時のみ）
if (typeof location !== 'undefined' && location.search.includes('debug')) { Object.defineProperty(window, '__game', { get: () => game }); Object.defineProperty(window, '__rev', { get: () => rev.value }); }
