// ホーム：年齢とライフステージで中身が変わるダッシュボード
import { GOAL_MAP } from '../../../engine/life/casual';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ChevronDown, ChevronRight, HeartPulse, ScrollText, Sparkles, Users, Wallet } from 'lucide-preact';
import { gameDate } from '../../../engine/calendar';
import { JOB_MAP, ladderOf } from '../../../engine/career/jobs';
import { CLASS_MAP, FOCUS_MAP, LESSON_MAP, POLICY_NAME, PREFS } from '../../../engine/life/data';
import { CountUp } from '../../components/common';
import { cls, shortYen, yen } from '../../format';
import { game, hrefOf, legacy, navigate, needBirth, rev } from '../../store';
import { Avatar, Bar, TimeControls, man } from './parts';
import { Heirs } from './Relations';
import { FeatureGrid, Icon, NewFeatures } from './Features';
import type { FeatCat } from '../../../engine/life/features';

/** いまの自分：名前・年齢・ステージ・学校や勤務先・日付 */
function Hero() {
  rev.value;
  const L = game.s.life!, life = game.life, age = life.age;
  const gd = gameDate(game.day);
  const prev = useRef(age);
  const [grow, setGrow] = useState(false);
  useEffect(() => { if (prev.current !== age) { prev.current = age; setGrow(true); const t = setTimeout(() => setGrow(false), 700); return () => clearTimeout(t); } }, [age]);
  const bd = life.birthday();
  const c = game.career.st;
  const job = c.job, jd = job ? JOB_MAP[job.job] : null;
  const where = life.isStudent() || L.edu.stage === 'pre' ? life.schoolLabel() : job ? job.name : L.biz ? L.biz.name : '';
  const role = job && jd ? `${jd.name}・${ladderOf(jd)[job.rank]?.name ?? ''}` : L.biz ? '代表取締役' : '';
  return (
    <section class="lf-card lf-hero">
      <Avatar age={age} sex={L.sex} seed={L.born * -1 + L.pref} grow={grow} student={life.isStudent()} job={!!job} />
      <div style={{ minWidth: 0 }}>
        <div class="lf-name">{life.name}{L.gen > 1 && <span class="lf-gen">{L.gen}代目</span>}</div>
        <div><span class="lf-age">{age}<small>歳</small></span><span class="lf-stage">{life.stage().name}</span></div>
        {where && <div class="lf-occ">{where}</div>}
        {role && <div class="lf-role">{role}</div>}
        {!where && !role && <div class="lf-occ">{life.occupation()}</div>}
        <div class="lf-date">{gd.year}年目 {gd.month}月{gd.dom}日・{PREFS[L.live][0]}・誕生日 {bd.month}月{bd.dom}日</div>
      </div>
    </section>
  );
}

/** お金：現金・純資産・月収（年齢で出す項目を変える） */
function Money() {
  rev.value;
  const g = game, life = g.life, L = g.s.life!, inc = life.monthlyIncome();
  if (life.age < 6) return null;
  const net = g.totalAssets();
  const annual = g.career.st.job ? g.career.monthlyPay() * 12 : L.biz ? L.biz.salary * 12 : L.pensionOn ? life.pensionMonthly() * 12 : 0;
  return (
    <section class={cls('lf-money', annual > 0 && 'four')} aria-label="お金">
      <div><div class="k">現金</div><div class="v" title={yen(g.s.cash)}><CountUp value={g.s.cash} format={(v) => shortYen(v)} /></div></div>
      <div><div class="k">純資産</div><div class={cls('v', net < 0 && 'down')} title={yen(net)}><CountUp value={net} format={(v) => shortYen(v)} /></div></div>
      <div><div class="k">{inc.label}</div><div class="v" title={yen(inc.amount)}>{inc.amount ? shortYen(inc.amount) : '—'}</div></div>
      {annual > 0 && <div><div class="k">年収（目安）</div><div class="v" title={yen(annual)}>{shortYen(annual)}</div></div>}
    </section>
  );
}

function Condition() {
  rev.value;
  const s = game.s.life!.stats;
  return (
    <section class="lf-card">
      <h2><HeartPulse />体と心<a class="lf-more" href={hrefOf('/life')}>能力を見る<ChevronRight /></a></h2>
      <div class="lf-bars">
        <Bar label="健康" value={s.health} kind={s.health >= 60 ? 'good' : s.health < 35 ? 'bad' : undefined} />
        <Bar label="幸福度" value={s.happy} kind="gold" />
        <Bar label="ストレス" value={s.stress} kind={s.stress >= 60 ? 'bad' : undefined} />
      </div>
    </section>
  );
}

