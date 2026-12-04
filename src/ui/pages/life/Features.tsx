// 機能の解放：通知画面・ロードマップ・通知センター・アイコン
import { useState } from 'preact/hooks';
import {
  Award, Baby, Banknote, Bell, Bike, BookOpen, BriefcaseBusiness, Building, Cake, CandlestickChart, Car, CheckCircle2, ChevronRight, Circle, Compass, Dices, FileSignature, Flame,
  GraduationCap, Heart, HeartHandshake, HeartPulse, Home, KeyRound, Landmark, Lock, MessagesSquare, Music, NotebookPen, PenLine, PiggyBank, Receipt, Rocket, School, ScrollText, Shapes,
  ShieldCheck, Sparkles, Store, TrendingUp, Trophy, Unlock, UserRound, Users, Wallet, X,
} from 'lucide-preact';
import { FEATURES, FEAT_CATS, FEAT_MAP, ROAD_STAGES, type FeatDef } from '../../../engine/life/features';
import type { InboxKind } from '../../../engine/life/types';
import { cls } from '../../format';
import { advancing, game, hrefOf, navigate, rev } from '../../store';

const ICONS: Record<string, any> = {
  Award, Baby, Banknote, Bell, Bike, BookOpen, BriefcaseBusiness, Building, Cake, CandlestickChart, Car, Compass, Dices, FileSignature, Flame, GraduationCap, Heart, HeartHandshake, HeartPulse,
  Home, KeyRound, Landmark, MessagesSquare, Music, NotebookPen, PenLine, PiggyBank, Receipt, Rocket, School, ScrollText, Shapes, ShieldCheck, Sparkles, Store, TrendingUp, Trophy, Unlock, UserRound, Users, Wallet,
};
/** 名前で指定したアイコン（機能の定義はエンジン側にあるので、名前で持つ） */
export function Icon({ name, size }: { name: string; size?: number }) {
  const C = ICONS[name] ?? Sparkles;
  return <C size={size} aria-hidden="true" />;
}

/** 新しく解放された機能の通知。複数はまとめて1つの画面に。確認するまで時間は進めない */
export function UnlockModal() {
  rev.value;
  const L = game.s.life;
  const ids = L?.newFeats ?? [];
  if (!ids.length || advancing.value || L?.dead) return null;
  const feats = ids.map((id) => FEAT_MAP[id]).filter(Boolean);
  const go = (f: FeatDef) => { game.life.ackFeatures(); navigate(f.route); game.life.visit(f.route); };
  return (
    <div class="overlay lf-unlock-wrap" style={{ zIndex: 96 }}>
      <div class="modal lf-unlock" role="dialog" aria-modal="true" aria-labelledby="lf-unlock-t">
        <div class="lf-unlock-head">
          <div class="lf-unlock-burst" aria-hidden="true"><Unlock /></div>
          <h2 id="lf-unlock-t">{L!.newFeatTitle ?? '新しい機能が解放されました'}</h2>
          <p class="lf-note">{feats.length}つの機能が使えるようになりました。気になるものから始められます。</p>
        </div>
        <div class="lf-unlock-list">
          {feats.map((f) => (
            <div class="lf-unlock-item">
              <div class={cls('lf-feat-icon', `c-${f.cat}`)}><Icon name={f.icon} /></div>
              <div class="body">
                <b>{f.name}</b>
                <p>{f.desc}</p>
                <p class="merit">メリット：{f.merit}</p>
                <p class="cond">解放の条件：{f.cond}</p>
                <button class="btn primary sm" onClick={() => go(f)}>{f.go}<ChevronRight /></button>
              </div>
            </div>
          ))}
        </div>
        <div class="lf-unlock-foot">
          <button class="btn block" onClick={() => game.life.ackFeatures()}>確認した（あとで使う）</button>
        </div>
      </div>
    </div>
  );
}

