// 人生モードのランダム操作による整合性テスト（共通ウォレット・NaN・不変条件・保存復元）
// 人生と仕事の日次処理だけを回す高速版（市場は止める）と、本体の step を回す短い版の2つ。
// 失敗時はシードと直近の操作を表示する。
import { describe, expect, test } from 'vitest';
import { Game, newState } from '../src/engine/game';
import { SeededRng } from '../src/engine/rng';
import { deserialize, serialize } from '../src/engine/save';
import { BIZ_TYPES, FOCUS, HOUSES, LEISURE, MEET_WAYS } from '../src/engine/life/data';
import { JOB_MAP } from '../src/engine/career/jobs';
import { findBadNumbers, rngOf } from './random_player';

type Ctx = { g: Game; r: () => number; log: string[] };
const pick = <T,>(r: () => number, a: T[]) => a[Math.floor(r() * a.length)];

/** 人生の操作をランダムに1つ行う（エラーを返す操作は無視する） */
function act({ g, r, log }: Ctx) {
  const life = g.life, L = g.s.life!;
  const k = Math.floor(r() * 16);
  const rec = (s: string) => { log.push(`${life.age}歳 ${s}`); if (log.length > 60) log.shift(); };
  switch (k) {
    case 0: { const f = pick(r, life.focusOptions()); if (f) { life.setFocus(f.id); rec(`focus ${f.id}`); } break; }
    case 1: { const l = pick(r, LEISURE); rec(`leisure ${l.id} ${life.doLeisure(l.id) ?? 'ok'}`); break; }
    case 2: { const w = pick(r, MEET_WAYS); rec(`seek ${w.id} ${life.seekPartner(w.id) ?? 'ok'}`); break; }
    case 3: rec(`date ${life.date() ?? 'ok'}`); if (life.partner() && !life.proposeBlock()) rec(`propose ${life.propose() ?? 'ok'}`); break;
    case 4: if (life.spouse()) { life.setWantKid(r() < 0.7); rec('wantKid'); } break;
    case 5: { const amt = Math.floor(r() * 3e6); rec(`deposit ${amt} ${life.deposit(amt, pick(r, [1, 3, 5, 10])) ?? 'ok'}`); break; }
    case 6: { const dep = life.bank().dep[0]; if (dep) rec(`withdraw ${life.withdrawDeposit(dep.id) ?? 'ok'}`); break; }
    case 7: { if (r() < 0.5) rec(`coin+ ${life.buyCoin(Math.floor(r() * 1e6)) ?? 'ok'}`); else rec(`coin- ${life.sellCoin(r()) ?? 'ok'}`); break; }
    case 8: { if (!L.biz && r() < 0.15) { const t = pick(r, BIZ_TYPES); rec(`found ${t.id} ${life.foundBiz(t.id, Math.ceil(t.capital * life.idx() * (1 + r())), t.side && r() < 0.6) ?? 'ok'}`); } else if (L.biz) { const x = r(); rec(x < 0.4 ? `hire ${life.bizHire(r() < 0.7 ? 1 : -1) ?? 'ok'}` : x < 0.6 ? (life.bizSalary(Math.floor(r() * 6) * 100_000), 'salary') : x < 0.75 ? `inject ${life.bizInject(Math.floor(r() * 2e6)) ?? 'ok'}` : x < 0.9 ? `div ${life.bizDividend(Math.floor(Math.max(0, L.biz.cash) * 0.3)) ?? 'ok'}` : x < 0.95 ? `stake ${life.bizSellStake(0.05) ?? 'ok'}` : `close ${life.bizClose() ?? 'ok'}`); } break; }
    case 9: { if (!L.own) { const h = pick(r, HOUSES); rec(`buyHouse ${h.id} ${life.buyHouse(h.id, pick(r, [0.1, 0.2, 0.5, 1])) ?? 'ok'}`); } else if (r() < 0.3) rec(`prepay ${life.prepay(Math.floor(r() * 3e6)) ?? 'ok'}`); else if (r() < 0.1) rec(`sellHouse ${life.sellHouse() ?? 'ok'}`); break; }
    case 10: { const h = pick(r, ['apart', 'mansion', 'family', 'parents', 'senior', 'dorm']); rec(`home ${h} ${life.setHome(h) ?? 'ok'}`); break; }
    case 11: life.setStd(pick(r, ['frugal', 'normal', 'comfy', 'lux'])); rec('std'); break;
    case 12: { const c = g.career; if (!c.st.job && life.age >= 15) { const l = pick(r, c.st.listings.filter((x) => c.check(JOB_MAP[x.job], x).blocks.length === 0)); if (l) rec(`apply ${c.apply(l.id).error ?? 'ok'}`); } for (const a of c.st.apps) if (a.stage === 'offer') rec(`accept ${c.accept(a.id).error ?? 'ok'}`); break; }
    case 13: { const ks = life.children(); const kid = pick(r, ks); if (kid) { life.setKid(kid.id, { cram: r() < 0.5, lesson: r() < 0.5 }); rec('kid'); } break; }
    case 14: if (life.age >= 6) { rec(`cram ${life.setCram(r() < 0.5) ?? 'ok'}`); const l = pick(r, ['swim', 'piano', 'english']); rec(`lesson ${life.toggleLesson(l) ?? 'ok'}`); } break;
    case 15: if (r() < 0.05 && life.spouse()) { life.askDivorce(); rec('askDivorce'); } else if (r() < 0.1) { const pr = Math.floor(r() * 47); rec(`move ${life.movePref(pr) ?? 'ok'}`); } break;
  }
}

