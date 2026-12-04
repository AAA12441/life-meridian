// 機能の解放・通知・通知センター・エンジン側の利用制限
import { describe, expect, test } from 'vitest';
import { Game, newState } from '../src/engine/game';
import { SeededRng } from '../src/engine/rng';
import { deserialize, serialize } from '../src/engine/save';
import { FEATURES, FEAT_MAP } from '../src/engine/life/features';
import { fastLife } from './life_fast';

const fresh = (seed = 41, cls: any = 'mid') => new Game(newState('normal', seed, 'standard', { cls }), new SeededRng(seed));

describe('機能の解放', () => {
  test('0歳では家族・基本ステータス・年表だけ。株式・カジノ・起業は未解放', () => {
    const g = fresh();
    const on = FEATURES.filter((f) => g.life.unlocked(f.id)).map((f) => f.id).sort();
    expect(on).toEqual(['family', 'status', 'timeline']);
    for (const r of ['/market', '/casino', '/biz', '/funds', '/estate', '/career', '/learn', '/bank', '/advisor']) expect(g.life.lock(r)).toBeTruthy();
    expect(g.s.life!.newFeats).toEqual([]); // 生まれたときの機能は通知しない
  });

  test('0歳から最後まで一括で進めても、年齢の機能はすべて決まった年齢で解放され、通知は1回ずつ', () => {
    const seen: Record<string, number> = {};
    const notified: string[] = [];
    const g = fastLife(42, { cls: 'mid' }, () => 0, 90, (g) => {
      const L = g.s.life!;
      for (const id of L.newFeats ?? []) { notified.push(id); }
      if (L.newFeats?.length) g.life.ackFeatures();
      for (const [id, d] of Object.entries(L.unlocked ?? {})) if (seen[id] === undefined) seen[id] = d;
    });
    void g;
    // 同じ機能の通知は1回まで
    expect(new Set(notified).size).toBe(notified.length);
    // 年齢だけが条件の機能は、その年齢に達した最初の日に解放される
    const born = g.s.life!.born;
    for (const id of ['play', 'lessons', 'friends', 'leisure', 'learn', 'deposit', 'funds', 'moped', 'stocks', 'nisa', 'advisor', 'marriage', 'carlicense', 'gamble', 'will']) {
      const f = FEAT_MAP[id];
      if (seen[id] === undefined) continue; // その年齢まで生きなかった
      expect(Math.floor((seen[id] - born) / 240)).toBe(f.age);
    }
    expect(seen.stocks).toBeDefined();
    expect(seen.elem).toBeDefined();
  }, 120_000);

  test('解放済みの機能は、条件を満たさなくなっても戻らない（例：資金が減っても起業は残る）', () => {
    const g = fresh(43);
    const L = g.s.life!;
    L.born = g.day - 25 * 240; L.edu.stage = 'done'; L.indep = true; g.s.cash = 600_000;
    expect(g.life.featBlock('biz')).toBeNull();
    g.s.cash = 0;
    g.life.checkFeatures();
    expect(g.life.featBlock('biz')).toBeNull();
    expect(g.life.lock('/biz')).toBeNull();
  });

  test('セーブ・ロード後も解放状態・NEWマーク・通知センターが残る', () => {
    const g = fastLife(44, { cls: 'mid' }, () => 0, 19);
    const L = g.s.life!;
    g.life.visit('/market');
    const g2 = new Game(deserialize(serialize(g.s)), new SeededRng(1));
    expect(g2.s.life!.unlocked).toEqual(L.unlocked);
    expect(g2.s.life!.featSeen).toEqual(L.featSeen);
    expect(g2.s.life!.inbox!.length).toBe(L.inbox!.length);
    expect(g2.life.isNew('stocks')).toBe(false);
    expect(g2.life.unread()).toBe(g.life.unread());
  }, 60_000);

  test('旧セーブ（機能解放の前）を読み込むと、いま使える機能が通知なしで解放済みになる', () => {
    const g = fastLife(45, { cls: 'mid' }, () => 0, 25);
    const L: any = g.s.life;
    delete L.unlocked; delete L.featSeen; delete L.newFeats; delete L.inbox;
    const g2 = new Game(deserialize(serialize(g.s)), new SeededRng(1));
    expect(g2.life.unlocked('stocks')).toBe(true);
    expect(g2.s.life!.newFeats).toEqual([]);
  }, 60_000);

  test('18歳の誕生日には、まとめて1つの通知になる（見出しは「18歳になりました！…」）', () => {
    const g = fresh(46);
    const L = g.s.life!;
    L.born = g.day - 18 * 240 + 3; L.edu.stage = 'hs'; L.edu.grade = 3; g.life.checkFeatures(true); g.life.ackFeatures();
    for (let i = 0; i < 3 * 8; i++) g.step();
    expect(g.life.age).toBe(18);
    expect(L.newFeats).toEqual(expect.arrayContaining(['stocks', 'nisa', 'advisor', 'marriage', 'carlicense']));
    expect(L.newFeatTitle).toBe('18歳になりました！新しい人生の選択肢が解放されました');
    expect(L.inbox!.filter((x) => x.kind === 'unlock').length).toBe(L.newFeats!.length);
  });
});