/** ホーム：いま使える機能を分類ごとに。解放直後は NEW */
export function FeatureGrid({ order }: { order?: string[] }) {
  rev.value;
  const life = game.life;
  const list = FEATURES.filter((f) => f.id !== 'legacy' && life.unlocked(f.id) && current(f.id));
  const rank = (id: string) => { const i = order?.indexOf(id) ?? -1; return i < 0 ? 99 : i; };
  const cats = FEAT_CATS.filter((c) => list.some((f) => f.cat === c.id)).sort((x, y) => rank(x.id) - rank(y.id));
  if (!list.length) return null;
  return (
    <div class="lf-featgrid">
      {cats.map((c) => (
        <div class="lf-featcat">
          <h3><Icon name={c.icon} size={15} />{c.name}</h3>
          <div class="lf-feats">
            {list.filter((f) => f.cat === c.id).map((f) => (
              <a class="lf-feat" href={hrefOf(f.route)} onClick={() => life.visit(f.route)}>
                <span class={cls('lf-feat-icon sm', `c-${f.cat}`)}><Icon name={f.icon} size={18} /></span>
                <span class="nm">{f.name}</span>
                {life.isNew(f.id) && <span class="lf-new">NEW</span>}
              </a>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** ホーム：解放されたばかりで、まだ使っていない機能 */
/** 学校・子ども向けの機能は、その時期だけホームに出す（ロードマップには残す） */
function current(id: string): boolean {
  const L = game.s.life!, st = L.edu.stage, age = game.life.age;
  switch (id) {
    case 'play': case 'lessons': return age < 18;
    case 'kinder': return st === 'pre';
    case 'elem': return st === 'elem';
    case 'cram': return st === 'elem' || st === 'jhs' || st === 'hs' || st === 'ronin';
    case 'jhs': return st === 'jhs';
    case 'hs': return st === 'hs';
    case 'univ': return st === 'hs' || st === 'univ' || st === 'ronin';
    default: return true;
  }
}

export function NewFeatures() {
  rev.value;
  const life = game.life;
  const list = FEATURES.filter((f) => f.id !== 'legacy' && life.isNew(f.id) && current(f.id));
  if (!list.length) return null;
  return (
    <section class="lf-card lf-newcard">
      <h2><Sparkles />新しく使えるようになった機能</h2>
      <div class="lf-rows">
        {list.slice(0, 4).map((f) => (
          <a class="lf-rowbtn lf-rowlink" href={hrefOf(f.route)} onClick={() => life.visit(f.route)}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 0 }}>
              <span class={cls('lf-feat-icon sm', `c-${f.cat}`)}><Icon name={f.icon} size={18} /></span>
              <div style={{ minWidth: 0 }}><b>{f.name}<span class="lf-new">NEW</span></b><div class="d">{f.desc}</div></div>
            </div>
            <ChevronRight />
          </a>
        ))}
      </div>
      {list.length > 4 && <a class="lf-more-link" href={hrefOf('/life/roadmap')}>ほか{list.length - 4}件をロードマップで見る</a>}
    </section>
  );
}

/** 人生ロードマップ：ステージごとに、解放済み／次に解放／未解放（条件つき） */
export function Roadmap() {
  rev.value;
  const life = game.life, age = life.age;
  const L = game.s.life!;
  const locked = FEATURES.filter((f) => !life.unlocked(f.id));
  const nextAge = Math.min(...locked.filter((f) => f.age >= age).map((f) => f.age), 999);
  const nextIds = new Set(locked.filter((f) => f.age === nextAge || f.age <= age).map((f) => f.id));
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section class="lf-card">
      <h2><Compass />人生ロードマップ</h2>
      <div class="lf-road-legend"><span><CheckCircle2 size={14} />解放済み</span><span class="nx"><Unlock size={14} />次に解放</span><span class="lk"><Lock size={14} />未解放</span></div>
      <ol class="lf-road">
        {ROAD_STAGES.map((s) => {
          const fs = FEATURES.filter((f) => f.stage === s.id);
          const cur = age >= s.from && age <= s.to;
          const past = age > s.to;
          return (
            <li class={cls('lf-road-stage', cur && 'cur', past && 'past')}>
              <div class="lf-road-head"><span class="dot" aria-hidden="true" /><b>{s.name}</b><span class="age">{s.from}{s.to < 100 ? `〜${s.to}歳` : '歳〜'}</span>{cur && <span class="lf-tag gold">いまここ</span>}</div>
              <div class="lf-road-items">
                {fs.map((f) => {
                  const on = life.unlocked(f.id), nx = !on && nextIds.has(f.id);
                  return (
                    <div class={cls('lf-road-item', on ? 'on' : nx ? 'nx' : 'lk')}>
                      <button class="row-btn" onClick={() => setOpen(open === f.id ? null : f.id)} aria-expanded={open === f.id}>
                        <span class={cls('lf-feat-icon xs', on && `c-${f.cat}`)}><Icon name={f.icon} size={14} /></span>
                        <span class="nm">{f.name}</span>
                        {on ? <CheckCircle2 size={15} class="st" /> : nx ? <Unlock size={15} class="st" /> : <Lock size={15} class="st" />}
                      </button>
                      {open === f.id && (
                        <div class="lf-road-detail">
                          <p>{f.desc}</p>
                          <p class="merit">メリット：{f.merit}</p>
                          <p class="cond">{on ? `解放済み（${life.ageAt(L.unlocked![f.id])}歳のとき）` : `解放の条件：${f.cond}`}</p>
                          {on && f.id !== 'legacy' && <button class="btn primary sm" onClick={() => { navigate(f.route); life.visit(f.route); }}>{f.go}<ChevronRight /></button>}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const KIND_NAME: Record<InboxKind, string> = { unlock: '新機能', birthday: '誕生日', school: '学校', job: '仕事', promo: '昇進', cert: '資格', family: '家族', achievement: '実績', news: 'ニュース', money: 'お金', health: '健康', biz: '起業', life: '暮らし' };
const KIND_ICON: Record<InboxKind, string> = { unlock: 'Unlock', birthday: 'Cake', school: 'School', job: 'BriefcaseBusiness', promo: 'TrendingUp', cert: 'Award', family: 'Heart', achievement: 'Trophy', news: 'Landmark', money: 'Wallet', health: 'HeartPulse', biz: 'Rocket', life: 'Home' };
/** 通知センター：未読・種類で絞り込み、関連する画面へ移動 */
export function Inbox() {
  rev.value;
  const life = game.life, L = game.s.life!;
  const [kind, setKind] = useState<InboxKind | 'all' | 'unread'>('all');
  const all = L.inbox ?? [];
  const items = all.filter((x) => kind === 'all' || (kind === 'unread' ? !x.read : x.kind === kind));
  const kinds = (Object.keys(KIND_NAME) as InboxKind[]).filter((k) => all.some((x) => x.kind === k));
  return (
    <div class="lf">
      <div class="page-head"><div><h1>通知センター</h1><p>未読 {life.unread()}件・全{all.length}件</p></div>{life.unread() > 0 && <button class="btn sm" onClick={() => life.readInbox()}>すべて既読にする</button>}</div>
      <div class="lf-chips">
        <button class={cls('lf-chip', kind === 'all' && 'on')} onClick={() => setKind('all')}>すべて</button>
        <button class={cls('lf-chip', kind === 'unread' && 'on')} onClick={() => setKind('unread')}>未読</button>
        {kinds.map((k) => <button class={cls('lf-chip', kind === k && 'on')} onClick={() => setKind(k)}>{KIND_NAME[k]}</button>)}
      </div>
      <section class="lf-card" style={{ padding: 6 }}>
        {!items.length ? <p class="lf-note" style={{ padding: 10 }}>通知はありません。</p> : (
          <ul class="lf-inbox">
            {items.map((x) => (
              <li class={cls(!x.read && 'unread')}>
                <a href={hrefOf(x.route)} onClick={() => { life.readInbox(x.id); life.visit(x.route); }}>
                  <span class={cls('lf-feat-icon xs', `k-${x.kind}`)}><Icon name={KIND_ICON[x.kind]} size={14} /></span>
                  <span class="body"><span class="meta">{KIND_NAME[x.kind]}・{x.age}歳</span><span class="t">{x.t}</span></span>
                  <ChevronRight size={16} class="go" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** 上部バーの通知ボタン（未読件数つき） */
export function BellButton() {
  rev.value;
  const n = game.life?.unread() ?? 0;
  return (
    <a class="lf-bell" href={hrefOf('/inbox')} aria-label={`通知センター（未読${n}件）`}>
      <Bell />{n > 0 && <span class="cnt">{n > 99 ? '99+' : n}</span>}
    </a>
  );
}

export function CloseX({ onClick }: { onClick: () => void }) { return <button class="icon-btn" onClick={onClick} aria-label="閉じる"><X /></button>; }
export { Circle };