/** 次の重要イベント */
function NextEvents() {
  rev.value;
  const ev = game.life.nextEvents();
  if (!ev.length) return null;
  const when = (d: number) => (d <= 0 ? '今日' : d < 20 ? `あと${d}日` : d < 240 ? `あと${Math.round(d / 20)}か月` : `あと${Math.floor(d / 240)}年${Math.round((d % 240) / 20) ? `${Math.round((d % 240) / 20)}か月` : ''}`);
  return (
    <section class="lf-card">
      <h2><Sparkles />次の重要イベント</h2>
      <ul class="lf-next">
        {ev.map((e) => <li><a href={hrefOf(e.route)}><span class="ic"><Icon name={e.icon} size={16} /></span><span class="t">{e.label}</span><span class="w">{when(e.days)}</span></a></li>)}
      </ul>
    </section>
  );
}

/** 過ごし方（3歳から）。小さいうちはホームの中心 */
function Focus() {
  rev.value;
  const life = game.life, L = game.s.life!;
  const opts = life.focusOptions();
  if (life.age < 3) return (
    <section class="lf-card"><h2><Sparkles />すくすく成長中</h2><p class="lf-note">よく眠り、よく泣き、家族に見守られて育っています。3歳になると、毎月の過ごし方を選べるようになります。</p></section>
  );
  const cur = FOCUS_MAP[L.focus];
  return (
    <section class="lf-card">
      <h2><Sparkles />毎月の過ごし方</h2>
      <div class="lf-chips">{opts.map((f) => <button class={cls('lf-chip', L.focus === f.id && 'on')} onClick={() => life.setFocus(f.id)} aria-pressed={L.focus === f.id}>{f.name}</button>)}</div>
      {cur && <p class="lf-hint">{cur.desc}。月末に、選んだ過ごし方に応じて能力が伸びます。</p>}
    </section>
  );
}

/** 学生：学校生活のまとめ */
function SchoolLife() {
  rev.value;
  const life = game.life, L = game.s.life!, e = L.edu;
  if (!['pre', 'elem', 'jhs', 'hs', 'univ', 'ronin'].includes(e.stage)) return null;
  const last = e.tests[e.tests.length - 1];
  return (
    <section class="lf-card">
      <h2><Icon name="School" />学校生活<a class="lf-more" href={hrefOf('/life/school')}>くわしく<ChevronRight /></a></h2>
      <dl class="lf-dl">
        <dt>学校</dt><dd>{life.schoolLabel()}</dd>
        {life.age >= 6 && <><dt>偏差値の目安</dt><dd class="num">{life.hensachi().toFixed(1)}{last ? `（直近のテスト ${last.dev}）` : ''}</dd></>}
        {(e.stage === 'jhs' || e.stage === 'hs') && <><dt>部活動</dt><dd>{({ none: '帰宅部', sports: '運動部', culture: '文化部', science: '科学・情報系', council: '生徒会' } as Record<string, string>)[e.club] ?? e.club}</dd></>}
        {e.lessons.length > 0 && <><dt>習い事</dt><dd>{e.lessons.map((l) => LESSON_MAP[l].name).join('・')}</dd></>}
        {e.cram && <><dt>塾</dt><dd>通っている</dd></>}
        <dt>友人</dt><dd>{life.friends().length}人</dd>
      </dl>
    </section>
  );
}

