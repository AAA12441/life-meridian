// カジュアルモードの画面：ホーム（＋1歳）・活動・人間関係・資産・記録・求人
// 操作は少なく、重要な数値だけを出す。細かい画面（株式市場・学校・家計など）へはリンクで行ける
import { useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import * as Ico from 'lucide-preact';
import { ChevronRight, FastForward, Gauge, Lightbulb, Plus, ScrollText, Sparkles, Square, Target } from 'lucide-preact';
import {
  AGE_ACTIONS, GOALS, GOAL_MAP, MAX_ACTS, YEAR_ACT_MAP, actionUsed, actionsFor, actsFor, daysToBirthday, doAction, nextStageAge, setActs, setGoal, STAGE_NAME,
} from '../../../engine/life/casual';
import { PLAN_PRESETS, POLICIES, POLICY_MAP, casualAdvice, goalProgress, jobCards, omakaseBuy, omakasePlan, sellRisk, setOmakasePlan } from '../../../engine/life/casualOps';
import { ACHIEVEMENTS } from '../../../engine/achievements';
import { gameDate } from '../../../engine/calendar';
import { cls, yen } from '../../format';
import {
  AUTO_SPEEDS, advanceBlock, advanceToImportant, advanceToStage, advancing, ageUp, autoPlay, autoSpeed, collection, cycleAutoSpeed, game, haltNote, hrefOf, legacy, navigate, nextMilestone, rev,
  stopAdvance, toast, toggleAuto, toNextStage,
} from '../../store';
import { play } from '../../../audio/sounds';
import { Avatar, Bar, bandOf, man } from '../life/parts';
import { Death } from '../life/Home';
import { Friends, Kids, Love, MeetSection } from '../life/Relations';
import { SlotSection } from '../life/Wealth';

const ICONS = Ico as unknown as Record<string, ComponentType<{ size?: number }>>;
const I = ({ name, size = 20 }: { name: string; size?: number }) => { const C = ICONS[name] ?? Ico.Circle; return <C size={size} />; };
const pct = (v: number) => `${Math.round(v * 100)}%`;
const sfx = (id: string) => { try { play(id); } catch { /* noop */ } };

/** 人間関係の指標（友人の親しさ・家族の仲・コミュニケーション） */
function relationScore(): number {
  const L = game.s.life!, life = game.life;
  const sp = L.people.find((p) => (p.rel === 'spouse' || p.rel === 'partner') && p.alive);
  const fam = life.livingParents().reduce((a, p) => a + p.like, 0) / Math.max(1, life.livingParents().length);
  return Math.round(Math.min(100, life.network() * 45 + L.stats.comm * 0.35 + (sp ? (sp.love ?? 50) * 0.2 : fam * 0.15)));
}
function annualIncome(): number {
  const c = game.career, L = game.s.life!;
  const j = c.st.job;
  return (j ? c.monthlyPay() * (12 + (j.type === 'part' ? 0 : j.traits.bonusMonths)) : 0) + (L.biz ? L.biz.salary * 12 : 0) + (L.pensionOn ? game.life.pensionMonthly() * 12 : 0);
}

// ===== ホーム =====
export function CasualHome() {
  rev.value;
  const L = game.s.life;
  if (!L) return null;
  if (L.dead) return <Death />;
  const life = game.life, age = life.age, s = L.stats;
  const student = life.isStudent(), job = !!game.career.st.job;
  const band = bandOf(age, student, job);
  const goal = L.cz?.goal ? GOAL_MAP[L.cz.goal] : null;
  const adv = casualAdvice(game);
  const acts = L.cz?.acts ?? [];
  const quick = actionsFor(life).slice(0, 6);
  const recent = L.log.slice(0, 5);
  return (
    <div class="cz">
      <section class={cls('cz-hero', `band-${band}`)}>
        <div class="cz-av"><Avatar age={age} sex={L.sex} seed={L.born * -1 + L.pref} size="lg" grow student={student} job={job} /></div>
        <div class="cz-who">
          <div class="nm">{life.name}{L.gen > 1 && <span class="gen">{L.gen}代目</span>}</div>
          <div class="age"><b>{age}</b>歳</div>
          <div class="role">{student || age < 6 ? life.schoolLabel() : life.occupation()}</div>
        </div>
      </section>

      <section class="cz-stats" aria-label="ステータス">
        {[
          { k: '健康', v: s.health, c: 'mint', icon: 'HeartPulse' }, { k: '幸福度', v: s.happy, c: 'peach', icon: 'Smile' },
          { k: '知力', v: (s.intel + s.acad) / 2, c: 'sky', icon: 'Brain' }, { k: '人間関係', v: relationScore(), c: 'lilac', icon: 'Users' },
        ].map((x) => (
          <div class={cls('cz-stat', x.c)}><I name={x.icon} size={16} /><span class="k">{x.k}</span><b class="num">{Math.round(x.v)}</b><i style={{ width: `${Math.max(3, Math.min(100, x.v))}%` }} /></div>
        ))}
      </section>

      {age >= 6 && (
        <section class="cz-money">
          <div><span>現金</span><b class="num">{man(game.s.cash)}</b></div>
          <div><span>純資産</span><b class="num">{man(game.totalAssets())}</b></div>
          <div><span>{age < 18 && !job ? 'お小遣い（月）' : '年収'}</span><b class="num">{age < 18 && !job ? (life.allowance() ? man(life.allowance()) : '—') : annualIncome() ? man(annualIncome()) : '—'}</b></div>
        </section>
      )}

      <a class="cz-card cz-goal" href={hrefOf('/log/goals')}>
        <Target />
        {goal ? (
          <div class="g"><div class="t">目標：{goal.name}</div><div class="cz-prog"><i style={{ width: pct(goalProgress(game, goal.id)) }} /></div><div class="d">{L.cz?.goalsDone[goal.id] !== undefined ? '達成！' : `達成度 ${pct(goalProgress(game, goal.id))}`}</div></div>
        ) : <div class="g"><div class="t">人生の目標を決める（任意）</div><div class="d">億万長者・医師・FIRE・幸せな家庭など</div></div>}
        <ChevronRight />
      </a>

      <section class="cz-card">
        <h2><Lightbulb />アドバイザー</h2>
        <ul class="cz-adv">
          {adv.slice(0, 2).map((a) => (
            <li class={a.tone}>{a.route ? <a href={hrefOf(a.route)}><span class="tag">{a.label}</span><span class="x">{a.text}</span><ChevronRight /></a> : <div><span class="tag">{a.label}</span><span class="x">{a.text}</span></div>}</li>
          ))}
        </ul>
      </section>

      <a class="cz-card cz-acts" href={hrefOf('/act')}>
        <Sparkles />
        <div class="g"><div class="t">今年の重点行動</div><div class="d">{acts.length ? acts.map((id) => YEAR_ACT_MAP[id]?.name).filter(Boolean).join('・') : '特に何もしない（タップして選ぶ）'}</div></div>
        <ChevronRight />
      </a>

      {quick.length > 0 && (
        <section class="cz-card">
          <h2><Sparkles />いまできること</h2>
          <div class="cz-quick">{quick.map((a) => <ActionTile id={a.id} />)}</div>
          {actionsFor(life).length > quick.length && <a class="cz-more" href={hrefOf('/act')}>ほかの行動を見る<ChevronRight /></a>}
        </section>
      )}

      <section class="cz-card">
        <h2><ScrollText />最近の出来事</h2>
        <ul class="cz-log">{recent.map((l) => <li class={cls(l.tone, l.big && 'big')}><span class="a">{l.age}歳</span><span class="t">{l.t}</span></li>)}</ul>
        <a class="cz-more" href={hrefOf('/log')}>人生の記録を見る<ChevronRight /></a>
      </section>
      <AgeBar />
    </div>
  );
}

function ActionTile({ id }: { id: string }) {
  rev.value;
  const life = game.life, a = AGE_ACTIONS.find((x) => x.id === id)!;
  const used = a.fx && actionUsed(life, id);
  const cost = a.fx?.cost ? Math.round(a.fx.cost * life.idx()) : 0;
  const onClick = () => {
    if (a.route) { navigate(a.route); return; }
    const e = doAction(life, id);
    if (e) { toast(e, 'neg'); sfx('ui.error'); } else { toast(a.fx!.text, 'pos'); sfx('ui.confirm'); }
  };
  return (
    <button class={cls('cz-tile', used && 'used')} disabled={!!used} onClick={onClick}>
      <span class="ic"><I name={a.icon} /></span>
      <b>{a.name}</b>
      <span class="d">{used ? '今年はもう行った' : a.route ? a.desc : cost ? `${man(cost)}・${a.desc}` : a.desc}</span>
    </button>
  );
}

// ===== ＋1歳（画面下の大きなボタン） =====
export function AgeBar() {
  rev.value;
  const [sheet, setSheet] = useState(false);
  const adv = advancing.value, auto = autoPlay.value;
  const L = game.s.life;
  if (!L || L.dead) return null;
  const life = game.life, age = life.age;
  const block = advanceBlock();
  const to = gameDate(game.day + daysToBirthday(life, 1));
  const stage = toNextStage();
  const ms = nextMilestone();
  const sp = AUTO_SPEEDS.find((x) => x.id === autoSpeed.value) ?? AUTO_SPEEDS[1];
  const go = (fn: () => void) => { setSheet(false); sfx('ui.click'); fn(); };
  if (adv || auto) {
    return (
      <div class="cz-bar running" role="group" aria-label="進行中">
        <div class="cz-run-top"><b>{auto ? 'おまかせで進行中' : `${adv!.label}を進めています`}</b><span>{age}歳</span></div>
        <div class="cz-prog big"><i style={{ width: adv ? `${(adv.done / adv.total) * 100}%` : '100%' }} class={cls(!adv && 'idle')} /></div>
        <div class="cz-run-btns">
          {auto && <button class="cz-chip" onClick={() => cycleAutoSpeed()}><Gauge size={16} />{sp.label}</button>}
          <button class="cz-stop" onClick={() => stopAdvance()}><Square size={16} />止める</button>
        </div>
      </div>
    );
  }
  return (
    <>
      {sheet && (
        <div class="overlay cz-sheet-bg" onClick={() => setSheet(false)}>
          <div class="cz-sheet" role="dialog" aria-modal="true" aria-label="早送り" onClick={(e) => e.stopPropagation()}>
            <h2>早送り</h2>
            <p class="cz-note">早送り中は毎年の小さな選択肢を省きます。進学・受験・就職・結婚・転職・病気・大きな資産の変動・新しい機能・退職のときは、途中で止まります。給料・生活費・投資・家族の成長は省略せずに計算します。</p>
            <button class="cz-opt" disabled={!!block} onClick={() => go(() => ageUp(5))}><b>5歳進める</b><span>{age + 5}歳まで</span></button>
            <button class="cz-opt" disabled={!!block} onClick={() => go(() => ageUp(10))}><b>10歳進める</b><span>{age + 10}歳まで</span></button>
            {stage && <button class="cz-opt" disabled={!!block} onClick={() => go(advanceToStage)}><b>次のライフステージまで</b><span>{stage.name}（{stage.age}歳）</span></button>}
            {ms && <button class="cz-opt" disabled={!!block} onClick={() => go(advanceToImportant)}><b>次の重要イベントまで</b><span>{ms.label}（あと{ms.days}日）</span></button>}
            <button class="cz-opt" disabled={!!block} onClick={() => go(toggleAuto)}><b>おまかせ自動進行</b><span>1歳ずつ自動で進む。止めるまで続く</span></button>
            <button class="btn block" onClick={() => setSheet(false)}>閉じる</button>
          </div>
        </div>
      )}
      <div class="cz-bar" role="group" aria-label="時間を進める">
        {haltNote.value && <div class="cz-halt">ここで止まりました：{haltNote.value}</div>}
        <div class="cz-bar-row">
          <button class="cz-age" disabled={!!block} onClick={() => { sfx('ui.confirm'); ageUp(1); }}>
            <span class="pl"><Plus size={22} /></span>
            <span class="t"><b>1歳 年を取る</b><small>→ {age + 1}歳（{to.year}年目 {to.month}月）</small></span>
          </button>
          <button class="cz-ff" disabled={!!block} onClick={() => { sfx('ui.menu_open'); setSheet(true); }} aria-label="早送り"><FastForward size={20} /><small>早送り</small></button>
        </div>
        {block && <p class="cz-block">{block}</p>}
      </div>
    </>
  );
}

// ===== 活動：年間の重点行動と、年齢に応じた行動 =====
export function CasualAct() {
  rev.value;
  const L = game.s.life;
  if (!L?.cz) return null;
  if (L.dead) return <Death />;
  const life = game.life, cz = L.cz;
  const opts = actsFor(life);
  const sel = new Set(cz.acts);
  const toggle = (id: string) => {
    const next = sel.has(id) ? cz.acts.filter((x) => x !== id) : [...cz.acts, id];
    if (next.length > MAX_ACTS) { toast(`重点行動は${MAX_ACTS}つまでです（どれかを外してください）`, 'neg'); return; }
    setActs(life, next); sfx(sel.has(id) ? 'ui.toggle_off' : 'ui.toggle_on');
  };
  const acts = actionsFor(life);
  return (
    <div class="cz">
      <div class="cz-head"><h1>活動</h1><p>{life.age}歳。今年の過ごし方と、いまできること</p></div>
      <section class="cz-card">
        <h2><Sparkles />今年の重点行動<span class="cnt">{cz.acts.length}/{MAX_ACTS}</span></h2>
        <p class="cz-note">最大{MAX_ACTS}つ。たくさん選ぶと1つあたりの効果は薄くなり、疲れもたまります。</p>
        <div class="cz-acts-grid">
          {opts.map((a) => (
            <button class={cls('cz-act', sel.has(a.id) && 'on')} aria-pressed={sel.has(a.id)} onClick={() => toggle(a.id)}>
              <span class="ic"><I name={a.icon} /></span>
              <b>{a.name}</b>
              <span class="good">＋ {a.good}</span>
              <span class="bad">− {a.bad}</span>
            </button>
          ))}
        </div>
        <label class="cz-keep"><input type="checkbox" checked={cz.keep} onChange={(e) => { cz.keep = (e.target as HTMLInputElement).checked; game.afterChange(); }} />来年も同じ方針を続ける（毎年選び直さなくてよい）</label>
      </section>
      <section class="cz-card">
        <h2><Target />いまできること</h2>
        <p class="cz-note">その場で効果がある行動は1年に1回。矢印のついた行動は、その画面に移動します。</p>
        <div class="cz-quick">{acts.map((a) => <ActionTile id={a.id} />)}</div>
      </section>
      <section class="cz-card">
        <h2><Ico.Map />くわしい画面</h2>
        <div class="cz-links">
          {[
            { p: '/life/school', l: '学校・進路', show: life.age >= 3 && life.age < 25 },
            { p: '/jobs', l: '求人・転職', show: life.unlocked('parttime') || life.unlocked('jobhunt') },
            { p: '/career', l: '仕事・キャリア（くわしく）', show: !!game.career.st.job },
            { p: '/learn', l: '講座・資格', show: life.unlocked('learn') },
            { p: '/life/living', l: '暮らし・家計', show: life.age >= 15 },
            { p: '/biz', l: '起業・副業', show: life.unlocked('biz') },
            { p: '/casino', l: 'カジノ・競馬・宝くじ', show: life.unlocked('gamble') },
          ].filter((x) => x.show).map((x) => <a href={hrefOf(x.p)}>{x.l}<ChevronRight /></a>)}
        </div>
      </section>
      <AgeBar />
    </div>
  );
}

// ===== 求人（年収・安定性・ストレス・将来性・条件） =====
const dots = (n: number) => '●'.repeat(Math.max(0, Math.min(5, n))) + '○'.repeat(Math.max(0, 5 - Math.min(5, n)));
export function CasualJobs() {
  rev.value;
  const [onlyOk, setOnlyOk] = useState(true);
  const L = game.s.life;
  if (!L) return null;
  const life = game.life, c = game.career;
  if (!life.unlocked('parttime') && !life.unlocked('jobhunt')) return <div class="cz"><div class="cz-head"><h1>求人</h1></div><section class="cz-card"><p class="cz-note">15歳でアルバイト、18歳で就職活動ができるようになります。</p></section></div>;
  const all = jobCards(game, 60);
  const okN = all.filter((x) => x.ok).length;
  // 応募できる求人がないときは、条件つきで全部見せる（何が足りないか分かるように）
  const cards = all.filter((x) => !onlyOk || !okN || x.ok).slice(0, 20);
  const apps = c.st.apps.filter((a) => ['doc', 'interview', 'offer'].includes(a.stage));
  const job = c.st.job;
  return (
    <div class="cz">
      <div class="cz-head"><h1>求人</h1><p>応募すると、数日〜数週間で結果が届きます（内定が出たら、その場で選べます）</p></div>
      {job && (
        <section class="cz-card">
          <h2><Ico.Briefcase />いまの仕事</h2>
          <div class="cz-row"><div><b>{job.name}</b><div class="d">{c.rankName()}・月給 {man(c.monthlyPay())}・勤続 {c.tenureYears().toFixed(1)}年</div></div></div>
        </section>
      )}
      {apps.length > 0 && (
        <section class="cz-card"><h2><Ico.Clock />選考中</h2>{apps.map((a) => <div class="cz-row"><div><b>{a.listing.name}</b><div class="d">{a.stage === 'doc' ? '書類選考中' : a.stage === 'interview' ? '面接中' : '内定'}</div></div></div>)}</section>
      )}
      <label class="cz-keep" style={{ margin: '0 4px 8px' }}><input type="checkbox" checked={onlyOk} onChange={(e) => setOnlyOk((e.target as HTMLInputElement).checked)} />応募できる求人だけ表示</label>
      <div class="cz-jobs">
        {cards.map((j) => (
          <div class={cls('cz-job', !j.ok && 'ng')}>
            <div class="top"><b>{j.job}</b><span class="ty">{j.type}</span></div>
            <div class="co">{j.name}</div>
            <div class="nums">
              <div><span>年収</span><b class="num">{man(j.annual)}</b></div>
              <div><span>安定性</span><b class="dots">{dots(j.stability)}</b></div>
              <div><span>ストレス</span><b class="dots">{dots(j.stress)}</b></div>
              <div><span>将来性</span><b class="dots">{dots(j.future)}</b></div>
            </div>
            {j.ok ? <div class="ok">応募できます（採用の見込み {Math.round(j.chance * 100)}%）</div> : <div class="need">必要条件：{j.need.slice(0, 2).join('・')}</div>}
            <button class="cz-btn" disabled={!j.ok} onClick={() => { const r = c.apply(j.id); if (!r.ok) toast(r.error ?? '応募できませんでした', 'neg'); else { toast('応募しました。結果は数日〜数週間で届きます', 'pos'); sfx('ui.confirm'); } }}>応募する</button>
          </div>
        ))}
        {onlyOk && !okN && cards.length > 0 && <p class="cz-note">いま応募できる求人はありません。下の求人の「必要条件」を満たすと応募できます（資格の勉強や経験を積む、時間をおいて探す）。</p>}
        {!cards.length && <p class="cz-note">いま出ている求人がありません。時間をおいてから探してみましょう。</p>}
      </div>
      <AgeBar />
    </div>
  );
}

// ===== 人間関係 =====
export function CasualPeople() {
  rev.value;
  const L = game.s.life;
  if (!L) return null;
  if (L.dead) return <Death />;
  const life = game.life;
  const fam = L.people.filter((p) => p.alive && ['father', 'mother', 'brother', 'sister', 'spouse', 'partner', 'child'].includes(p.rel));
  const relName: Record<string, string> = { father: '父', mother: '母', brother: '兄弟', sister: '姉妹', spouse: '配偶者', partner: '恋人', child: '子ども' };
  const pAge = (b: number) => Math.floor((game.day - b) / 240);
  return (
    <div class="cz">
      <div class="cz-head"><h1>人間関係</h1><p>家族・恋人・友人。仲のよさは毎年の行動で変わります</p></div>
      <section class="cz-card">
        <h2><Ico.Home />家族</h2>
        <div class="cz-people">
          {fam.map((p) => {
            const v = p.rel === 'spouse' || p.rel === 'partner' ? p.love ?? 50 : p.rel === 'child' ? p.close : p.like ?? p.close;
            return <div class="cz-person"><Avatar age={pAge(p.born)} sex={p.sex} seed={p.id * 13} size="sm" /><div><b>{p.name}</b><span>{relName[p.rel]}・{pAge(p.born)}歳</span><div class="cz-prog sm"><i style={{ width: `${Math.round(v)}%` }} /></div></div></div>;
          })}
          {!fam.length && <p class="cz-note">家族はいません。</p>}
        </div>
        <a class="cz-more" href={hrefOf('/life/family')}>家系図・くわしく見る<ChevronRight /></a>
      </section>
      {life.unlocked('marriage') && <><Love /><MeetSection /></>}
      {life.children().length > 0 && <Kids />}
      <Friends />
      <AgeBar />
    </div>
  );
}

// ===== 資産：おまかせ投資・自動積立・取り崩し =====
export function CasualMoney() {
  rev.value;
  const [pol, setPol] = useState(game.s.life?.cz?.policy ?? 'balance');
  const [amt, setAmt] = useState(100_000);
  const [custom, setCustom] = useState('');
  const L = game.s.life;
  if (!L) return null;
  if (L.dead) return <Death />;
  const life = game.life;
  const fundsOk = life.unlocked('funds');
  const inv = game.funds.assets() + game.stockValue();
  const pl = game.investmentPL();
  const plan = omakasePlan(game);
  return (
    <div class="cz">
      <div class="cz-head"><h1>資産</h1><p>おまかせで増やす。自分で選びたいときは株式市場へ</p></div>
      <section class="cz-money wide">
        <div><span>現金</span><b class="num">{man(game.s.cash)}</b></div>
        <div><span>投資の評価額</span><b class="num">{man(inv)}</b></div>
        <div><span>投資の損益（累計）</span><b class={cls('num', pl >= 0 ? 'pos' : 'neg')}>{pl >= 0 ? '+' : '−'}{man(Math.abs(pl))}</b></div>
        <div><span>純資産</span><b class="num">{man(game.totalAssets())}</b></div>
      </section>
      {!fundsOk ? (
        <section class="cz-card"><h2><Ico.PiggyBank />お金を育てる</h2><p class="cz-note">投資信託（おまかせ投資・積立）は15歳から、株式の個別投資は18歳から始められます。それまでは、お小遣いを貯めておきましょう。</p></section>
      ) : (
        <>
          <section class="cz-card">
            <h2><Ico.Scale />おまかせ投資の方針</h2>
            <div class="cz-pols">
              {POLICIES.map((p) => (
                <button class={cls('cz-pol', pol === p.id && 'on')} aria-pressed={pol === p.id} onClick={() => setPol(p.id)}>
                  <span class="ic"><I name={p.icon} /></span><b>{p.name}</b><span class="risk">リスク {dots(p.risk)}</span><span class="d">{p.desc}</span>
                </button>
              ))}
            </div>
          </section>
          <section class="cz-card">
            <h2><Ico.Coins />まとめて投資する</h2>
            <div class="cz-chips">
              {[10_000, 100_000, 500_000, 1_000_000].map((v) => <button class={cls('cz-chip', amt === v && !custom && 'on')} onClick={() => { setAmt(v); setCustom(''); }}>{man(v)}</button>)}
              <input class="cz-input" inputMode="numeric" placeholder="金額を入力（円）" value={custom} onInput={(e) => setCustom((e.target as HTMLInputElement).value.replace(/[^0-9]/g, ''))} />
            </div>
            <button class="cz-btn wide" onClick={() => {
              const v = custom ? Number(custom) : amt;
              const e = omakaseBuy(game, pol, v);
              if (e) { toast(e, 'neg'); sfx('ui.error'); } else { toast(`${POLICY_MAP[pol].name}で${man(v)}を投資しました`, 'pos'); sfx('ui.purchase'); setCustom(''); }
            }}>{POLICY_MAP[pol].name}で{man(custom ? Number(custom) || 0 : amt)}を投資する</button>
            <p class="cz-note">投資信託を買うので、価格は世界経済と企業の業績で動きます。減ることもあります。</p>
          </section>
          <section class="cz-card">
            <h2><Ico.Repeat />自動積立</h2>
            {plan ? <p class="cz-ok">設定中：{plan.name}（累計 {man(plan.invested)}）</p> : <p class="cz-note">一度決めれば、時間が進むたびに自動で積み立てます。</p>}
            <div class="cz-chips">
              {PLAN_PRESETS.filter((x) => !x.pct || game.career.st.job).map((x) => (
                <button class="cz-chip" onClick={() => { const e = setOmakasePlan(game, pol, x.pct ? { pct: x.pct } : { amount: x.amount }); if (e) toast(e, 'neg'); else { toast(`自動積立：${POLICY_MAP[pol].name}・${x.label}`, 'pos'); sfx('ui.save'); } }}>{x.label}</button>
              ))}
              <button class="cz-chip" onClick={() => { const v = Number(custom); if (!(v >= 1000)) { toast('上の入力欄に、毎月の金額（1,000円以上）を入れてください', 'neg'); return; } const e = setOmakasePlan(game, pol, { amount: Math.floor(v) }); if (e) toast(e, 'neg'); else { toast(`自動積立：${POLICY_MAP[pol].name}・毎月${man(v)}`, 'pos'); sfx('ui.save'); } }}>任意の金額（入力欄の金額）</button>
              {plan && <button class="cz-chip ghost" onClick={() => { setOmakasePlan(game, pol, null); toast('自動積立をやめました（買った分はそのまま）', 'neu'); }}>積立をやめる</button>}
            </div>
          </section>
          {inv > 0 && (
            <section class="cz-card">
              <h2><Ico.ArrowDownCircle />取り崩す</h2>
              <p class="cz-note">投資信託と株式を、割合を決めて売ります（利益には税金がかかります）。</p>
              <div class="cz-chips">
                {[0.1, 0.25, 0.5, 1].map((f) => <button class="cz-chip" onClick={() => { if (f === 1 && !confirm('投資をすべて売却します。よろしいですか？')) return; const got = sellRisk(game, f); toast(got > 0 ? `${man(got)}を受け取りました` : '売却できるものがありませんでした', got > 0 ? 'pos' : 'neu'); game.afterChange(); }}>{f === 1 ? 'すべて' : `${f * 100}%`}</button>)}
              </div>
            </section>
          )}
        </>
      )}
      <section class="cz-card">
        <h2><Ico.TrendingUp />自分で運用する</h2>
        <div class="cz-links">
          {[
            { p: '/market', l: '株式市場（個別株）', show: life.unlocked('stocks') },
            { p: '/funds', l: '投資信託（くわしく）', show: fundsOk },
            { p: '/bank', l: '定期預金・非課税枠', show: life.unlocked('deposit') },
            { p: '/estate', l: '不動産投資', show: life.unlocked('estate') },
            { p: '/assets', l: '資産の内訳', show: life.unlocked('stocks') },
          ].filter((x) => x.show).map((x) => <a href={hrefOf(x.p)}>{x.l}<ChevronRight /></a>)}
        </div>
      </section>
      <AgeBar />
    </div>
  );
}

// ===== 記録：タイムライン・目標・コレクション =====
const CAT_ICON: Record<string, string> = {
  誕生: 'Baby', 学校: 'School', 受験: 'GraduationCap', 進路: 'Compass', 仕事: 'Briefcase', 結婚: 'Heart', 恋愛: 'Heart', 子育て: 'Baby', 家族: 'Home', お金: 'Coins',
  暮らし: 'Building', 起業: 'Rocket', 健康: 'HeartPulse', 節目: 'Cake', 資格: 'Award', 最期: 'Feather', 相続: 'FileSignature', 人脈: 'Users',
};
export function CasualLog({ path }: { path: string }) {
  rev.value;
  const L = game.s.life;
  if (!L) return null;
  const tab = path === '/log/goals' ? 'goals' : path === '/log/collection' ? 'col' : 'tl';
  return (
    <div class="cz">
      <div class="cz-head"><h1>記録</h1><p>人生の歩み・目標・集めた称号</p></div>
      <div class="cz-tabs" role="tablist">
        <a role="tab" aria-selected={tab === 'tl'} class={cls(tab === 'tl' && 'on')} href={hrefOf('/log')}>タイムライン</a>
        <a role="tab" aria-selected={tab === 'goals'} class={cls(tab === 'goals' && 'on')} href={hrefOf('/log/goals')}>人生の目標</a>
        <a role="tab" aria-selected={tab === 'col'} class={cls(tab === 'col' && 'on')} href={hrefOf('/log/collection')}>コレクション</a>
      </div>
      {tab === 'tl' ? <Timeline /> : tab === 'goals' ? <Goals /> : <CollectionView />}
      <section class="cz-card">
        <div class="cz-links">
          <a href={hrefOf('/inbox')}>通知センター<ChevronRight /></a>
          <a href={hrefOf('/life/roadmap')}>人生ロードマップ<ChevronRight /></a>
          <a href={hrefOf('/settings')}>設定・セーブ<ChevronRight /></a>
        </div>
      </section>
      <SlotSection />
      {!L.dead && <AgeBar />}
    </div>
  );
}
function Timeline() {
  const L = game.s.life!;
  // 重要な出来事を年齢ごとに（古い順）
  const items = L.log.filter((l) => l.big).slice().reverse();
  const byAge: Record<number, typeof items> = {};
  for (const l of items) (byAge[l.age] ??= []).push(l);
  const ages = Object.keys(byAge).map(Number).sort((a, b) => a - b);
  return (
    <section class="cz-card">
      <ol class="cz-tl">
        {ages.map((a) => (
          <li>
            <div class="age">{a}歳</div>
            <div class="evs">{byAge[a].map((l) => <div class={cls('ev', l.tone)}><span class="ic"><I name={CAT_ICON[l.cat ?? ''] ?? 'Star'} size={16} /></span><span>{l.t}</span></div>)}</div>
          </li>
        ))}
      </ol>
      {!ages.length && <p class="cz-note">まだ大きな出来事はありません。</p>}
    </section>
  );
}
function Goals() {
  rev.value;
  const L = game.s.life!, cz = L.cz!;
  return (
    <section class="cz-card">
      <h2><Target />人生の目標</h2>
      <p class="cz-note">1つ選ぶと、ホームに進み具合が出ます。いつでも変えられます。決めなくても自由に遊べます。</p>
      <div class="cz-goals">
        {GOALS.map((g) => {
          const p = goalProgress(game, g.id), done = cz.goalsDone[g.id] !== undefined, on = cz.goal === g.id;
          return (
            <button class={cls('cz-goalc', on && 'on', done && 'done')} aria-pressed={on} disabled={!!L.dead} onClick={() => { setGoal(game.life, on ? null : g.id); sfx(on ? 'ui.toggle_off' : 'ui.toggle_on'); }}>
              <span class="ic"><I name={g.icon} /></span>
              <b>{g.name}</b>
              <span class="d">{g.desc}</span>
              <div class="cz-prog sm"><i style={{ width: pct(p) }} /></div>
              <span class="st">{done ? `${cz.goalsDone[g.id]}歳で達成` : on ? `目標に設定中・${pct(p)}` : pct(p)}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
function CollectionView() {
  const c = collection.value;
  const got = ACHIEVEMENTS.filter((a) => c.ach[a.id]);
  const badges = Object.entries(c.badges).sort((a, b) => b[1] - a[1]);
  return (
    <>
      <section class="cz-card">
        <h2><Ico.Medal />集めた称号<span class="cnt">{badges.length}</span></h2>
        <p class="cz-note">人生を終えたときにもらえる称号です（カジュアル・本格の両方で共通。{c.lives}回の人生）。</p>
        <div class="cz-badges">{badges.map(([b, n]) => <span class="cz-badge">{b}{n > 1 && <small>×{n}</small>}</span>)}{!badges.length && <span class="cz-note">まだありません</span>}</div>
      </section>
      <section class="cz-card">
        <h2><Ico.Trophy />実績<span class="cnt">{got.length}/{ACHIEVEMENTS.length}</span></h2>
        <div class="cz-achs">{ACHIEVEMENTS.map((a) => <div class={cls('cz-ach', !!c.ach[a.id] && 'on')}><b>{c.ach[a.id] ? a.name : '？？？'}</b><span>{c.ach[a.id] ? a.desc : '未達成'}</span></div>)}</div>
      </section>
      <section class="cz-card">
        <h2><ScrollText />過去の人生<span class="cnt">{legacy.value.length}</span></h2>
        <ul class="cz-past">{legacy.value.slice(0, 12).map((r) => <li><b>{r.info.sum.name}</b><span>享年{r.info.age}・{r.info.sum.title}{r.info.sum.badges?.length ? `・${r.info.sum.badges[0]}` : ''}</span></li>)}</ul>
        {!legacy.value.length && <p class="cz-note">人生を終えると、ここに記録が残ります。</p>}
      </section>
    </>
  );
}

/** カジュアルの下部ナビ（ホーム／活動／人間関係／資産／記録） */
export const CASUAL_NAV = [
  { path: '/', label: 'ホーム', icon: 'Home', sec: 'home' },
  { path: '/act', label: '活動', icon: 'Sparkles', sec: 'act' },
  { path: '/people', label: '人間関係', icon: 'Users', sec: 'people' },
  { path: '/money', label: '資産', icon: 'Wallet', sec: 'money' },
  { path: '/log', label: '記録', icon: 'ScrollText', sec: 'log' },
];
export function casualSection(cur: string): string {
  const under = (ps: string[]) => ps.some((p) => cur === p || cur.startsWith(p + '/'));
  if (cur === '/') return 'home';
  if (under(['/act', '/jobs', '/career', '/learn', '/biz', '/casino', '/lottery', '/racing', '/life/school', '/life/living'])) return 'act';
  if (under(['/people', '/life/family'])) return 'people';
  if (under(['/money', '/assets', '/bank', '/market', '/stock', '/funds', '/fund', '/dividend', '/history', '/sectors', '/portfolio', '/bonds', '/estate', '/advisor'])) return 'money';
  return 'log';
}
export function CasualNav({ cur, badge }: { cur: string; badge: boolean }) {
  const sec = casualSection(cur);
  return (
    <nav class="bottom-nav cz-nav" aria-label="メインメニュー">
      {CASUAL_NAV.map((it) => (
        <a href={hrefOf(it.path)} class={cls(sec === it.sec && 'on')} aria-current={sec === it.sec ? 'page' : undefined}>
          <I name={it.icon} size={22} />{it.label}
          {it.path === '/' && badge && <span class="badge dot" style={{ position: 'absolute', marginLeft: 26, marginTop: -2 }} />}
        </a>
      ))}
    </nav>
  );
}
export { nextStageAge, STAGE_NAME };