function check(g: Game, fail: (m: string) => void) {
  const L = g.s.life!, life = g.life;
  if (g.s.cash < -1e-6) fail(`現金が負 ${g.s.cash}`);
  const bad = findBadNumbers(g.s.life);
  if (bad.length) fail(`NaN/Infinity: ${bad.join(', ')}`);
  for (const [k, v] of Object.entries(L.stats)) if (!(v >= 0 && v <= 100)) fail(`能力 ${k}=${v}`);
  if (L.debt < -1e-6) fail(`借入が負 ${L.debt}`);
  if (L.edu.loan < -1e-6) fail(`奨学金が負 ${L.edu.loan}`);
  if (L.own && (L.own.loan < -1e-6 || L.own.left < 0)) fail(`住宅ローンが不正 ${L.own.loan}/${L.own.left}`);
  if (L.people.filter((p) => p.rel === 'spouse' && p.alive).length > 1) fail('配偶者が2人');
  if (life.partner() && life.spouse()) fail('恋人と配偶者が同時にいる');
  if (g.career.st.job && life.age < 15) fail(`15歳未満で就労 ${life.age}`);
  if (L.biz && (L.biz.share <= 0 || L.biz.share > 1 || L.biz.emp < 0)) fail(`会社の状態が不正 ${JSON.stringify({ share: L.biz.share, emp: L.biz.emp })}`);
  if (!Number.isFinite(g.totalAssets())) fail('純資産が有限でない');
  if (L.pending && L.pending.opts.every((o) => o.disabled)) fail(`選べる選択肢がない：${L.pending.title}`);
  const ids = L.people.map((p) => p.id);
  if (new Set(ids).size !== ids.length) fail('人物の id が重複');
}

