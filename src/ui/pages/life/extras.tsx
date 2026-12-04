// 節目の演出・おこづかい帳（未成年の「資産」タブ）・免許・遺言
import { useEffect } from 'preact/hooks';
import { Bike, Car, ChevronRight, FileSignature, Landmark, PiggyBank, Wallet } from 'lucide-preact';
import { FEAT_MAP } from '../../../engine/life/features';
import { cls, yen } from '../../format';
import { celebrate, game, hrefOf, rev, toast } from '../../store';
import { Avatar, man } from './parts';

// ===== 節目の演出（スキップ可） =====
export function Celebrate() {
  const c = celebrate.value;
  useEffect(() => { if (!c) return; const tm = setTimeout(() => (celebrate.value = null), 2300); return () => clearTimeout(tm); }, [c]);
  if (!c) return null;
  const L = game.s.life!;
  return (
    <div class="lf-celebrate" role="status" aria-live="polite" onClick={() => (celebrate.value = null)}>
      <div class="confetti" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 6) * 0.12}s`, background: ['#E07A4F', '#F2B544', '#D9604C', '#4E9A5F', '#C98BB0'][i % 5] }} />)}</div>
      <div class="card">
        <Avatar age={game.life.age} sex={L.sex} seed={L.born * -1 + L.pref} grow student={game.life.isStudent()} job={!!game.career.st.job} />
        <b>{c.title}</b>
        <p>{c.sub}</p>
        <span class="skip">タップで閉じる</span>
      </div>
    </div>
  );
}

// ===== おこづかい帳（株式投資が解放されるまでの「資産」タブ） =====
export function KidMoney() {
  rev.value;
  const g = game, life = g.life, L = g.s.life!;
  const led = (g.s.ledger ?? []).slice(0, 12);
  const dep = life.depositTotal(), fund = g.funds.assets();
  return (
    <div class="lf">
      <div class="page-head"><div><h1>おこづかい帳</h1><p>お小遣いとお年玉の使い道。株式投資は18歳から始められます</p></div></div>
      <section class="lf-money">
        <div><div class="k">現金</div><div class="v">{yen(g.s.cash)}</div></div>
        <div><div class="k">お小遣い（月）</div><div class="v">{life.allowance() ? yen(life.allowance()) : '—'}</div></div>
        <div><div class="k">預金・積立</div><div class="v">{yen(Math.round(dep + fund))}</div></div>
      </section>
      <section class="lf-card">
        <h2><Wallet />お金の出入り</h2>
        {!led.length ? <p class="lf-note">まだ記録はありません。6歳からお小遣いがもらえます（家庭によって金額は違います）。</p> : (
          <ul class="lf-log">{led.map((l) => <li><span class="a">{l.day >= 0 ? `${Math.max(0, life.ageAt(l.day))}歳` : ''}</span><span class={cls('x', l.amount > 0 ? 'pos' : 'neg')}>{l.label}　<b class="num">{l.amount > 0 ? '+' : '−'}{yen(Math.abs(l.amount))}</b></span></li>)}</ul>
        )}
      </section>
      <section class="lf-card">
        <h2><PiggyBank />お金を育てる</h2>
        <div class="lf-rows">
          {[
            { id: 'deposit', icon: Landmark, label: '定期預金', sub: '元本が減らない、いちばん安全な置き場所', route: '/bank' },
            { id: 'funds', icon: PiggyBank, label: '投資信託・積立', sub: '少しずつ積み立てて、時間を味方にする', route: '/funds' },
          ].map((x) => life.unlocked(x.id)
            ? <a class="lf-rowbtn lf-rowlink" href={hrefOf(x.route)}><div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><x.icon size={20} /><div><b>{x.label}</b><div class="d">{x.sub}</div></div></div><ChevronRight /></a>
            : <div class="lf-rowbtn"><div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><x.icon size={20} style={{ opacity: 0.4 }} /><div><b class="sub">{x.label}</b><div class="d">{FEAT_MAP[x.id].cond}で解放</div></div></div></div>)}
        </div>
        <p class="lf-note" style={{ marginTop: 8 }}>過ごし方の「お金の勉強」や、親の方針「金銭教育」で金融リテラシーが育ちます。<a class="link" href={hrefOf('/life/roadmap')}>この先に解放される機能</a></p>
      </section>
    </div>
  );
}

// ===== 免許（活動） =====
export function LicenseSection() {
  rev.value;
  const life = game.life, L = game.s.life!, idx = life.idx();
  const items = [
    { k: 'moped' as const, feat: 'moped', icon: Bike, name: '原付免許', cost: 10_000 },
    { k: 'license' as const, feat: 'carlicense', icon: Car, name: '自動車免許（普通）', cost: 300_000 },
  ].filter((x) => life.unlocked(x.feat) || L.flags[x.k] !== undefined);
  if (!items.length) return null;
  return (
    <section class="lf-card">
      <h2><Car />免許</h2>
      <div class="lf-rows">
        {items.map((x) => { const b = life.licenseBlock(x.k); return (
          <div class="lf-rowbtn"><div><b>{x.name}　<span class="num sub small">{yen(Math.round(x.cost * idx))}</span></b><div class="d">{L.flags[x.k] !== undefined ? `${life.ageAt(L.flags[x.k])}歳で取得` : FEAT_MAP[x.feat].merit}</div></div>
            <button class={cls('btn', L.flags[x.k] !== undefined && 'primary')} disabled={!!b} onClick={() => { const e = life.getLicense(x.k); if (e) toast(e, 'neg'); else toast(`${x.name}を取得しました`, 'pos'); }}>{L.flags[x.k] !== undefined ? '取得済み' : b ?? '取得する'}</button></div>
        ); })}
      </div>
    </section>
  );
}

// ===== 遺言（暮らし・家計） =====
export function WillSection() {
  rev.value;
  const life = game.life, L = game.s.life!;
  if (!life.unlocked('will')) return null;
  const kids = life.children().filter((k) => k.alive);
  const b = life.willBlock();
  return (
    <section class="lf-card">
      <h2><FileSignature />遺言・相続対策</h2>
      {!kids.length ? <p class="lf-note">遺言で財産を残す子どもがいません。子どもがいない場合、財産は配偶者や兄弟姉妹が相続します（世代交代はできません）。</p> : (
        <>
          <p class="lf-note">遺言で1人を指定すると、世代交代のとき、ほかの子どもには法定の取り分の半分（遺留分）だけを渡し、残りを指定した子どもに残します。作成費用は{man(50_000 * life.idx())}（指定を変えるたびにかかります）。</p>
          <div class="lf-rows" style={{ marginTop: 8 }}>
            {kids.map((k) => <div class="lf-rowbtn"><div><b>{k.name}</b><div class="d">{Math.floor((game.day - k.born) / 240)}歳{k.job ? `・${k.job}` : ''}</div></div><button class={cls('btn', L.will === k.id && 'primary')} disabled={L.will === k.id || !!b} onClick={() => { const e = life.makeWill(k.id); if (e) toast(e, 'neg'); }}>{L.will === k.id ? '指定済み' : '指定する'}</button></div>)}
          </div>
          {L.will != null && <button class="btn sm ghost" style={{ marginTop: 8 }} onClick={() => life.makeWill(null)}>遺言を取り消す</button>}
          {b && L.will == null && <p class="lf-hint">{b}</p>}
        </>
      )}
    </section>
  );
}
