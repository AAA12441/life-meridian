// 人生シミュレーションの保存データ（JSON。数値・配列・プレーンオブジェクトのみ）
import type { ClassId, PolicyId, StatId } from './data';

export type LifeMode = 'easy' | 'normal' | 'hard' | 'random';
export type Tone = 'pos' | 'neg' | 'neu' | 'gold';

/** 家族などの登場人物。一度生成したら同じ人物として年を取り続ける */
export interface Person {
  id: number;
  rel: 'father' | 'mother' | 'brother' | 'sister' | 'partner' | 'spouse' | 'ex' | 'child' | 'friend';
  name: string;
  sex: 'm' | 'f';
  /** 生まれた日（ゲーム開始前は負の値） */
  born: number;
  alive: boolean;
  died?: number;
  job: string;
  edu: string;
  /** 年収（円） */
  income: number;
  health: number;
  personality: string;
  /** 好感度・信頼度・親密度（0〜100） */
  like: number; trust: number; close: number;
  /** 兄弟姉妹・友人の進路 */
  stage?: string;
  /** 恋人・配偶者との関係（0〜100） */
  love?: number;
  /** 交際を始めた日・友人になった日 */
  since?: number;
  /** 結婚した日 */
  married?: number;
  /** 配偶者自身の資産（基準物価。プレイヤーの資産とは別） */
  assets?: number;
  /** 配偶者の働き方 */
  work?: 'full' | 'part' | 'home';
  /** 子どもの成長 */
  kid?: Kid;
  /** 既婚・孫（成人した子ども） */
  wed?: number; grand?: number;
}

/** 子どもの成長の記録（プレイヤーが亡くなったあと、この子として続けられる） */
export interface Kid {
  acad: number; intel: number; sport: number; comm: number; health: number; happy: number;
  stage: 'baby' | 'pre' | 'elem' | 'jhs' | 'hs' | 'univ' | 'work' | 'home';
  school: string; priv: boolean; cram: boolean; lesson: boolean;
  /** 大学の種類と、学費を親が出す割合 */
  tier?: string; support: number;
  final: string;
  /** 離婚して相手が育てている */
  withEx?: boolean;
}
/** 先祖（世代交代の記録） */
export interface Ancestor { gen: number; name: string; sex: 'm' | 'f'; born: number; died: number; age: number; net: number; score: number; title: string; job: string }

export interface Household {
  cls: ClassId;
  /** 世帯年収・資産・負債（親のもの。プレイヤーの資産とは別） */
  income: number; assets: number; debt: number;
  housing: string;
  policy: PolicyId;
  /** 親の愛情・家庭の雰囲気（0〜100。経済力とは別） */
  love: number; harmony: number;
  divorced?: boolean;
  /** 失業中の親（回復するまで収入が下がる） */
  jobless?: number[];
}

export interface SchoolRec { name: string; kind: string; start: number; end?: number; result?: 'grad' | 'drop' | 'now' }

export interface Education {
  /** いまの在学先 */
  stage: 'none' | 'pre' | 'elem' | 'jhs' | 'hs' | 'univ' | 'ronin' | 'done';
  school: string;
  priv: boolean;
  /** 学校の偏差値（高校・大学） */
  dev: number;
  /** 学年（1〜） */
  grade: number;
  /** 年間の学費（円・基準物価） */
  fee: number;
  tier?: string;
  major?: string;
  years?: number;
  cram: boolean;
  lessons: string[];
  club: string;
  /** 中学受験をめざしている */
  jhsExam?: boolean;
  /** 志望校（高校 or 大学の tier）と専攻 */
  target?: string;
  targetMajor?: string;
  ronin: number;
  /** 留年の回数 */
  repeat: number;
  /** 最終学歴の表示 */
  final: string;
  /** 貸与奨学金の残高・毎月の返済額・給付型の有無 */
  loan: number; loanPay: number; grant: boolean;
  /** 学費のうち親が出す割合（0〜1）・不足分を奨学金で借りるか */
  support: number; useLoan: boolean;
  /** 模試・定期テストの偏差値の記録 */
  tests: { d: number; dev: number; label: string }[];
  history: SchoolRec[];
}

export interface ChoiceOpt { label: string; sub?: string; disabled?: string }
export interface Pending {
  /** 'ev:<id>' はデータ定義のイベント。それ以外は進路などの組み込みの選択 */
  kind: string;
  title: string;
  body: string;
  opts: ChoiceOpt[];
  /** 選択に使う補助データ */
  data?: any;
  icon?: string;
  d: number;
}

export interface LifeLog { d: number; age: number; t: string; tone: Tone; big?: boolean; cat?: string }

export interface DeathInfo {
  day: number; age: number; cause: string;
  /** 人生の総合結果（死亡時に確定） */
  sum: {
    name: string; edu: string; job: string; maxIncome: number; lifeIncome: number; lifeSpend: number; investPL: number;
    maxNet: number; finalNet: number; family: string; avgHappy: number; pref: string; cls: string; clsEnd: string; score: number; title: string;
    events: LifeLog[]; achievements: number;
    /** 人生の特徴に応じた称号（複数。資産だけで決めない） */
    badges?: string[];
    /** カジュアル：達成した目標・選んだ選択肢の数 */
    goals?: string[]; picks?: number;
  };
}