describe('人生モードのランダム操作：資金と状態の整合性（高速版）', () => {
  for (const seed of [101, 202, 303, 404]) {
    test(`seed ${seed}：0歳から最後まで`, () => {
      const r = rngOf(seed);
      const g = new Game(newState('normal', seed, 'standard', {}), new SeededRng(seed));
      const ctx: Ctx = { g, r, log: [] };
      const problems: string[] = [];
      const fail = (m: string) => { if (problems.length < 12) problems.push(`${g.life.age}歳(day ${g.day}): ${m}`); };
      let lastId = g.s.nextId, cash0 = g.s.cash, guard = 0;
      while (!g.s.life!.dead && guard++ < 118 * 240) {
        if (r() < 0.12) { try { act(ctx); } catch (e) { fail(`操作で例外: ${ctx.log[ctx.log.length - 1] ?? '?'} ${(e as Error).stack?.split('\n').slice(0, 3).join(' | ')}`); } }
        g.s.tick += 8;
        try { g.career.stepDay(g.day); g.life.stepDay(g.day); } catch (e) { fail(`日次処理で例外: ${(e as Error).stack?.split('\n').slice(0, 4).join(' | ')}`); break; }
        let n = 0;
        while (g.s.life!.pending && n++ < 20) { const p = g.s.life!.pending; const ok = p.opts.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0); if (!ok.length) break; g.life.choose(pick(r, ok)); }
        g.s.life!.halt = null;
        const fresh = (g.s.ledger ?? []).filter((e) => e.id >= lastId);
        const sum = fresh.reduce((a, e) => a + e.amount, 0);
        const dc = g.s.cash - cash0;
        if (Math.abs(dc - sum) > fresh.length * 0.5 + 1) fail(`現金の変化 ${Math.round(dc)} ≠ 取引履歴の合計 ${sum}（${fresh.length}件）`);
        lastId = g.s.nextId; cash0 = g.s.cash;
        if (g.day % 20 === 0) check(g, fail);
        if (problems.length >= 6) break;
      }
      if (problems.length) throw new Error(`seed ${seed}\n${problems.join('\n')}\n直近の操作:\n${ctx.log.slice(-25).join('\n')}`);
      expect(g.s.life!.dead).toBeTruthy();
    }, 300_000);
  }
});

describe('人生モード：本体の step で10年（市場・ファンド・配当も動く）', () => {
  test('現金の変化＝取引履歴、保存と復元で同じ状態', () => {
    const seed = 505, r = rngOf(seed);
    let g = new Game(newState('normal', seed, 'standard', { cls: 'well' }), new SeededRng(seed));
    g.s.life!.born = g.day - 24 * 240 - 7; g.s.life!.edu.stage = 'done'; g.s.life!.edu.final = '高校卒'; g.s.life!.indep = true; g.s.life!.home = 'apart';
    g.s.cash = 20_000_000;
    const ctx: Ctx = { g, r, log: [] };
    const problems: string[] = [];
    const fail = (m: string) => { if (problems.length < 12) problems.push(`${g.life.age}歳(day ${g.day}): ${m}`); };
    let lastId = g.s.nextId, cash0 = g.s.cash + g.s.reservedCash;
    for (let d = 0; d < 240 * 10 && !g.s.life!.dead; d++) {
      if (r() < 0.2) act(ctx);
      if (r() < 0.05) { const f = g.funds; const def = (f as any).defs?.[0]; void def; }
      for (let t = 0; t < 8; t++) g.step();
      let n = 0;
      while (g.s.life!.pending && n++ < 20) { const p = g.s.life!.pending; const ok = p.opts.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0); if (!ok.length) break; g.life.choose(pick(r, ok)); }
      g.s.life!.halt = null;
      if (!g.s.pendingCasino.length) {
        const fresh = (g.s.ledger ?? []).filter((e) => e.id >= lastId);
        const sum = fresh.reduce((a, e) => a + e.amount, 0);
        const dc = g.s.cash + g.s.reservedCash - cash0;
        if (Math.abs(dc - sum) > fresh.length * 0.5 + 1) fail(`現金の変化 ${Math.round(dc)} ≠ 取引履歴の合計 ${sum}（${fresh.length}件）`);
        lastId = g.s.nextId; cash0 = g.s.cash + g.s.reservedCash;
      }
      if (d % 20 === 0) check(g, fail);
      if (d % 600 === 599) {
        const s1 = serialize(g.s), g2 = new Game(deserialize(s1), new SeededRng(seed));
        if (Math.abs(g2.totalAssets() - g.totalAssets()) > 10) fail(`復元で純資産がずれる ${g2.totalAssets()} vs ${g.totalAssets()}`);
        if (g2.life.age !== g.life.age) fail('復元で年齢がずれる');
        g = g2; ctx.g = g; lastId = g.s.nextId; cash0 = g.s.cash + g.s.reservedCash;
      }
      if (problems.length >= 6) break;
    }
    if (problems.length) throw new Error(`${problems.join('\n')}\n直近の操作:\n${ctx.log.slice(-25).join('\n')}`);
  }, 600_000);
});
