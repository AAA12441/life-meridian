// 人生シミュレーションの共通部品（人物の絵・能力バー・時間操作・選択のモーダル・年齢制限の案内）
import { useEffect, useRef, useState } from 'preact/hooks';
import { AlertCircle, CalendarDays, ChevronRight, FastForward, Gauge, Lock, Play, SkipForward, Square } from 'lucide-preact';
import { gameDate } from '../../../engine/calendar';
import { cls } from '../../format';
import { AUTO_SPEEDS, STEPS, advanceBlock, advanceDays, advanceToMilestone, advancing, autoPlay, autoSpeed, cycleAutoSpeed, game, haltNote, hrefOf, nextMilestone, rev, setTimeStep, stopAdvance, timeStep, toast, toggleAuto } from '../../store';

/** 年齢の段階（指示書の9段階）。学生か・働いているかで大学生／若手社会人を分ける */
export type Band = 'baby' | 'toddler' | 'kid' | 'elem' | 'jhs' | 'hs' | 'univ' | 'young' | 'mid' | 'senior';
export function bandOf(age: number, student = false, job = false): Band {
  if (age < 1) return 'baby'; if (age < 3) return 'toddler'; if (age < 6) return 'kid'; if (age < 12) return 'elem'; if (age < 15) return 'jhs'; if (age < 18) return 'hs';
  if (age < 23 && (student || !job)) return 'univ'; if (age < 40) return 'young'; if (age < 65) return 'mid'; return 'senior';
}
const BAND_BG: Record<Band, [string, string]> = {
  baby: ['#fde9ef', '#fbd5e1'], toddler: ['#fff1d6', '#ffe1a8'], kid: ['#eef6e2', '#dcedc4'], elem: ['#fff0df', '#fddcb8'], jhs: ['#fbe9e3', '#f5d2c5'], hs: ['#fdf0d8', '#f8dfae'],
  univ: ['#f6e8f0', '#ecd2e0'], young: ['#fbeadb', '#f4d5b9'], mid: ['#f3ece3', '#e6d8c6'], senior: ['#f6efe4', '#ebdcc6'],
};
/** 年齢・性別に応じた人物の絵（SVG）。同じ画風で10段階に描き分ける */
export function Avatar({ age, sex, seed = 0, size, dead, grow, student, job }: { age: number; sex: 'm' | 'f'; seed?: number; size?: 'sm' | 'lg'; dead?: boolean; grow?: boolean; student?: boolean; job?: boolean }) {
  const band = bandOf(age, student, job);
  const hue = ((seed * 47) % 360 + 360) % 360;
  const skin = ['#f6d2b4', '#efc29d', '#f9dcc4'][((seed % 3) + 3) % 3];
  const hair = band === 'senior' ? '#d5d8dd' : band === 'mid' && seed % 3 === 0 ? '#6b6f78' : ['#3a2c25', '#4a3324', '#25252c'][((seed % 3) + 3) % 3];
  const [bg1, bg2] = BAND_BG[band];
  const small = band === 'baby' || band === 'toddler' || band === 'kid';
  const hy = band === 'baby' ? 50 : band === 'toddler' ? 47 : band === 'kid' ? 44 : band === 'elem' ? 41 : 38;
  const hr = band === 'baby' ? 21 : band === 'toddler' ? 20 : band === 'kid' ? 19 : band === 'elem' ? 17.5 : 16;
  const sh = hy + hr + 6; // 肩の高さ
  const wide = !small && band !== 'elem';
  const L = wide ? 16 : 24, Rr = wide ? 80 : 72;
  const long = sex === 'f' && age >= 3 && band !== 'senior';
  const cloth: Record<Band, string> = {
    baby: '#fff7e0', toddler: `hsl(${hue} 70% 72%)`, kid: `hsl(${hue} 65% 64%)`, elem: `hsl(${hue} 60% 58%)`,
    jhs: sex === 'm' ? '#273147' : '#2c3a5c', hs: sex === 'm' ? '#3b4a6b' : '#3b4a6b', univ: `hsl(${hue} 45% 55%)`, young: '#34425a', mid: '#4a4f5c', senior: `hsl(${(hue + 30) % 360} 22% 62%)`,
  };
  const body = cloth[band];
  return (
    <svg class={cls('lf-avatar', size, grow && 'lf-grow')} viewBox="0 0 96 112" role="img" aria-label={`${age}歳の${sex === 'm' ? '男性' : '女性'}`} style={dead ? { filter: 'grayscale(1) opacity(0.75)' } : undefined}>
      <defs><linearGradient id={`bg${band}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={bg1} /><stop offset="1" stop-color={bg2} /></linearGradient></defs>
      <rect x="0" y="0" width="96" height="112" fill={`url(#bg${band})`} />
      {/* 体と服 */}
      {band === 'baby'
        ? <path d="M20 112 Q18 74 48 70 Q78 74 76 112 Z" fill={body} stroke="#f0dfae" stroke-width="1.2" />
        : <path d={`M${L} 112 Q${L} ${sh + 6} 48 ${sh} Q${Rr} ${sh + 6} ${Rr} 112 Z`} fill={body} />}
      {band === 'baby' && <path d="M34 82 Q48 90 62 82" fill="none" stroke="#f0c9d4" stroke-width="5" stroke-linecap="round" />}
      {band === 'elem' && <><rect x="22" y={sh + 8} width="7" height="40" rx="3" fill="#d24a3c" /><rect x="67" y={sh + 8} width="7" height="40" rx="3" fill="#d24a3c" /></>}
      {band === 'jhs' && (sex === 'm'
        ? <><path d={`M44 ${sh} L48 ${sh + 40} L52 ${sh}`} fill="none" stroke="#1a2030" stroke-width="1.5" /><circle cx="48" cy={sh + 12} r="1.6" fill="#d9b25b" /><circle cx="48" cy={sh + 22} r="1.6" fill="#d9b25b" /></>
        : <><path d={`M34 ${sh + 1} L48 ${sh + 16} L62 ${sh + 1}`} fill="#f4f6fa" /><path d={`M34 ${sh + 1} L48 ${sh + 16} L62 ${sh + 1}`} fill="none" stroke="#f4f6fa" stroke-width="3" /><path d={`M44 ${sh + 14} L48 ${sh + 22} L52 ${sh + 14} Z`} fill="#d64545" /></>)}
      {band === 'hs' && <><path d={`M40 ${sh} L48 ${sh + 18} L56 ${sh} Z`} fill="#f4f6fa" /><path d={`M46 ${sh + 6} L50 ${sh + 6} L51 ${sh + 22} L48 ${sh + 26} L45 ${sh + 22} Z`} fill={sex === 'm' ? '#b33a3a' : '#2d6cb5'} /><path d={`M36 ${sh + 2} L44 ${sh + 30}`} stroke="#2a3754" stroke-width="2" /><path d={`M60 ${sh + 2} L52 ${sh + 30}`} stroke="#2a3754" stroke-width="2" /></>}
      {band === 'univ' && <><path d={`M38 ${sh} Q48 ${sh + 10} 58 ${sh}`} fill="none" stroke="rgba(255,255,255,0.5)" stroke-width="3" /><path d={`M44 ${sh + 8} L44 ${sh + 20} M52 ${sh + 8} L52 ${sh + 20}`} stroke="rgba(255,255,255,0.7)" stroke-width="1.4" /></>}
      {(band === 'young' || band === 'mid') && <><path d={`M40 ${sh} L48 ${sh + 18} L56 ${sh} Z`} fill="#f5f7fb" />{sex === 'm' ? <path d={`M46.5 ${sh + 5} L49.5 ${sh + 5} L51 ${sh + 24} L48 ${sh + 28} L45 ${sh + 24} Z`} fill={`hsl(${(hue + 180) % 360} 55% 48%)`} /> : <circle cx="48" cy={sh + 9} r="2" fill="#e8c46a" />}</>}
      {band === 'senior' && <path d={`M38 ${sh + 1} L48 ${sh + 14} L58 ${sh + 1}`} fill="none" stroke="rgba(255,255,255,0.6)" stroke-width="3" />}
      {/* 首・後ろ髪・頭 */}
      {band !== 'baby' && <rect x="43.5" y={hy + hr - 4} width="9" height="10" fill={skin} />}
      {long && <path d={`M${48 - hr - 3} ${hy} Q${48 - hr - 5} ${hy + hr + (band === 'kid' || band === 'elem' ? 8 : 16)} ${48 - hr + 4} ${hy + hr + (band === 'kid' || band === 'elem' ? 6 : 14)} L${48 + hr - 4} ${hy + hr + (band === 'kid' || band === 'elem' ? 6 : 14)} Q${48 + hr + 5} ${hy + hr + (band === 'kid' || band === 'elem' ? 8 : 16)} ${48 + hr + 3} ${hy} Z`} fill={hair} />}
      <circle cx="48" cy={hy} r={hr} fill={skin} />
      {/* 前髪 */}
      {band === 'baby' ? <path d={`M42 ${hy - hr + 4} Q48 ${hy - hr - 4} 52 ${hy - hr + 4}`} fill="none" stroke={hair} stroke-width="3" stroke-linecap="round" />
        : <path d={`M${48 - hr} ${hy - 1} Q${48 - hr} ${hy - hr - 4} 48 ${hy - hr - 2} Q${48 + hr} ${hy - hr - 4} ${48 + hr} ${hy - 1} Q${48 + hr - 6} ${hy - hr * 0.55} 48 ${hy - hr * 0.48} Q${48 - hr + 6} ${hy - hr * 0.55} ${48 - hr} ${hy - 1} Z`} fill={hair} />}
      {band === 'senior' && sex === 'm' && <path d={`M${48 - hr + 4} ${hy - hr + 6} Q48 ${hy - hr + 1} ${48 + hr - 4} ${hy - hr + 6}`} fill={skin} />}
      {sex === 'f' && (band === 'kid' || band === 'elem' || band === 'toddler') && <circle cx={48 + hr - 3} cy={hy - hr + 4} r="3.2" fill={`hsl(${(hue + 320) % 360} 75% 65%)`} />}
      {/* 顔 */}
      <circle cx={48 - hr * 0.38} cy={hy + 1} r={small ? 2.3 : 1.8} fill="#2f2620" />
      <circle cx={48 + hr * 0.38} cy={hy + 1} r={small ? 2.3 : 1.8} fill="#2f2620" />
      <path d={`M${48 - 4} ${hy + hr * 0.45} Q48 ${hy + hr * 0.45 + (dead ? -2 : 3.6)} ${48 + 4} ${hy + hr * 0.45}`} fill="none" stroke="#b05a46" stroke-width="1.7" stroke-linecap="round" />
      {(small || band === 'elem') && <><circle cx={48 - hr * 0.62} cy={hy + hr * 0.32} r="3" fill="#f4a3a0" opacity="0.55" /><circle cx={48 + hr * 0.62} cy={hy + hr * 0.32} r="3" fill="#f4a3a0" opacity="0.55" /></>}
      {band === 'senior' && <><path d={`M${48 - hr * 0.62} ${hy - 4} l5 -1`} stroke="#a08b78" stroke-width="1" /><path d={`M${48 + hr * 0.62} ${hy - 4} l-5 -1`} stroke="#a08b78" stroke-width="1" /></>}
      {(band === 'mid' || band === 'senior') && seed % 2 === 0 && <><circle cx={48 - hr * 0.38} cy={hy + 1} r="4.6" fill="none" stroke="#4a5568" stroke-width="1.2" /><circle cx={48 + hr * 0.38} cy={hy + 1} r="4.6" fill="none" stroke="#4a5568" stroke-width="1.2" /><path d={`M${48 - hr * 0.38 + 4.6} ${hy + 1} L${48 + hr * 0.38 - 4.6} ${hy + 1}`} stroke="#4a5568" stroke-width="1.2" /></>}
    </svg>
  );
}

export function Bar({ label, value, kind, max = 100 }: { label: string; value: number; kind?: 'good' | 'bad' | 'gold'; max?: number }) {
  const v = Math.max(0, Math.min(max, value));
  return (
    <div class={cls('lf-bar', kind)}>
      <span class="t">{label}</span>
      <span class="g" role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={max} aria-label={label}><i style={{ width: `${(v / max) * 100}%` }} /></span>
      <span class="n">{Math.round(v)}</span>
    </div>
  );
}

/** 時間操作：1か月・3か月・1年・自動。進行中は進み具合と停止ボタン */
export function TimeControls() {
  rev.value;
  const adv = advancing.value, auto = autoPlay.value;
  const block = advanceBlock();
  const life = game.life, day = game.day;
  const step = STEPS.find((s) => s.id === timeStep.value) ?? STEPS[1];
  const now = gameDate(day), to = gameDate(day + step.days);
  const toAge = life.ageAt(day + step.days);
  const ms = nextMilestone();
  const sp = AUTO_SPEEDS.find((s) => s.id === autoSpeed.value) ?? AUTO_SPEEDS[1];
  const dateTxt = (g: ReturnType<typeof gameDate>) => `${g.year}年目 ${g.month}月${g.dom}日`;
  const left = adv ? adv.total - adv.done : 0;
  return (
    <div class={cls('lf-time', (adv || auto) && 'running')} role="group" aria-label="時間を進める">
      <div class="lf-time-now">
        <span class="d"><CalendarDays />{dateTxt(now)}（{now.wd}）</span>
        <span class="a">{life.age}歳</span>
        {ms && !adv && !auto && <span class="n" title="次の節目">次：{ms.label}<b>あと{ms.days}日</b></span>}
      </div>
      {haltNote.value && !adv && !auto && <div class="lf-halt"><AlertCircle /><span>ここで止まりました：{haltNote.value}</span></div>}
      {adv || auto ? (
        <div class="lf-run">
          <div class="lf-run-top">
            <span class="lbl">{auto ? <><FastForward />自動で進行中</> : <><Play />{adv!.label}を進めています</>}</span>
            {adv && <span class="left">あと{left}日</span>}
          </div>
          <div class="lf-prog" aria-hidden="true"><i style={{ width: adv ? `${(adv.done / adv.total) * 100}%` : '100%' }} class={cls(!adv && 'idle')} /></div>
          <div class="lf-run-btns">
            {auto && <button class="lf-speed" onClick={() => cycleAutoSpeed()} aria-label={`速さ：${sp.label}（タップで切り替え）`}><Gauge />{sp.label}</button>}
            <button class="btn lf-stop" onClick={() => stopAdvance()}><Square />止める</button>
          </div>
          <p class="lf-run-note">誕生日・入学・選択などの大事な出来事があると、その日で自動的に止まります</p>
        </div>
      ) : (
        <>
          <div class="lf-steps" role="radiogroup" aria-label="進める幅">
            {STEPS.map((s) => <button role="radio" aria-checked={s.id === step.id} class={cls(s.id === step.id && 'on')} onClick={() => setTimeStep(s.id)}>{s.short}</button>)}
          </div>
          <div class="lf-time-row2">
            <button class="lf-go" disabled={!!block} onClick={() => void advanceDays(step.days, step.label)}>
              <Play class="pl" />
              <span class="t"><b>{step.label}進める</b><small>→ {dateTxt(to)}{toAge !== life.age ? `・${toAge}歳` : ''}</small></span>
            </button>
            <button class="lf-side" disabled={!!block || !ms} onClick={() => advanceToMilestone()} aria-label={ms ? `次の節目「${ms.label}」まで進める` : '次の節目はまだありません'}>
              <SkipForward /><small>{ms ? '節目まで' : '節目なし'}</small>
            </button>
            <button class="lf-side" disabled={!!block} onClick={() => toggleAuto()} aria-label="自動で進める">
              <FastForward /><small>自動</small>
            </button>
          </div>
        </>
      )}
      {block && !adv && !auto && <p class="lf-hint" style={{ marginTop: 6 }}>{block}</p>}
    </div>
  );
}

/** 進路・人生イベントの選択。選ぶまで時間は進められない */
export function Decision() {
  rev.value;
  const p = game.s.life?.pending;
  const [min, setMin] = useState(false);
  const lastKey = useRef('');
  const key = p ? `${p.kind}@${p.d}` : '';
  useEffect(() => { if (key !== lastKey.current) { lastKey.current = key; setMin(false); } }, [key]);
  if (!p || advancing.value || game.s.life?.dead || game.s.life?.newFeats?.length) return null;
  if (min) return <button class="btn gold" style={{ position: 'fixed', right: 12, bottom: 'calc(132px + env(safe-area-inset-bottom))', zIndex: 45 }} onClick={() => setMin(false)}><Play />選択に戻る：{p.title}</button>;
  return (
    <div class="overlay" style={{ zIndex: 95 }}>
      <div class="modal lf-ask" role="dialog" aria-modal="true" aria-labelledby="lf-ask-t">
        <div class="modal-body">
          <div class="cat">{p.icon ?? '人生の選択'}・{game.life.age}歳</div>
          <h2 id="lf-ask-t">{p.title}</h2>
          <p>{p.body}</p>
          <div class="lf-opts">
            {p.opts.map((o, i) => (
              <button class="lf-opt" disabled={!!o.disabled} onClick={() => { const e = game.life.choose(i); if (e) toast(e, 'neg'); }}>
                <b>{o.label}</b>
                {(o.disabled || o.sub) && <span>{o.disabled ?? o.sub}</span>}
              </button>
            ))}
          </div>
          <div class="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
            <button class="btn sm ghost" onClick={() => setMin(true)}>あとで決める（画面を見てから）</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** 年齢制限でまだ使えない機能の案内 */
export function Locked({ reason }: { reason: string }) {
  return (
    <div class="lf">
      <div class="lf-card lf-lock">
        <Lock />
        <h1>まだ使えません</h1>
        <p class="sub">{reason}</p>
        <p class="lf-note" style={{ marginTop: 10 }}>時間を進めて年齢が上がると解放されます。</p>
        <a class="btn gold" style={{ marginTop: 16 }} href={hrefOf('/')}>ホームに戻る<ChevronRight /></a>
      </div>
    </div>
  );
}

export const man = (v: number) => (Math.abs(v) >= 100_000_000 ? `${(v / 100_000_000).toFixed(2)}億円` : Math.abs(v) >= 10_000 ? `${Math.round(v / 10_000).toLocaleString()}万円` : `${Math.round(v).toLocaleString()}円`);
