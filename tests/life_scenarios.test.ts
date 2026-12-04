// v0.4 の総合シナリオ：一生を通して、解放・通知・次のイベント・数値の健全性を確かめる
import { describe, expect, test } from 'vitest';
import { Game, newState } from '../src/engine/game';
import { SeededRng } from '../src/engine/rng';
import { FEATURES, ROUTE_FEAT } from '../src/engine/life/features';
import { fastLife } from './life_fast';

/** 状態の中の NaN・Infinity を探す（見つかった場所のパスを返す） */
function badNumbers(o: unknown, path = 's', out: string[] = [], depth = 0): string[] {
  if (depth > 12 || out.length > 20) return out;
  if (typeof o === 'number') { if (!Number.isFinite(o)) out.push(path); return out; }
  if (!o || typeof o !== 'object') return out;
  if (Array.isArray(o)) { o.forEach((v, i) => badNumbers(v, `${path}[${i}]`, out, depth + 1)); return out; }
  for (const [k, v] of Object.entries(o)) badNumbers(v, `${path}.${k}`, out, depth + 1);
  return out;
}

describe('一生を通したシナリオ', () => {
  for (const [seed, cls] of [[101, 'poor'], [102, 'mid'], [103, 'rich']] as const) {
    test(`seed ${seed}（${cls}）：0歳から死亡まで、数値が壊れず、解放と通知が筋道どおり`, () => {
      const order: string[] = [];
      let maxUnread = 0, nextBad = 0, inboxMax = 0;
      const g = fastLife(seed, { cls }, () => -1, 115, (g) => {
        const L = g.s.life!;
        if (L.newFeats?.length) { order.push(...L.newFeats); g.life.ackFeatures(); }
        maxUnread = Math.max(maxUnread, g.life.unread());
        inboxMax = Math.max(inboxMax, L.inbox?.length ?? 0);
        for (const e of g.life.nextEvents()) if (!(e.days >= 0) || !e.route.startsWith('/')) nextBad++;
      });
      const L = g.s.life!;
      expect(L.dead).toBeTruthy();
      expect(badNumbers(g.s)).toEqual([]);
      // 解放は戻らず、死後は「評価・世代交代」も解放
      expect(g.life.unlocked('legacy')).toBe(true);
      expect(new Set(order).size).toBe(order.length);
      // 学校の機能は年齢順（小学校 → 中学 → 高校）
      const at = (id: string) => L.unlocked?.[id] ?? Infinity;
      expect(at('elem')).toBeLessThan(at('jhs'));
      expect(at('jhs')).toBeLessThan(at('hs'));
      expect(at('stocks')).toBeGreaterThan(at('hs'));
      // 通知センターは上限（200件）を超えない
      expect(inboxMax).toBeLessThanOrEqual(200);
      expect(maxUnread).toBeLessThanOrEqual(200);
      expect(nextBad).toBe(0);
    }, 180_000);
  }

  test('すべての機能に移動先の画面があり、画面の制限表（ROUTE_FEAT）は実在する機能だけを指す', () => {
    const ids = new Set(FEATURES.map((f) => f.id));
    for (const f of FEATURES) { expect(f.route.startsWith('/')).toBe(true); expect(f.go.length).toBeGreaterThan(0); expect(f.cond.length).toBeGreaterThan(0); }
    for (const id of Object.values(ROUTE_FEAT)) expect(ids.has(id)).toBe(true);
  });

  test('未解放のうちは免許・遺言を取れない（画面を経由しない呼び出しでも止まる）', () => {
    const g = new Game(newState('normal', 7, 'standard', { cls: 'mid' }), new SeededRng(7));
    const cash = g.s.cash;
    expect(g.life.getLicense('moped')).toBeTruthy();
    expect(g.life.getLicense('license')).toBeTruthy();
    expect(g.life.makeWill(null)).toBeTruthy();
    expect(g.s.cash).toBe(cash);
  });

  test('16歳で原付、18歳で自動車免許が取れ、費用は取引履歴と一致する', () => {
    const g = new Game(newState('normal', 8, 'standard', { cls: 'rich' }), new SeededRng(8));
    const L = g.s.life!;
    L.born = g.day - 18 * 240; L.edu.stage = 'hs'; L.edu.grade = 3; g.s.cash = 1_000_000;
    g.life.checkFeatures(true);
    const before = g.s.cash, ledN = (g.s.ledger ?? []).length;
    expect(g.life.getLicense('moped')).toBeNull();
    expect(g.life.getLicense('license')).toBeNull();
    expect(L.flags.moped).toBeDefined();
    expect(L.flags.license).toBeDefined();
    const spent = before - g.s.cash;
    const lg = g.s.ledger ?? [];
    const led = lg.slice(0, lg.length - ledN).reduce((a, x) => a + x.amount, 0);
    expect(spent).toBeGreaterThan(0);
    expect(-led).toBe(spent);
    // 2回目は取れない（費用も取られない）
    expect(g.life.getLicense('license')).toBeTruthy();
  });
});