describe('エンジン側の利用制限（画面を通らなくても使えない）', () => {
  test('未成年は株・国債・金・IPO・不動産・アドバイザー契約・カジノ・宝くじ・競馬・投資信託を使えない', () => {
    const g = fresh(47);
    g.s.cash = 10_000_000;
    g.s.life!.born = g.day - 10 * 240;
    const c = g.s.companies.find((x) => x.status === 'listed')!;
    expect(g.marketOrder(c.id, 'buy', 1).ok).toBe(false);
    expect(g.placeOrder(c.id, 'buy', 'limit', 1, c.price).ok).toBe(false);
    expect(g.buyGold(1).ok).toBe(false);
    expect(g.buyBond('fixed3' as any, 10_000).ok).toBe(false);
    expect(g.casinoDebit(100)).toBe(false);
    expect(g.funds.buy(Object.keys(g.funds.st.funds)[0], 10_000).ok).toBe(false);
    expect(g.estate.buy(g.estate.st.market[0].id).ok).toBe(false);
    expect(g.advisor.hire('basic' as any).ok).toBe(false);
    expect((g.lottery.buyScratch(1) as any).ok).toBe(false);
    expect(g.racing.buy([]).ok).toBe(false);
    expect(g.s.cash).toBe(10_000_000);
  });
  test('売る側は止めない（未成年で親の株を相続しても売れる）', () => {
    const g = fresh(48);
    g.s.life!.born = g.day - 30 * 240; g.s.cash = 10_000_000; g.life.checkFeatures(true);
    const c = g.s.companies.find((x) => x.status === 'listed' && x.price < 50_000)!;
    expect(g.marketOrder(c.id, 'buy', 10).ok).toBe(true);
    g.s.life!.born = g.day - 10 * 240; g.s.life!.unlocked = {}; g.life.checkFeatures(true);
    expect(g.marketOrder(c.id, 'buy', 1).ok).toBe(false);
    (g as any).guards?.clear?.();
    expect(g.marketOrder(c.id, 'sell', 10).ok).toBe(true);
  });
});

describe('通知センター・次のイベント', () => {
  test('進学・誕生日・解放が記録され、既読にできる。関連画面のルートを持つ', () => {
    const g = fastLife(49, { cls: 'mid' }, () => 0, 13);
    const box = g.s.life!.inbox!;
    expect(box.some((x) => x.kind === 'birthday')).toBe(true);
    expect(box.some((x) => x.kind === 'school' && x.t.includes('入学'))).toBe(true);
    expect(box.some((x) => x.kind === 'unlock')).toBe(true);
    for (const x of box) expect(x.route.startsWith('/')).toBe(true);
    expect(g.life.unread()).toBeGreaterThan(0);
    g.life.readInbox(box[0].id);
    expect(box[0].read).toBe(true);
    g.life.readInbox();
    expect(g.life.unread()).toBe(0);
  }, 60_000);
  test('次の重要イベントは近い順で、誕生日を含む', () => {
    const g = fastLife(50, { cls: 'mid' }, () => 0, 5);
    const ev = g.life.nextEvents();
    expect(ev.length).toBeGreaterThan(0);
    expect(ev.some((e) => e.label.includes('誕生日'))).toBe(true);
    for (let i = 1; i < ev.length; i++) expect(ev[i].days).toBeGreaterThanOrEqual(ev[i - 1].days);
  }, 60_000);
});

describe('遺言', () => {
  test('遺言で指定した子どもは、ほかの子どもより多く相続する', () => {
    const shares: number[] = [];
    for (const pickWilled of [true, false]) {
      const g = fresh(51);
      const L = g.s.life!; L.born = g.day - 70 * 240; L.edu.stage = 'done'; L.indep = true; L.home = 'apart'; g.s.cash = 100_000_000; g.life.checkFeatures(true);
      for (const n of ['a', 'b', 'c']) { const k = (g.life as any).mkPerson('child', 'm', 30, L.surname); k.kid = { acad: 50, intel: 50, sport: 50, comm: 50, health: 80, happy: 60, stage: 'work', school: '', priv: false, cram: false, lesson: false, support: 1, final: '大学卒' }; k.name = `${L.surname} ${n}`; L.people.push(k); }
      const kids = g.life.children();
      expect(g.life.makeWill(kids[0].id)).toBeNull();
      (g.life as any).die(g.day, '病気');
      expect(g.life.succeed(pickWilled ? kids[0].id : kids[1].id)).toBeNull();
      shares.push(g.s.cash);
    }
    expect(shares[0]).toBeGreaterThan(shares[1] * 2);
  });
});