export interface LifeState {
  v: number;
  rs: [number, number, number, number];
  mode: LifeMode;
  inited?: boolean;
  /** 人生シミュレーションを止める（既存エンジンの単体テスト用。本編では使わない） */
  dormant?: boolean;
  /** カジュアルモード（1歳ずつ進める・選択肢中心）。始めたときに決まり、途中で変わらない */
  casual?: boolean;
  cz?: CasualState;
  /** 時間の一括進行を止めた理由の分類（カジュアルの早送りで、止めなくてよい出来事を見分ける） */
  haltCat?: string | null;
  /** 世代（1=初代） */
  gen: number;
  surname: string; given: string;
  sex: 'm' | 'f';
  /** 生まれた日（ゲーム開始前は負の値）。誕生日はここから求める */
  born: number;
  pref: number;
  /** いま住んでいる都道府県 */
  live: number;
  traits: string[];
  stats: Record<StatId, number>;
  hh: Household;
  people: Person[];
  edu: Education;
  focus: string;
  /** 独立して暮らしている（親の家計から離れた） */
  indep: boolean;
  home: string;
  std: string;
  /** 生活費の借入の残高 */
  debt: number;
  pending: Pending | null;
  queue: Pending[];
  /** 時間の一括進行を止める理由（画面が読んで消す） */
  halt: string | null;
  log: LifeLog[];
  flags: Record<string, number>;
  /** イベントの最終発生月 */
  evLast: Record<string, number>;
  lastDay: number;
  /** 年金：加入月数・受給中 */
  pensionMonths: number;
  pensionOn?: boolean;
  /** 余暇を使った月（id → 月番号） */
  leisure: Record<string, number>;
  sum: { happyAcc: number; months: number; maxIncome: number; lifeIn: number; lifeOut: number; maxNet: number; cls0: ClassId };
  dead?: DeathInfo;
  nextId: number;
  /** 起業した会社 */
  biz?: Biz | null;
  /** 購入した自宅 */
  own?: OwnHome | null;
  /** 定期預金・暗号資産・非課税枠 */
  bank?: Bank;
  /** 出産予定日（妊娠中） */
  preg?: number;
  /** 先祖の記録（2代目以降） */
  ancestors?: Ancestor[];
  /** 解放した機能（id → 解放した日）・使ったことのある機能（NEWマークを消す） */
  unlocked?: Record<string, number>;
  featSeen?: Record<string, number>;
  /** まだ確認していない解放（通知画面に出す）と、その見出し */
  newFeats?: string[];
  newFeatTitle?: string;
  /** 通知センター */
  inbox?: InboxItem[];
  /** 遺言で多く残す子ども（人物の id） */
  will?: number | null;
  /** 仕事の記録のうち、通知センターに送った最後の日 */
  careerSeen?: number;
}

/** カジュアルモードの状態（本格モードのセーブには無い） */
export interface CasualState {
  /** 今年の重点行動（最大3つ） */
  acts: string[];
  /** 前年の方針を続ける（毎年選び直さない） */
  keep: boolean;
  /** 行動を選んだ年齢 */
  actsAge: number;
  /** 年に1回の行動（id → 行った年齢） */
  done: Record<string, number>;
  /** 人生の目標（id）と、設定した年齢 */
  goal?: string; goalAge?: number;
  /** 達成した目標（id → 達成した年齢） */
  goalsDone: Record<string, number>;
  /** おまかせ投資の方針と積立プランの id */
  policy?: string; plan?: number;
  /** 旅行・趣味の回数、検定の合格数 */
  travel: number; hobby: number; certs: number;
  /** 毎年の記録（誕生日の時点） */
  hist: { age: number; net: number; happy: number; income: number }[];
  /** 大きな資産変動の判定用（前月の純資産・最後に止めた年齢） */
  lastNet: number; moveAge: number;
  /** 選んだ選択肢の数 */
  picks: number;
  /** 早送り中（誕生日の選択肢イベントは出さない。重要な出来事では止まる） */
  ff?: boolean;
}

export interface BirthOpts {
  /** カジュアルモードで始める */
  casual?: boolean;
  mode?: LifeMode;
  sex?: 'm' | 'f';
  pref?: number;
  cls?: ClassId;
  policy?: PolicyId;
  surname?: string;
  given?: string;
  traits?: string[];
}

export interface Biz {
  type: string; name: string; founded: number;
  /** 会社の現金（プレイヤーの現金とは別） */
  cash: number;
  emp: number;
  /** 直近の月商（粗利）と月の利益 */
  rev: number; profit: number;
  /** 知名度・取引先の厚み（0〜） */
  brand: number;
  stage: 'seed' | 'growth' | 'public';
  /** 持株比率（0〜1）・会社の評価額・役員報酬（月） */
  share: number; val: number; salary: number;
  side: boolean;
  /** 資金が尽きている月数 */
  streak: number;
  hist: { d: number; rev: number; profit: number }[];
  /** 累計の利益（税引後） */
  total: number;
}
export interface OwnHome {
  type: string; pref: number; bought: number;
  /** 購入価格・現在の評価額（基準物価） */
  price: number; value: number;
  /** ローン残高・毎月の返済額・金利（年%）・残りの月数（名目額） */
  loan: number; pay: number; rate: number; left: number;
}
export interface Bank {
  dep: { id: number; amt: number; rate: number; start: number; until: number }[];
  /** 暗号資産：保有数量・取得額・価格・価格の履歴 */
  coin: number; coinCost: number; price: number; hist: number[];
  /** 非課税枠：枠で買った元本・今年使った額・その年・投資の元本合計・これまでに戻った税 */
  nisa: { p: number; year: number; y: number; basis: number; saved: number };
}

export type InboxKind = 'unlock' | 'birthday' | 'school' | 'job' | 'promo' | 'cert' | 'family' | 'achievement' | 'news' | 'money' | 'health' | 'biz' | 'life';
export interface InboxItem { id: number; d: number; age: number; kind: InboxKind; t: string; route: string; read?: boolean }