/** 社会人：仕事と家計のまとめ */
function WorkAndMoney() {
  rev.value;
  const g = game, life = g.life, L = g.s.life!, c = g.career;
  if (!L.indep) return null;
  const lc = life.livingCost();
  const pay = c.st.job ? c.st.pay.find((p) => p.kind === 'salary')?.net ?? 0 : 0;
  const sp = life.spouse();
  const spPay = sp ? Math.round(sp.income / 12 * 0.78 * life.idx()) : 0;
  const pension = L.pensionOn ? life.pensionMonthly() : 0;
  const biz = L.biz ? Math.round(L.biz.salary * 0.8) : 0;
  const inc = pay + spPay + pension + biz;
  const loan = L.own?.pay ?? 0;
  const bal = inc - lc.total - loan;
  const invest = g.stockValue() + g.funds.assets() + g.bondValue() + g.goldValue();
  return (
    <section class="lf-card">
      <h2><Wallet />{life.age >= 65 ? '老後の暮らし' : '仕事と家計'}<a class="lf-more" href={hrefOf('/life/living')}>家計を見る<ChevronRight /></a></h2>
      <dl class="lf-dl">
        {c.st.job && <><dt>勤務先</dt><dd>{c.st.job.name}（{JOB_MAP[c.st.job.job].name}）</dd></>}
        {!c.st.job && !L.biz && !L.pensionOn && life.age < 65 && <><dt>仕事</dt><dd><a class="link" href={hrefOf('/career/jobs')}>求人を探す</a></dd></>}
        <dt>毎月の手取り（世帯）</dt><dd class="num">{inc ? yen(inc) : '—'}</dd>
        <dt>毎月の支出（家賃・ローン込み）</dt><dd class="num">{yen(lc.total + loan)}</dd>
        <dt>毎月の収支</dt><dd class={cls('num', bal >= 0 ? 'up' : 'down')}>{inc ? `${bal >= 0 ? '+' : '−'}${yen(Math.abs(bal))}` : '—'}</dd>
        {invest > 0 && <><dt>投資の評価額</dt><dd class="num">{yen(Math.round(invest))}</dd></>}
        {L.debt > 0 && <><dt>生活費の借入</dt><dd class="num down">{yen(Math.round(L.debt))}</dd></>}
      </dl>
    </section>
  );
}

function Family() {
  rev.value;
  const L = game.s.life!, hh = L.hh, life = game.life;
  if (L.indep) {
    const sp = life.spouse(), pt = life.partner(), kids = life.children().filter((k) => k.alive), fr = life.friends();
    if (!sp && !pt && !kids.length && !fr.length) return null;
    return (
      <section class="lf-card">
        <h2><Users />家族・人間関係<a class="lf-more" href={hrefOf('/life/family')}>くわしく<ChevronRight /></a></h2>
        <div class="lf-tags">
          {sp && <span class="lf-tag gold">配偶者：{sp.name.split(' ')[1]}（関係 {Math.round(sp.love ?? 0)}）</span>}
          {pt && <span class="lf-tag gold">恋人：{pt.name.split(' ')[1]}（関係 {Math.round(pt.love ?? 0)}）</span>}
          {kids.map((k) => <span class="lf-tag">{k.name.split(' ')[1]}（{Math.floor((game.day - k.born) / 240)}歳）</span>)}
          {fr.length > 0 && <span class="lf-tag">友人 {fr.length}人</span>}
          {L.preg !== undefined && <span class="lf-tag gold">妊娠中</span>}
        </div>
      </section>
    );
  }
  const ps = life.livingParents();
  return (
    <section class="lf-card">
      <h2><Users />家庭<a class="lf-more" href={hrefOf('/life/family')}>家族を見る<ChevronRight /></a></h2>
      <div class="lf-tags">
        <span class="lf-tag gold">{CLASS_MAP[hh.cls].name}</span>
        <span class="lf-tag">方針：{POLICY_NAME[hh.policy]}</span>
        <span class="lf-tag">{hh.housing}</span>
        {hh.divorced && <span class="lf-tag">ひとり親</span>}
      </div>
      <p class="lf-note" style={{ marginTop: 8 }}>世帯年収 {man(hh.income * life.idx())}・{ps.length ? ps.map((p) => `${p.rel === 'father' ? '父' : '母'}（${p.job}）`).join('・') : '保護者なし'}。生活費と学費は親が出しています（親の資産は、あなたの資産とは別です）。</p>
    </section>
  );
}

/** 直近の出来事（3件。開くと8件） */
function Recent() {
  rev.value;
  const [open, setOpen] = useState(false);
  const logs = game.s.life!.log.slice(0, open ? 8 : 3);
  return (
    <section class="lf-card">
      <h2><ScrollText />直近の出来事<a class="lf-more" href={hrefOf('/life/timeline')}>年表<ChevronRight /></a></h2>
      <ul class="lf-log">
        {logs.map((l) => <li class={cls(l.big && 'big')}><span class="a">{l.age}歳</span><span class={cls('x', l.tone)}>{l.cat && <span class="c">{l.cat}</span>}{l.t}</span></li>)}
      </ul>
      {game.s.life!.log.length > 3 && <button class="lf-fold" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? '閉じる' : 'もっと見る'}<ChevronDown class={cls(open && 'up')} /></button>}
    </section>
  );
}

