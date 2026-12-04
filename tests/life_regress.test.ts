// 人生モードで見つかった不具合の再現テスト（修正前に失敗することを確認してから直す）
import { describe, expect, test } from 'vitest';
import { Game, newState } from '../src/engine/game';
import { SeededRng } from '../src/engine/rng';
import { deserialize, serialize } from '../src/engine/save';

function adult(seed = 9, cash = 300_000_000) {
  const g = new Game(newState('normal', seed, 'standard', { cls: 'mid' }), new SeededRng(seed));
  const L = g.s.life!;
  L.born = g.day - 30 * 240 - 3; L.edu.stage = 'done'; L.edu.final = '高校卒'; L.indep = true; L.home = 'apart'; g.s.cash = cash;
  return g;
}
/** 交際中の相手を用意する（出会いの選択を承諾するまで繰り返す） */
function withPartner(g: Game) {
  const L = g.s.life!;
  L.stats.looks = 90; L.stats.comm = 90;
  for (let i = 0; i < 60 && !g.life.partner(); i++) { (g.life as any).meet('職場'); g.life.choose(0); }
  const p = g.life.partner()!;
  p.love = 95; p.since = g.day - 400;
  return p;
}

describe('持ち家', () => {
  test('持ち家に住んだまま結婚しても落ちない（住まいの一覧に「持ち家」がない不具合）', () => {
    const g = adult(31);
    expect(g.life.buyHouse('house', 1)).toBeNull();
    expect(g.s.life!.home).toBe('own');
    const p = withPartner(g);
    // プロポーズが通るまで試す（断られても関係を戻す）
    for (let i = 0; i < 30 && !g.s.life!.pending; i++) { p.love = 95; g.life.propose(); }
    expect(g.s.life!.pending?.kind).toBe('wedding');
    expect(() => g.life.choose(0)).not.toThrow();
    expect(g.life.spouse()).toBeTruthy();
    expect(g.s.life!.home).toBe('own');
    expect(g.s.life!.log[0].t).toContain('一戸建て');
  });
});

describe('保存と復元', () => {
  test('暗号資産を持っていても、保存して読み込み直すと純資産が1円もずれない', () => {
    const g = adult(32, 50_000_000);
    expect(g.life.buyCoin(7_777_777)).toBeNull();
    g.s.life!.bank!.price = 63_456_789.123; // 高値のときほど、数量の丸めの影響が大きい
    const g2 = new Game(deserialize(serialize(g.s)), new SeededRng(32));
    expect(g2.life.coinValue()).toBe(g.life.coinValue());
    expect(g2.totalAssets()).toBe(g.totalAssets());
  });
});

describe('生涯の記録', () => {
  test('会社の役員報酬も「これまでの最高年収」に入る（会社勤めの給与しか数えていなかった不具合）', () => {
    const g = adult(33, 30_000_000);
    expect(g.life.foundBiz('consult', 10_000_000, false)).toBeNull();
    g.life.bizSalary(700_000);
    for (let i = 0; i < 20 * 8; i++) g.step();
    expect(g.s.life!.sum.maxIncome).toBe(700_000 * 12);
  });
});
