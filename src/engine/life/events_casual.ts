// カジュアルモード専用の選択肢イベント（誕生日に1つ届く。本格モードでは起きない）
// 結果は年齢・能力・家庭・資産・景気・過去の選択で変わり、同じ選択でも成功・失敗がある（p と fail）
// id は保存されるので変えない。金額は基準物価（発生時に物価を掛ける）
import type { Ctx, EvDef } from './events';
import type { StatId } from './data';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** 能力に応じた成功率（d が平均） */
const lv = (k: StatId, d = 50, base = 0.5) => (c: Ctx) => clamp(base + (c.s[k] - d) / 80, 0.08, 0.92);
/** 2つの能力の平均 */
const lv2 = (a: StatId, b: StatId, d = 50, base = 0.5) => (c: Ctx) => clamp(base + ((c.s[a] + c.s[b]) / 2 - d) / 80, 0.08, 0.92);
const rich = (c: Ctx) => c.cls >= 3;
const working = (c: Ctx) => c.fulltime;
const C = (e: Omit<EvDef, 'casual' | 'cd'> & { cd?: number }): EvDef => ({ cd: 48, ...e, casual: true });

export const CASUAL_EVENTS: EvDef[] = [
  // ===== 幼児期・小学生 =====
  C({ id: 'c_toy', t: 'おもちゃ売り場で', b: '欲しいおもちゃを見つけた。親は「誕生日まで待とう」と言っている。', w: 10, a: [3, 7], cat: '成長', opts: [
    { l: '泣いてねだる', p: (c) => 0.25 + c.cls * 0.1, fx: { s: { happy: 4, mental: -1 }, like: -2, text: '根負けした親が買ってくれた' }, fail: { s: { happy: -4 }, like: -2, text: '泣いても買ってもらえなかった' } },
    { l: '誕生日まで待つ', fx: { s: { mental: 2, drive: 1 }, like: 3, text: '誕生日まで待つことにした。我慢を覚えた' } },
    { l: '代わりに絵を描く', fx: { s: { creat: 2.5, happy: 2 }, text: '欲しいおもちゃの絵を描いて満足した' } },
  ] }),
  C({ id: 'c_kinder_fight', t: 'おもちゃの取り合い', b: '幼稚園で友達とおもちゃの取り合いになった。', w: 9, a: [3, 6], cat: '成長', opts: [
    { l: '順番こを提案する', p: lv('comm', 40), fx: { s: { comm: 2.5, happy: 2 }, text: '順番に使うことになり、仲良く遊べた' }, fail: { s: { comm: 1, happy: -1 }, text: '提案したがうまくいかず、先生に仲裁してもらった' } },
    { l: '譲ってあげる', fx: { s: { mental: 1.5, comm: 1 }, text: 'おもちゃを譲ってあげた。先生にほめられた' } },
    { l: '最後まで離さない', p: 0.5, fx: { s: { drive: 1.5, comm: -1 }, text: '最後までおもちゃを離さなかった' }, fail: { s: { happy: -3, comm: -1 }, text: 'けんかになって泣いてしまった' } },
  ] }),
  C({ id: 'c_swim_pool', t: 'はじめてのプール', b: '夏のプールで、顔をつけるのがこわい。', w: 8, a: [4, 8], once: true, cat: '成長', opts: [
    { l: '思いきって潜る', p: lv('drive', 40), fx: { s: { sport: 2.5, drive: 2, happy: 3 }, text: '思いきって潜れた。水が楽しくなった' }, fail: { s: { happy: -2, mental: 1 }, text: '水を飲んでしまった。また今度挑戦しよう' } },
    { l: '浮き輪で遊ぶ', fx: { s: { happy: 3 }, text: '浮き輪で楽しく遊んだ' } },
  ] }),
  C({ id: 'c_free_research', t: '夏休みの自由研究', b: '夏休みの自由研究、何をテーマにしよう。', w: 10, a: [7, 12], cd: 24, cat: '学校', opts: [
    { l: '虫の観察をする', p: lv('intel', 40), fx: { s: { intel: 2, creat: 1.5, happy: 2 }, text: '虫の観察日記が学校で表彰された' }, fail: { s: { intel: 1 }, text: '観察日記をまとめきれなかったが、楽しかった' } },
    { l: '工作をつくる', p: lv('creat', 40), fx: { s: { creat: 3, happy: 3 }, text: '工作が廊下に飾られた' }, fail: { s: { creat: 1 }, text: '工作は途中で壊れてしまった' } },
    { l: '最終日にまとめてやる', p: 0.4, fx: { s: { drive: -1, happy: 1 }, text: 'ぎりぎりで間に合わせた' }, fail: { s: { happy: -3, stress: 5 }, text: '最終日に泣きながら仕上げた' } },
  ] }),
  C({ id: 'c_class_rep', t: '学級委員の選挙', b: 'クラスで学級委員を決めることになった。', w: 8, a: [8, 15], cd: 36, cat: '学校', opts: [
    { l: '立候補する', p: lv2('comm', 'drive', 45), fx: { s: { comm: 3, drive: 3, happy: 4 }, text: '学級委員に選ばれた' }, fail: { s: { mental: 2, happy: -2 }, text: '立候補したが、選ばれなかった。挑戦できたことは収穫' } },
    { l: '友達を推薦する', fx: { s: { comm: 1.5 }, friend: 3, text: '友達を推薦した。友達が学級委員になった' } },
    { l: '目立たないようにする', fx: { s: { stress: -1 }, text: '今回は見送った' } },
  ] }),
  C({ id: 'c_game_time', t: 'ゲームの時間', b: '新しいゲームにはまって、宿題が手つかずだ。', w: 10, a: [8, 17], cd: 30, cat: '日常', opts: [
    { l: '宿題を先に終わらせる', fx: { s: { acad: 1.5, drive: 1.5, happy: -1 }, text: '宿題を先に終わらせてから遊んだ' } },
    { l: 'もう少しだけ遊ぶ', p: 0.5, fx: { s: { happy: 4 }, text: '少し遊んでから宿題もできた' }, fail: { s: { acad: -1, happy: -2 }, like: -3, text: '遊びすぎて親に怒られた' } },
    { l: 'ゲームを作ってみたくなる', p: lv('intel', 50), fx: { s: { intel: 2, creat: 2 }, skill: [['prog', 8]], text: 'ゲーム作りに興味を持ち、簡単なプログラムを書いた' }, fail: { s: { creat: 1 }, text: 'ゲーム作りは難しかったが、仕組みに興味がわいた' } },
  ] }),
  C({ id: 'c_bully', t: '友達が困っている', b: 'クラスで友達が仲間はずれにされている。', w: 7, a: [8, 15], cd: 60, cat: '学校', opts: [
    { l: '声をかける', p: lv2('comm', 'mental', 45, 0.6), fx: { s: { mental: 2, comm: 2, happy: 2 }, friend: 6, text: '声をかけ続けた。その友達とは親友になった' }, fail: { s: { stress: 6, mental: 2 }, text: '自分も少し居心地が悪くなったが、後悔はない' } },
    { l: '先生に相談する', fx: { s: { mental: 1.5 }, text: '先生に相談した。クラスの空気が少し変わった' } },
    { l: '見て見ぬふりをする', fx: { s: { happy: -3, mental: -1 }, text: '何もできなかった。心に引っかかっている' } },
  ] }),
  C({ id: 'c_allowance_use', t: 'お年玉の使い道', b: 'お年玉が貯まってきた。どう使おう。', w: 9, a: [7, 15], cd: 24, cat: 'お金', opts: [
    { l: '全部貯金する', fx: { s: { finlit: 2.5 }, text: 'お年玉を全部貯金した' } },
    { l: '欲しかった物を買う', fx: { cash: -10000, s: { happy: 5 }, text: '欲しかった物を買った' } },
    { l: '半分を家族へのプレゼントに', fx: { cash: -5000, s: { happy: 3, comm: 1 }, like: 5, text: '家族にプレゼントを贈った。喜んでくれた' } },
  ] }),
  C({ id: 'c_sports_team', t: 'スポーツチームの勧誘', b: '地域のスポーツチームから誘われた。練習は週3回。', w: 8, a: [7, 13], once: true, cat: '成長', opts: [
    { l: '入る', p: lv('sport', 40), fx: { s: { sport: 4, stamina: 3, comm: 1.5, acad: -0.5 }, text: 'チームに入り、レギュラーになった' }, fail: { s: { sport: 2, stamina: 2, happy: -1 }, text: 'チームに入ったが、補欠が続いている' } },
    { l: '勉強を優先する', fx: { s: { acad: 1.5 }, text: '勉強を優先して断った' } },
  ] }),
  C({ id: 'c_science_fair', t: '科学コンテスト', b: '先生から、科学コンテストに出てみないかと言われた。', w: 6, a: [10, 17], cd: 60, cond: (c) => c.s.intel > 45, cat: '学校', opts: [
    { l: '出場する', p: lv2('intel', 'creat', 55), fx: { s: { intel: 3, creat: 2, happy: 5 }, text: '科学コンテストで入賞した' }, fail: { s: { intel: 1.5, mental: 1 }, text: '入賞は逃したが、研究の楽しさを知った' } },
    { l: '見学だけする', fx: { s: { intel: 1 }, text: '見学に行き、刺激を受けた' } },
  ] }),

  // ===== 中学・高校 =====
  C({ id: 'c_club_captain', t: '部長に推された', b: '部活の仲間から、次の部長をやってほしいと言われた。', w: 7, a: [13, 17], once: true, cond: (c) => c.st.edu.club !== 'none', cat: '学校', opts: [
    { l: '引き受ける', p: lv2('comm', 'drive', 45), fx: { s: { comm: 3, drive: 3, stress: 4 }, flag: 'captain', text: '部長として部をまとめた。大会で結果も出た' }, fail: { s: { stress: 8, mental: 2 }, text: '部長を引き受けたが、まとめるのに苦労した' } },
    { l: '副部長として支える', fx: { s: { comm: 1.5 }, text: '副部長として部長を支えた' } },
  ] }),
  C({ id: 'c_crush_teen', t: '気になる人', b: '同じクラスに、気になる人がいる。', w: 9, a: [13, 18], cd: 30, cond: (c) => !c.partner, cat: '恋愛', opts: [
    { l: '思いきって告白する', p: (c) => clamp(0.2 + c.s.looks / 200 + c.s.comm / 200, 0.1, 0.85), fx: { s: { happy: 8, comm: 1 }, text: '告白したらOKをもらえた。毎日が楽しい' }, fail: { s: { happy: -6, mental: 2 }, text: '告白したが、ふられてしまった' } },
    { l: '友達として仲良くなる', fx: { s: { comm: 1.5, happy: 2 }, text: '友達として仲良くなった' } },
    { l: '勉強に集中する', fx: { s: { acad: 1.5 }, text: '気持ちはしまっておいて、勉強に集中した' } },
  ] }),
  C({ id: 'c_phone', t: 'はじめてのスマホ', b: 'クラスのみんながスマホを持っている。親に頼んでみる？', w: 9, a: [11, 15], once: true, cat: '日常', opts: [
    { l: '使い方のルールを提案して頼む', p: (c) => clamp(0.45 + c.cls * 0.08, 0.3, 0.9), fx: { s: { comm: 2, happy: 4 }, like: 2, text: 'ルールを守る約束で、スマホを買ってもらえた' }, fail: { s: { happy: -2 }, text: '「高校生になってから」と言われた' } },
    { l: 'まだいらない', fx: { s: { acad: 1, creat: 1 }, text: 'スマホなしで過ごした。読書の時間が増えた' } },
  ] }),
  C({ id: 'c_study_abroad_hs', t: '短期留学の案内', b: '学校で、夏休みの2週間の短期留学の案内があった。', w: 6, a: [14, 17], once: true, cat: '学校', opts: [
    { l: '行きたいと頼む', p: (c) => (rich(c) ? 0.85 : 0.35), fx: { s: { comm: 3, intel: 1.5, happy: 6 }, skill: [['english', 40]], text: '短期留学に行った。世界の広さを知った' }, fail: { s: { happy: -2 }, text: '費用が高く、今回はあきらめた' } },
    { l: '国内のサマーキャンプにする', fx: { s: { comm: 2, happy: 3 }, text: 'サマーキャンプで新しい友達ができた' } },
  ] }),
  C({ id: 'c_parttime_choice', t: 'アルバイトを始める？', b: '先輩から、アルバイトをしないかと誘われた。', w: 8, a: [16, 21], once: true, cond: (c) => !c.job, cat: '仕事', opts: [
    { l: 'コンビニで働く', fx: { cash: 60000, s: { comm: 1.5, stress: 2 }, skill: [['service', 20]], text: '数か月アルバイトをして6万円を稼いだ' } },
    { l: '塾講師をする', p: lv('acad', 55), fx: { cash: 100000, s: { comm: 2, acad: 1 }, skill: [['comm', 15]], text: '塾講師として生徒を教えた。10万円を稼いだ' }, fail: { cash: 20000, s: { stress: 4 }, text: '塾講師の採用試験に落ちた。短期の仕事だけした' } },
    { l: '勉強に専念する', fx: { s: { acad: 1.5 }, text: '勉強に専念した' } },
  ] }),
  C({ id: 'c_school_festival', t: '文化祭の出し物', b: '文化祭でクラスの出し物を決める。', w: 9, a: [13, 18], cd: 24, cat: '学校', opts: [
    { l: '劇の主役に立候補', p: lv2('comm', 'looks', 45), fx: { s: { comm: 3, happy: 6 }, friend: 3, text: '劇の主役をやりきった。大きな拍手をもらった' }, fail: { s: { happy: -2, mental: 2 }, text: '主役は別の人に。裏方として支えた' } },
    { l: '模擬店で売上1位を狙う', p: lv2('drive', 'creat', 45), fx: { cash: 3000, s: { drive: 2, comm: 1.5, happy: 4 }, text: '模擬店が売上1位になった' }, fail: { s: { stress: 3 }, text: '模擬店は思ったほど売れなかった' } },
    { l: '裏方で支える', fx: { s: { comm: 1, creat: 1.5 }, text: '裏方として準備を支えた' } },
  ] }),
  C({ id: 'c_mock_exam', t: '模試の結果', b: '模試の結果が返ってきた。志望校には少し届かない。', w: 9, a: [15, 19], cd: 18, cond: (c) => c.stage === 'hs' || c.stage === 'ronin', cat: '受験', opts: [
    { l: '志望校を上げて追い込む', p: lv('drive', 50), fx: { s: { acad: 3, stress: 8 }, text: '猛勉強で成績が伸びた' }, fail: { s: { acad: 1, stress: 10, health: -2 }, text: '追い込みすぎて体調を崩した' } },
    { l: '自分のペースを守る', fx: { s: { acad: 1.5, stress: -2 }, text: '自分のペースで勉強を続けた' } },
    { l: '塾の個別指導を頼む', need: 80000, p: 0.75, fx: { cash: -80000, s: { acad: 3 }, text: '個別指導で苦手科目を克服した' }, fail: { cash: -80000, s: { acad: 1 }, text: '個別指導を受けたが、あまり伸びなかった' } },
  ] }),
  C({ id: 'c_youtuber', t: '動画を投稿してみる？', b: '友達と撮った動画が面白いと評判だ。', w: 6, a: [13, 30], once: true, cat: '日常', opts: [
    { l: '投稿を続ける', p: lv('creat', 55, 0.35), fx: { cash: 50000, s: { creat: 3, happy: 6, comm: 1.5 }, skill: [['video', 30]], text: '動画が話題になり、広告収入が少し入った' }, fail: { s: { creat: 2, happy: -1 }, skill: [['video', 15]], text: '再生回数は伸びなかったが、編集の腕は上がった' } },
    { l: '思い出として残す', fx: { s: { happy: 2 }, friend: 2, text: '動画は友達との思い出になった' } },
  ] }),

  // ===== 大学・若手 =====
  C({ id: 'c_univ_circle', t: 'サークルの勧誘', b: '大学のサークルの勧誘がすごい。', w: 10, a: [18, 20], once: true, cond: (c) => c.stage === 'univ', cat: '学校', opts: [
    { l: 'テニスサークル', fx: { s: { sport: 2, comm: 2.5, happy: 4 }, friend: 4, text: 'テニスサークルに入り、友達が増えた' } },
    { l: '起業サークル', p: lv('drive', 50), fx: { s: { drive: 3, finlit: 2 }, skill: [['marketing', 20], ['mgmt', 10]], text: '起業サークルでビジネスの基礎を学んだ' }, fail: { s: { stress: 3, drive: 1 }, text: '起業サークルは意識が高すぎて合わなかった' } },
    { l: 'ボランティア団体', fx: { s: { comm: 2, mental: 2, happy: 3 }, text: 'ボランティア活動で人の役に立つ喜びを知った' } },
    { l: '入らずに勉強とバイト', fx: { cash: 100000, s: { acad: 1 }, text: 'バイトと勉強に打ち込んだ' } },
  ] }),
  C({ id: 'c_intern', t: 'インターンシップ', b: '気になる企業のインターンシップの募集があった。', w: 9, a: [19, 22], once: true, cond: (c) => c.stage === 'univ', cat: '仕事', opts: [
    { l: '大企業に応募する', p: lv2('comm', 'acad', 55), fx: { s: { comm: 2, drive: 2 }, flag: 'intern', skill: [['office', 30]], text: '大企業のインターンに参加した。就職活動で有利になりそうだ' }, fail: { s: { mental: 2, happy: -2 }, text: '選考で落ちた。面接の練習になった' } },
    { l: 'ベンチャーで長期インターン', fx: { cash: 200000, s: { drive: 3 }, flag: 'intern', skill: [['marketing', 30], ['pm', 15]], text: 'ベンチャーで半年働いた。給料も出た' } },
    { l: '学業に集中する', fx: { s: { acad: 2 }, text: '学業に集中した' } },
  ] }),
  C({ id: 'c_first_salary', t: 'はじめての給料', b: '社会人になって、はじめての給料が出た。', w: 12, a: [18, 26], once: true, cond: working, cat: 'お金', opts: [
    { l: '親にプレゼントを贈る', fx: { cash: -30000, s: { happy: 4 }, like: 8, text: '親に食事をごちそうした。とても喜んでくれた' } },
    { l: '貯金・投資にまわす', fx: { s: { finlit: 2 }, act: 'invest', arg: 0.2, text: '最初の給料の一部を投資にまわした' } },
    { l: '自分へのごほうび', fx: { cash: -50000, s: { happy: 6 }, text: '欲しかった物を自分へのごほうびに買った' } },
  ] }),
  C({ id: 'c_roommate', t: 'ルームシェアの誘い', b: '友人から、家賃を折半してルームシェアしないかと誘われた。', w: 6, a: [19, 30], once: true, cond: (c) => c.indep, cat: '暮らし', opts: [
    { l: 'ルームシェアする', p: lv('comm', 45, 0.6), fx: { cash: 150000, s: { comm: 2, happy: 3 }, friend: 5, text: 'ルームシェアで家賃が浮き、楽しく暮らせた' }, fail: { s: { stress: 8, happy: -3 }, friend: -5, text: '生活習慣の違いでもめて、1年で解消した' } },
    { l: '一人暮らしを続ける', fx: { s: { mental: 1 }, text: '一人の気楽さを選んだ' } },
  ] }),
  C({ id: 'c_overtime', t: '繁忙期', b: '会社が繁忙期で、残業が続いている。', w: 9, a: [20, 64], cd: 36, cond: working, cat: '仕事', opts: [
    { l: '全力で乗り切る', p: lv2('stamina', 'mental', 45, 0.6), fx: { payM: 0.5, s: { drive: 2, stress: 8 }, act: 'raise', arg: 0.02, text: '繁忙期を乗り切った。残業代と評価が上がった' }, fail: { payM: 0.3, s: { health: -6, stress: 12 }, text: '無理がたたって体調を崩した' } },
    { l: '定時で帰る日をつくる', fx: { s: { stress: -3, happy: 2 }, text: '週に1日は定時で帰ると決めた' } },
    { l: '上司に人員の追加を相談', p: lv('comm', 50), fx: { s: { comm: 2, stress: -2 }, text: '相談が通り、応援が来た' }, fail: { s: { stress: 4 }, text: '相談したが、状況は変わらなかった' } },
  ] }),
  C({ id: 'c_job_offer', t: '転職の誘い', b: 'いまより年収が100万円ほど高い会社から誘いが来た。ただし、残業は増えそうだ。', w: 9, a: [24, 58], cd: 60, cond: working, cat: '仕事', big: false, opts: [
    { l: '転職する', p: lv2('comm', 'drive', 45, 0.7), fx: { act: 'switchJob', arg: 0.18, s: { stress: 6, drive: 2 }, text: '思いきって転職した' }, fail: { s: { stress: 8, happy: -3 }, text: '内定が取り消しになった。いまの会社に残ることに' } },
    { l: 'いまの会社に残る', fx: { s: { mental: 1, stress: -1 }, text: '今の会社でキャリアを積むことにした' } },
    { l: '今の会社と条件交渉する', p: lv('comm', 55, 0.45), fx: { act: 'raise', arg: 0.08, s: { comm: 2 }, text: '誘いを材料に交渉し、給料が上がった' }, fail: { s: { stress: 5 }, text: '交渉は不調。少し気まずくなった' } },
  ] }),
  C({ id: 'c_promotion_test', t: '昇進試験', b: '上司から、昇進試験を受けてみないかと言われた。', w: 9, a: [27, 58], cd: 48, cond: working, cat: '仕事', opts: [
    { l: '受ける', p: lv2('intel', 'drive', 50), fx: { act: 'raise', arg: 0.1, s: { happy: 5, stress: 4 }, text: '昇進試験に合格し、給料が上がった' }, fail: { s: { happy: -4, mental: 2 }, text: '昇進試験は不合格。次の機会を待とう' } },
    { l: '今回は見送る', fx: { s: { stress: -2 }, text: '今回は見送った' } },
  ] }),
  C({ id: 'c_side_job', t: '副業のチャンス', b: '知り合いから、週末だけの仕事を頼まれた。', w: 8, a: [22, 65], cd: 48, cond: working, cat: '仕事', opts: [
    { l: '引き受ける', p: lv('stamina', 40, 0.65), fx: { cash: 400000, s: { stress: 6 }, skill: [['sales', 15]], text: '週末の仕事で年40万円を稼いだ' }, fail: { cash: 100000, s: { health: -4, stress: 10 }, text: '本業と両立できず、途中で降りた' } },
    { l: '断って休む', fx: { s: { stress: -3, happy: 1 }, text: '週末は休むことにした' } },
  ] }),
  C({ id: 'c_layoff_rumor', t: 'リストラのうわさ', b: '会社の業績が悪く、希望退職を募るといううわさが広がっている。', w: 7, a: [30, 62], cd: 72, cond: (c) => c.fulltime && c.recession, cat: '仕事', big: true, opts: [
    { l: '希望退職に応じる（退職金が上乗せ）', fx: { payM: 8, act: 'quit', s: { stress: 6 }, text: '希望退職に応じた。上乗せの退職金を受け取った' } },
    { l: '残って成果を出す', p: lv('drive', 50, 0.65), fx: { s: { drive: 2, stress: 5 }, act: 'raise', arg: 0.03, text: '会社に残り、成果を出して評価を守った' }, fail: { s: { stress: 10, happy: -4 }, text: '会社に残ったが、給料は下がった' } },
    { l: 'こっそり転職活動をする', p: lv2('comm', 'intel', 50, 0.5), fx: { act: 'switchJob', arg: 0.05, text: '別の会社への転職が決まった' }, fail: { s: { stress: 6 }, text: '転職先は見つからなかった' } },
  ] }),
  C({ id: 'c_boss_conflict', t: '上司との意見の違い', b: '会議で上司の方針に疑問を感じた。', w: 8, a: [23, 60], cd: 48, cond: working, cat: '仕事', opts: [
    { l: 'はっきり意見を言う', p: lv2('comm', 'intel', 50), fx: { s: { comm: 2, drive: 2 }, act: 'raise', arg: 0.03, text: '意見が採用され、上司からの評価が上がった' }, fail: { s: { stress: 8, happy: -3 }, text: '意見がぶつかり、気まずくなった' } },
    { l: '別案を資料にまとめる', p: lv('intel', 50, 0.6), fx: { s: { intel: 1.5 }, skill: [['office', 15]], text: '資料が評価された' }, fail: { s: { stress: 2 }, text: '資料は読まれなかった' } },
    { l: '方針に従う', fx: { s: { stress: 2 }, text: '方針に従った' } },
  ] }),
  C({ id: 'c_mentor', t: '後輩の指導', b: '新人の指導を任された。', w: 8, a: [25, 60], cd: 60, cond: working, cat: '仕事', opts: [
    { l: '丁寧に教える', p: lv('comm', 45, 0.65), fx: { s: { comm: 2.5, happy: 3 }, skill: [['leadership', 25]], text: '後輩が育ち、頼られる存在になった' }, fail: { s: { stress: 5 }, text: '後輩とうまくかみ合わなかった' } },
    { l: '自分の仕事を優先する', fx: { s: { drive: 1 }, text: '最低限の指導にとどめた' } },
  ] }),
  C({ id: 'c_mba', t: '社会人大学院', b: '仕事をしながら通える大学院がある。学費は高いが、キャリアには有利そうだ。', w: 5, a: [26, 50], once: true, cond: working, cat: '仕事', opts: [
    { l: '通う（学費200万円）', need: 2_000_000, p: lv2('intel', 'drive', 50, 0.7), fx: { cash: -2_000_000, s: { intel: 3, stress: 10 }, act: 'raise', arg: 0.12, skill: [['mgmt', 80], ['corpfin', 60]], text: '大学院を修了した。昇給にもつながった' }, fail: { cash: -1_000_000, s: { stress: 12, happy: -4 }, text: '仕事との両立が難しく、途中で退学した' } },
    { l: 'オンライン講座で学ぶ', fx: { cash: -50000, s: { intel: 1.5 }, skill: [['mgmt', 25]], text: 'オンライン講座で経営を学んだ' } },
    { l: '今はやめておく', fx: {}, },
  ] }),

  // ===== 恋愛・結婚・家族 =====
  C({ id: 'c_blind_date', t: '友人の紹介', b: '友人が「会わせたい人がいる」と言っている。', w: 8, a: [22, 45], cd: 36, cond: (c) => !c.partner && !c.married, cat: '恋愛', opts: [
    { l: '会ってみる', p: (c) => clamp(0.25 + c.s.comm / 220 + c.s.looks / 220, 0.15, 0.8), fx: { s: { happy: 6 }, flag: 'blindOk', text: '紹介された人と意気投合した。連絡を取り合っている' }, fail: { s: { happy: -2 }, text: '会ってみたが、価値観が合わなかった' } },
    { l: '今は仕事に集中したい', fx: { s: { drive: 1 }, text: '今回は断った' } },
  ] }),
  C({ id: 'c_anniv', t: '記念日', b: '大切な人との記念日が近い。', w: 9, a: [18, 90], cd: 24, cond: (c) => c.partner || c.married, cat: '恋愛', opts: [
    { l: '手作りでお祝い', p: lv('creat', 40, 0.65), fx: { s: { happy: 4 }, bond: 8, text: '手作りのお祝いをとても喜んでくれた' }, fail: { s: { happy: 1 }, bond: 3, text: '料理は少し失敗したが、気持ちは伝わった' } },
    { l: '高級レストランへ', need: 50000, fx: { cash: -50000, s: { happy: 5 }, bond: 7, text: '特別なディナーで記念日を祝った' } },
    { l: '仕事で忘れてしまう', fx: { s: { happy: -2 }, bond: -10, text: '記念日を忘れてしまい、気まずい空気に' } },
  ] }),
  C({ id: 'c_in_laws', t: '義実家との付き合い', b: '配偶者の実家から、週末に来てほしいと言われた。', w: 7, a: [25, 70], cd: 36, cond: (c) => c.married, cat: '家族', opts: [
    { l: '喜んで行く', p: lv('comm', 40, 0.7), fx: { s: { comm: 1.5 }, bond: 5, text: '義実家で楽しく過ごした' }, fail: { s: { stress: 4 }, bond: 2, text: '少し気疲れしたが、配偶者は喜んでいた' } },
    { l: '用事があると断る', fx: { s: { stress: -1 }, bond: -4, text: '今回は断った' } },
  ] }),
  C({ id: 'c_kid_school', t: '子どもの進路相談', b: '子どもから、将来やりたいことの相談を受けた。', w: 8, a: [35, 70], cd: 48, cond: (c) => c.kids > 0, cat: '子育て', opts: [
    { l: '好きなことを応援する', fx: { kidsHappy: 8, s: { happy: 3 }, text: '子どもの夢を応援することにした' } },
    { l: '安定した道をすすめる', p: 0.5, fx: { kidsHappy: 2, text: '子どもは安定した道を選んだ' }, fail: { kidsHappy: -6, text: '子どもと意見が合わず、口げんかになった' } },
    { l: '一緒に調べて考える', fx: { kidsHappy: 5, s: { intel: 0.5 }, text: '子どもと一緒に進路を調べた' } },
  ] }),
  C({ id: 'c_kid_lesson', t: '子どもの習い事', b: '子どもが習い事をしたいと言っている。', w: 8, a: [25, 60], cd: 36, cond: (c) => c.kids > 0, cat: '子育て', opts: [
    { l: 'やらせてあげる（年12万円）', need: 120000, fx: { cash: -120000, kidsHappy: 6, text: '子どもが習い事を始めた。楽しそうだ' } },
    { l: '家で一緒に練習する', fx: { kidsHappy: 4, s: { happy: 2, stress: 2 }, text: '家で一緒に練習した' } },
    { l: '今は我慢してもらう', fx: { kidsHappy: -4, text: '習い事は少し先にした' } },
  ] }),
  C({ id: 'c_parent_care', t: '親の介護', b: '親の体が弱ってきた。介護が必要になりそうだ。', w: 6, a: [40, 75], once: true, cond: (c) => c.parents > 0, cat: '家族', big: true, opts: [
    { l: '自宅で介護する', fx: { s: { stress: 12, happy: -3, mental: 3 }, like: 15, payM: -2, text: '親を自宅で介護した。大変だが、親は感謝している' } },
    { l: '施設に入ってもらう（費用）', need: 1_000_000, fx: { cash: -1_000_000, s: { stress: 2 }, like: 4, text: '親に介護施設に入ってもらい、よく面会に行った' } },
    { l: '兄弟姉妹と分担する', p: 0.6, fx: { s: { stress: 5, comm: 1.5 }, like: 8, text: '兄弟姉妹と分担して介護した' }, fail: { s: { stress: 10, happy: -4 }, text: '分担の話し合いがこじれた' } },
  ] }),
  C({ id: 'c_pet_adopt', t: 'ペットを迎える？', b: '保護犬の譲渡会があると聞いた。', w: 6, a: [20, 75], once: true, cond: (c) => c.indep && !c.st.flags.pet, cat: '日常', opts: [
    { l: '迎える', fx: { cash: -50000, s: { happy: 8, stress: -5, health: 1 }, flag: 'pet', text: '保護犬を迎えた。散歩が日課になった' } },
    { l: '寄付だけする', fx: { cash: -10000, s: { happy: 2 }, text: '保護団体に寄付をした' } },
    { l: '今の暮らしでは難しい', fx: {}, },
  ] }),

  // ===== お金・投資 =====
  C({ id: 'c_crash', t: '株式市場の暴落', b: '世界的な金融不安で、株式市場が大きく下がっている。', w: 14, a: [18, 110], cd: 36, cond: (c) => c.recession && c.invest > 100_000, cat: 'お金', big: true, opts: [
    { l: '株式を買い増す', need: 100000, fx: { act: 'invest', arg: 0.3, s: { mental: 1.5, stress: 3 }, text: '下がったところで買い増した' } },
    { l: '保有を続ける', fx: { s: { mental: 1.5 }, text: '慌てずに持ち続けることにした' } },
    { l: '一部売却する', fx: { act: 'sellRisk', arg: 0.3, s: { stress: -2 }, text: '一部を売って、現金を増やした' } },
    { l: 'すべて売却する', fx: { act: 'sellRisk', arg: 1, s: { stress: -4 }, text: '怖くなって、すべて売却した' } },
  ] }),
  C({ id: 'c_boom', t: '好景気の株高', b: '株価がぐんぐん上がっている。周りも投資の話でもちきりだ。', w: 9, a: [18, 110], cd: 48, cond: (c) => c.boom && c.cash > 300_000, cat: 'お金', opts: [
    { l: '流れに乗って投資する', fx: { act: 'invest', arg: 0.4, s: { stress: 2 }, text: '株高の流れに乗って投資した' } },
    { l: '利益を一部確定する', fx: { act: 'sellRisk', arg: 0.2, s: { mental: 1 }, text: '利益の一部を確定した' } },
    { l: '何もしない', fx: { s: { mental: 1 }, text: '周りに流されず、いつも通りにした' } },
  ] }),
  C({ id: 'c_crypto_hype', t: '話題の新しいコイン', b: '同僚が、新しい暗号資産で大もうけしたと話している。', w: 7, a: [20, 70], cd: 60, cond: (c) => c.cash > 300_000, cat: 'お金', opts: [
    { l: '30万円買ってみる', p: 0.35, fx: { cash: 600000, s: { happy: 5 }, text: '値上がりして、30万円が90万円になった' }, fail: { cash: -250000, s: { happy: -5, finlit: 2 }, text: '暴落して、ほとんどなくなった。いい勉強になった' } },
    { l: '仕組みを調べてから考える', fx: { s: { finlit: 2.5 }, text: '仕組みを調べ、手を出さないことにした' } },
    { l: '興味がない', fx: {}, },
  ] }),
  C({ id: 'c_scam', t: 'おいしい投資話', b: '「絶対にもうかる。月利5%保証」という話を持ちかけられた。', w: 7, a: [20, 90], cd: 72, cond: (c) => c.cash > 500_000, cat: 'お金', opts: [
    { l: '100万円出資する', p: 0.05, fx: { cash: 500000, text: 'なぜか本当にもうかった。運がよかっただけだ' }, fail: { cash: -1_000_000, s: { happy: -10, finlit: 4, stress: 10 }, text: '詐欺だった。100万円を失った' } },
    { l: 'きっぱり断る', p: lv('finlit', 30, 0.85), fx: { s: { finlit: 1.5 }, text: '「保証」はあやしいと見抜いて断った' }, fail: { s: { stress: 3 }, text: 'しつこく勧誘されて疲れた' } },
  ] }),
  C({ id: 'c_bonus_use', t: 'ボーナスの使い道', b: '思ったより多めのボーナスが出た。', w: 10, a: [22, 64], cd: 24, cond: working, cat: 'お金', opts: [
    { l: '投資にまわす', fx: { act: 'invest', arg: 0.25, s: { finlit: 1 }, text: 'ボーナスの一部を投資にまわした' } },
    { l: '家族で旅行に行く', need: 200000, fx: { cash: -200000, s: { happy: 7, stress: -8 }, bond: 5, kidsHappy: 5, act: 'travel', text: '家族で旅行に行った' } },
    { l: '欲しかった物を買う', fx: { cash: -100000, s: { happy: 5 }, text: '欲しかった物を買った' } },
    { l: '貯金する', fx: { s: { mental: 1 }, text: '貯金にまわした' } },
  ] }),
  C({ id: 'c_car', t: '車を買い替える？', b: '車があれば生活が便利になる。', w: 7, a: [24, 75], cd: 96, cond: (c) => c.indep && c.cash > 1_000_000 && !!c.st.flags.license, cat: 'お金', opts: [
    { l: '新車を買う（300万円）', need: 3_000_000, fx: { cash: -3_000_000, s: { happy: 6 }, text: '新車を買った。週末のドライブが楽しみ' } },
    { l: '中古車にする（100万円）', need: 1_000_000, p: 0.8, fx: { cash: -1_000_000, s: { happy: 4 }, text: '状態のいい中古車を見つけた' }, fail: { cash: -1_300_000, s: { happy: -2 }, text: '中古車がすぐ故障し、修理代がかさんだ' } },
    { l: 'カーシェアで十分', fx: { s: { finlit: 1 }, text: '必要なときだけカーシェアを使うことにした' } },
  ] }),
  C({ id: 'c_insurance', t: '保険の見直し', b: '保険の営業から、新しいプランをすすめられた。', w: 7, a: [25, 70], cd: 72, cond: (c) => c.indep, cat: 'お金', opts: [
    { l: 'すすめられるまま加入', fx: { cash: -150000, s: { stress: -1 }, text: '高めの保険に入った' } },
    { l: '自分で比べて選ぶ', p: lv('finlit', 40, 0.7), fx: { cash: 50000, s: { finlit: 2 }, text: '保険を見直して、年5万円節約できた' }, fail: { s: { stress: 2 }, text: '比べてみたが、よく分からなかった' } },
    { l: '加入しない', fx: { s: { finlit: 0.5 }, text: '今の保険で十分と判断した' } },
  ] }),
  C({ id: 'c_inherit_small', t: '親戚の遺産', b: '遠い親戚が亡くなり、少しだけ遺産を受け取ることになった。', w: 4, a: [30, 80], once: true, cat: 'お金', opts: [
    { l: '投資にまわす', fx: { cash: 1_000_000, act: 'invest', arg: 0.3, text: '受け取った遺産を投資にまわした' } },
    { l: '家のローン・借金を返す', fx: { cash: 1_000_000, s: { stress: -4 }, text: '遺産を受け取り、生活に余裕ができた' } },
    { l: '寄付する', fx: { s: { happy: 6, mental: 2 }, text: '遺産を寄付した。心が晴れやかだ' } },
  ] }),

  // ===== 健康・暮らし =====
  C({ id: 'c_checkup', t: '健康診断の結果', b: '健康診断で「要経過観察」の項目があった。', w: 9, a: [30, 90], cd: 36, cat: '健康', opts: [
    { l: '生活習慣を変える', p: lv('drive', 40, 0.65), fx: { s: { health: 6, stress: -2 }, text: '食事と運動を見直し、数値がよくなった' }, fail: { s: { health: 2 }, text: '少しは頑張ったが、長続きしなかった' } },
    { l: '精密検査を受ける', fx: { cash: -30000, s: { health: 3 }, flag: 'checkup', text: '精密検査を受けた。大事には至らなかった' } },
    { l: '気にしない', p: 0.7, fx: { text: '特に問題はなかった' }, fail: { s: { health: -8, happy: -4 }, text: '放っておいたら悪化してしまった' } },
  ] }),
  C({ id: 'c_burnout', t: '燃え尽きそう', b: '最近、何をしても楽しくない。疲れがとれない。', w: 9, a: [20, 70], cd: 36, cond: (c) => c.s.stress > 60, cat: '健康', opts: [
    { l: '休暇を取る', fx: { s: { stress: -18, happy: 4, health: 2 }, text: '長めの休暇を取った。心が軽くなった' } },
    { l: 'カウンセリングを受ける', fx: { cash: -30000, s: { stress: -12, mental: 3 }, text: 'カウンセリングを受けて、気持ちが整理できた' } },
    { l: 'このまま頑張る', p: lv('mental', 50, 0.4), fx: { s: { mental: 2 }, text: 'なんとか乗り切った' }, fail: { s: { health: -10, happy: -8 }, text: '体調を崩し、しばらく休むことになった' } },
  ] }),
  C({ id: 'c_marathon', t: 'マラソン大会', b: '市民マラソンの参加者を募集している。', w: 7, a: [20, 70], cd: 48, cat: '健康', opts: [
    { l: 'フルマラソンに挑戦', p: lv2('stamina', 'drive', 45), fx: { s: { stamina: 4, health: 3, happy: 6, mental: 2 }, text: 'フルマラソンを完走した' }, fail: { s: { stamina: 2, happy: -2 }, text: '途中で棄権した。来年こそ' } },
    { l: '10キロの部に出る', fx: { s: { stamina: 2, health: 2, happy: 3 }, text: '10キロを走りきった' } },
    { l: '応援に行く', fx: { s: { happy: 1 }, text: '沿道で応援した' } },
  ] }),
  C({ id: 'c_move_city', t: '引っ越しの誘い', b: '地方の自然豊かな町への移住を考えている人の話を聞いた。', w: 5, a: [28, 70], once: true, cond: (c) => c.indep, cat: '暮らし', opts: [
    { l: '移住を体験してみる', fx: { cash: -100000, s: { happy: 4, stress: -6 }, text: '1か月の移住体験をした。暮らしの選択肢が広がった' } },
    { l: '都会の便利さを選ぶ', fx: { s: { drive: 0.5 }, text: '今の暮らしを続けることにした' } },
  ] }),
  C({ id: 'c_volunteer', t: '地域のボランティア', b: '災害の後片付けのボランティアを募集している。', w: 7, a: [16, 80], cd: 60, cat: '日常', opts: [
    { l: '参加する', fx: { s: { comm: 2, mental: 2, happy: 4, stamina: -1 }, flag: 'volunteer', text: 'ボランティアに参加した。たくさん感謝された' } },
    { l: '寄付をする', fx: { cash: -10000, s: { happy: 2 }, text: '義援金を寄付した' } },
    { l: '今回は見送る', fx: {}, },
  ] }),
  C({ id: 'c_reunion', t: '同窓会の案内', b: '学生時代の同窓会の案内が届いた。', w: 8, a: [25, 85], cd: 60, cat: '人脈', opts: [
    { l: '出席する', fx: { cash: -10000, s: { happy: 4, comm: 1 }, friend: 6, text: '同窓会で旧友と再会し、話がはずんだ' } },
    { l: '幹事を引き受ける', p: lv('comm', 45, 0.7), fx: { cash: -10000, s: { comm: 3, happy: 5 }, friend: 10, text: '幹事として同窓会を盛り上げた' }, fail: { s: { stress: 6 }, text: '幹事の準備が大変だった' } },
    { l: '欠席する', fx: {}, },
  ] }),
  C({ id: 'c_lottery_ticket', t: '宝くじ売り場の前で', b: '年末の宝くじ売り場に長い列ができている。', w: 6, a: [20, 100], cd: 48, cond: (c) => c.cash > 30_000, cat: 'お金', opts: [
    { l: '10枚だけ買う', p: 0.04, fx: { cash: 97000, s: { happy: 6 }, text: '10万円が当たった！' }, fail: { cash: -3000, text: '当たったのは300円だった' } },
    { l: '買わずに貯金', fx: { s: { finlit: 0.5 }, text: '夢より貯金を選んだ' } },
  ] }),

  // ===== 起業・独立 =====
  C({ id: 'c_startup_idea', t: '事業のアイデア', b: '仕事の中で、新しいサービスのアイデアを思いついた。', w: 6, a: [25, 60], cd: 96, cond: (c) => c.fulltime && c.s.drive > 45, cat: '仕事', opts: [
    { l: '会社の新規事業として提案', p: lv2('comm', 'creat', 50), fx: { act: 'raise', arg: 0.06, s: { drive: 2, happy: 5 }, text: '提案が通り、新規事業のリーダーになった' }, fail: { s: { mental: 2, happy: -2 }, text: '提案は見送られた' } },
    { l: '週末に試しに作ってみる', p: lv('creat', 50, 0.4), fx: { cash: 300000, s: { creat: 3, drive: 3 }, text: '週末に作ったサービスで少し収入が出た' }, fail: { s: { stress: 4, creat: 1 }, text: '形にはならなかったが、経験になった' } },
    { l: 'アイデアを温めておく', fx: {}, },
  ] }),
  C({ id: 'c_headhunt', t: 'ヘッドハンティング', b: 'あなたの実績を知った会社から、管理職として来てほしいと声がかかった。', w: 5, a: [32, 60], cd: 96, cond: (c) => c.fulltime && c.s.drive + c.s.comm > 110, cat: '仕事', big: true, opts: [
    { l: '移る（年収大幅アップ）', p: 0.8, fx: { act: 'switchJob', arg: 0.35, s: { stress: 8, happy: 4 }, text: '管理職として新しい会社に移った' }, fail: { s: { stress: 6 }, text: '最終面接で条件が合わなかった' } },
    { l: '今の会社に恩がある', fx: { s: { mental: 1 }, act: 'raise', arg: 0.03, text: '今の会社に残った。会社も評価してくれた' } },
  ] }),

  // ===== 老後 =====
  C({ id: 'c_retire_plan', t: '退職後の過ごし方', b: '定年が見えてきた。退職後はどう過ごそう。', w: 9, a: [58, 66], once: true, cat: '老後', opts: [
    { l: '再雇用で働き続ける', fx: { s: { drive: 1 }, flag: 'rehire', text: '退職後も再雇用で働くことにした' } },
    { l: '趣味と旅行を楽しむ', fx: { s: { happy: 5 }, act: 'hobby', text: '退職後は趣味と旅行を楽しむと決めた' } },
    { l: '地域活動に参加する', fx: { s: { comm: 2, happy: 3 }, flag: 'volunteer', text: '地域活動に参加することにした' } },
  ] }),
  C({ id: 'c_grandkid', t: '孫からのお願い', b: '孫が「おじいちゃん・おばあちゃん、これ買って」とねだっている。', w: 7, a: [55, 100], cd: 24, cond: (c) => c.st.people.some((p) => p.rel === 'child' && p.alive && (p.grand ?? 0) > 0), cat: '家族', opts: [
    { l: '買ってあげる', fx: { cash: -20000, s: { happy: 5 }, text: '孫に買ってあげた。満面の笑みだった' } },
    { l: '一緒に作る', fx: { s: { happy: 6, creat: 1 }, text: '孫と一緒に工作をした' } },
    { l: '誕生日まで待とうね', fx: { s: { happy: 1 }, text: '誕生日の約束をした' } },
  ] }),
  C({ id: 'c_old_friend', t: '昔の友人からの手紙', b: '何十年も会っていない友人から手紙が届いた。', w: 6, a: [55, 105], cd: 60, cat: '老後', opts: [
    { l: '会いに行く', fx: { cash: -30000, s: { happy: 7, mental: 2 }, friend: 8, text: '昔の友人と再会し、語り明かした' } },
    { l: '返事を書く', fx: { s: { happy: 3 }, text: '心をこめて返事を書いた' } },
  ] }),
  C({ id: 'c_downsizing', t: '住まいの見直し', b: '子どもが独立して、家が広く感じる。', w: 6, a: [60, 95], once: true, cond: (c) => c.indep, cat: '暮らし', opts: [
    { l: '小さな家に住み替える', fx: { cash: 1_000_000, s: { happy: 2, stress: -3 }, text: 'コンパクトな住まいに移り、管理が楽になった' } },
    { l: '今の家に住み続ける', fx: { s: { happy: 2 }, text: '思い出の家に住み続けることにした' } },
  ] }),
  C({ id: 'c_endnote', t: 'エンディングノート', b: '家族のために、エンディングノートを書いてはどうかと勧められた。', w: 6, a: [65, 110], once: true, cat: '老後', opts: [
    { l: '書いておく', fx: { s: { mental: 2, stress: -3 }, like: 3, kidsHappy: 3, text: 'エンディングノートを書いた。肩の荷が下りた' } },
    { l: 'まだ早い', fx: {}, },
  ] }),
  C({ id: 'c_health_old', t: '足腰の衰え', b: '最近、階段がつらくなってきた。', w: 8, a: [65, 110], cd: 48, cat: '健康', opts: [
    { l: '毎日散歩する', p: lv('drive', 35, 0.75), fx: { s: { health: 5, stamina: 3, happy: 2 }, text: '毎日の散歩で体が軽くなった' }, fail: { s: { health: 1 }, text: '散歩は三日坊主になった' } },
    { l: 'ジムに通う（月1万円）', fx: { cash: -120000, s: { health: 6, stamina: 4 }, text: 'ジムに通い、足腰が強くなった' } },
    { l: '無理しない', fx: { s: { health: -2 }, text: '無理をせず、ゆっくり過ごした' } },
  ] }),
  C({ id: 'c_donate', t: '寄付の依頼', b: '母校から、奨学金のための寄付をお願いされた。', w: 5, a: [50, 110], once: true, cond: (c) => c.net > 20_000_000, cat: 'お金', opts: [
    { l: '100万円を寄付する', fx: { cash: -1_000_000, s: { happy: 8, mental: 2 }, text: '母校の奨学金に寄付した。感謝状が届いた' } },
    { l: '10万円を寄付する', fx: { cash: -100000, s: { happy: 3 }, text: '母校に寄付した' } },
    { l: '今回は見送る', fx: {}, },
  ] }),
];