/** いまできること：解放済みの機能を分類ごとに。年齢で並びを変える */
function Actions() {
  rev.value;
  const a = game.life.age;
  const order: FeatCat[] = a < 15 ? ['school', 'life', 'family', 'invest'] : a < 22 ? ['school', 'career', 'invest', 'life', 'family', 'fun', 'biz', 'estate'] : a < 65 ? ['career', 'invest', 'family', 'life', 'estate', 'biz', 'fun', 'school', 'old'] : ['old', 'life', 'family', 'invest', 'estate', 'fun', 'career', 'biz', 'school'];
  return (
    <section class="lf-card">
      <h2><Sparkles />いまできること<a class="lf-more" href={hrefOf('/life/roadmap')}>ロードマップ<ChevronRight /></a></h2>
      <FeatureGrid order={order} />
    </section>
  );
}

/** 死亡後：人生の総合結果と、次の選択 */
export function Death() {
  rev.value;
  const L = game.s.life!, d = L.dead!;
  const s = d.sum;
  const rows: [string, string][] = [
    ['享年', `${d.age}歳（${d.cause}）`], ['出身', `${s.pref}・${s.cls}`], ['最終学歴', s.edu], ['最終職業', s.job], ['最高年収', man(s.maxIncome)], ['生涯収入', man(s.lifeIncome)], ['生涯支出', man(s.lifeSpend)],
    ['生涯投資損益', `${s.investPL >= 0 ? '+' : '−'}${man(Math.abs(s.investPL))}`], ['最大純資産', man(s.maxNet)], ['最終純資産', man(s.finalNet)], ['家族', s.family], ['平均幸福度', `${s.avgHappy}`], ['達成した実績', `${s.achievements}件`],
    ...(s.goals ? [['達成した目標', s.goals.length ? s.goals.map((id) => GOAL_MAP[id]?.name ?? id).join('・') : 'なし'] as [string, string]] : []),
    ...(s.picks !== undefined ? [['選んだ選択肢', `${s.picks}回`] as [string, string]] : []),
  ];
  return (
    <div class="lf">
      <section class="lf-card lf-end">
        <div class="ttl">LIFE RESULT</div>
        <div style={{ display: 'grid', justifyItems: 'center', margin: '10px 0' }}><Avatar age={d.age} sex={L.sex} seed={L.born * -1 + L.pref} dead /></div>
        <div class="big">{s.name}</div>
        <p class="sub small">{s.title}</p>
        {!!s.badges?.length && <div class="lf-badges" aria-label="称号">{s.badges.map((b) => <span class="lf-badge">{b}</span>)}</div>}
        <div class="score" style={{ marginTop: 10 }}>{s.score}<span style={{ fontSize: 14 }}> 点</span></div>
        <p class="lf-note" style={{ marginTop: 6 }}>総合評価は、平均幸福度・寿命・資産・実績から計算します（幸福度の比重がいちばん大きい）。</p>
      </section>
      <section class="lf-card">
        <h2><ScrollText />人生の総合結果</h2>
        <dl class="lf-dl">{rows.map(([k, v]) => <><dt>{k}</dt><dd>{v}</dd></>)}</dl>
      </section>
      <section class="lf-card">
        <h2><Sparkles />人生の主要イベント</h2>
        <ul class="lf-tl">{s.events.map((e) => <li class={cls('big', e.tone)}><div class="a">{e.age}歳</div>{e.t}</li>)}</ul>
      </section>
      <section class="lf-card">
        <h2><ChevronRight />次の人生</h2>
        <div class="lf-rows">
          <div class="lf-rowbtn"><div><b>新しい人生を0歳から始める</b><div class="d">実績と過去の人生の記録は残ります</div></div><button class="btn gold" onClick={() => { needBirth.value = true; }}>始める</button></div>
          <Heirs />
          <div class="lf-rowbtn"><div><b>人生の記録を見る</b><div class="d">これまでの {legacy.value.length} 回の人生</div></div><button class="btn" onClick={() => navigate('/life/records')}>見る</button></div>
        </div>
      </section>
    </div>
  );
}

export function LifeHome() {
  rev.value;
  const L = game.s.life;
  if (!L) return null;
  if (L.dead) return <Death />;
  const a = game.life.age;
  return (
    <div class="lf">
      <Hero />
      <Money />
      <div class="lf-two"><NextEvents /><Condition /></div>
      <NewFeatures />
      {a < 22 ? <><SchoolLife /><Focus /></> : <><WorkAndMoney /><Focus /></>}
      <Family />
      <Actions />
      <Recent />
      <TimeControls />
    </div>
  );
}
