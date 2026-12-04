// 機能の解放（データ駆動。ここに1行足せば機能が増える。id は保存されるので変えない）
//
// 条件は「解放されたら戻らない」。いったん解放した機能は、条件を満たさなくなっても画面から消さない
// （例：結婚後に離婚しても「世帯管理」は残る）。実際の利用の可否は、各機能の側で判定する
// （例：住宅ローンは収入がなければ審査に通らない）。年齢の制限だけは、エンジンの入口でも止める。

export type FeatCat = 'school' | 'career' | 'invest' | 'family' | 'life' | 'fun' | 'estate' | 'biz' | 'old';
export const FEAT_CATS: { id: FeatCat; name: string; icon: string }[] = [
  { id: 'school', name: '学校・教育', icon: 'GraduationCap' },
  { id: 'career', name: '仕事・キャリア', icon: 'BriefcaseBusiness' },
  { id: 'invest', name: '投資・資産運用', icon: 'TrendingUp' },
  { id: 'family', name: '家族・人間関係', icon: 'Users' },
  { id: 'life', name: '生活・健康', icon: 'HeartPulse' },
  { id: 'fun', name: '娯楽', icon: 'Dices' },
  { id: 'estate', name: '不動産', icon: 'Building' },
  { id: 'biz', name: '起業・副業', icon: 'Rocket' },
  { id: 'old', name: '老後・相続', icon: 'Landmark' },
];
export const FEAT_CAT_MAP = Object.fromEntries(FEAT_CATS.map((c) => [c.id, c])) as Record<FeatCat, (typeof FEAT_CATS)[number]>;

/** ロードマップの区切り（年齢の目安） */
export const ROAD_STAGES: { id: string; name: string; from: number; to: number }[] = [
  { id: 'birth', name: '誕生', from: 0, to: 2 },
  { id: 'pre', name: '幼児期', from: 3, to: 5 },
  { id: 'elem', name: '小学校', from: 6, to: 11 },
  { id: 'jhs', name: '中学校', from: 12, to: 14 },
  { id: 'hs', name: '高校', from: 15, to: 17 },
  { id: 'univ', name: '大学・専門学校', from: 18, to: 21 },
  { id: 'work', name: '社会人', from: 22, to: 39 },
  { id: 'mid', name: '中年期', from: 40, to: 64 },
  { id: 'old', name: '老後', from: 65, to: 120 },
];

export interface FeatCtx {
  age: number;
  /** 学校の段階（'none' | 'pre' | 'elem' | 'jhs' | 'hs' | 'univ' | 'ronin' | 'done'）と学年 */
  edu: string; grade: number;
  /** いま働いている／これまでに正社員・契約社員として働いたことがある */
  job: boolean; everFull: boolean;
  cash: number; net: number;
  married: boolean; everMarried: boolean; kids: number;
  /** 経済的自立の達成度（不労所得÷生活費） */
  fi: number;
  pension: boolean; indep: boolean; dead: boolean;
  /** 物価指数（金額の条件に掛ける） */
  idx: number;
}

export interface FeatDef {
  id: string; name: string; icon: string; cat: FeatCat;
  desc: string; merit: string;
  /** 解放の条件（文章）と判定 */
  cond: string; ok: (c: FeatCtx) => boolean;
  /** 移動先の画面と、ボタンの文言 */
  route: string; go: string;
  /** ロードマップの区切りと、並べるための年齢の目安 */
  stage: string; age: number;
  /** この機能の解放で使えるようになる画面（ルートの先頭）。年齢制限の判定に使う */
  routes?: string[];
}

const a = (n: number) => (c: FeatCtx) => c.age >= n;
const inSchool = (s: string) => (c: FeatCtx) => ['elem', 'jhs', 'hs', 'univ', 'ronin', 'done'].indexOf(c.edu) >= ['elem', 'jhs', 'hs', 'univ', 'ronin', 'done'].indexOf(s);

export const FEATURES: FeatDef[] = [
  // ===== 誕生 =====
  { id: 'family', name: '家族', icon: 'Users', cat: 'family', desc: '両親・兄弟姉妹の様子と家庭環境', merit: '家庭の経済力と、愛情・雰囲気を確かめられる', cond: '生まれたとき', ok: () => true, route: '/life/family', go: '家族を見る', stage: 'birth', age: 0 },
  { id: 'status', name: '基本ステータス', icon: 'UserRound', cat: 'life', desc: '健康・体力・知力などの能力', merit: '何が伸びているかが分かる', cond: '生まれたとき', ok: () => true, route: '/life', go: '能力を見る', stage: 'birth', age: 0 },
  { id: 'timeline', name: '人生の年表', icon: 'ScrollText', cat: 'life', desc: 'これまでの出来事の記録', merit: '人生を振り返れる', cond: '生まれたとき', ok: () => true, route: '/life/timeline', go: '年表を見る', stage: 'birth', age: 0 },
  // ===== 幼児期 =====
  { id: 'play', name: '遊び・知育', icon: 'Shapes', cat: 'life', desc: '毎月の過ごし方を選ぶ（遊ぶ・運動する・本を読む など）', merit: '選んだ過ごし方に応じて能力が伸びる', cond: '3歳', ok: a(3), route: '/act', go: '過ごし方を選ぶ', stage: 'pre', age: 3, routes: ['/act'] },
  { id: 'kinder', name: '幼稚園・保育園', icon: 'School', cat: 'school', desc: '園での生活と、学校の記録', merit: '友達ができ、社会性が育つ', cond: '3歳の4月に入園', ok: (c) => c.edu !== 'none', route: '/life/school', go: '園の様子を見る', stage: 'pre', age: 3 },
  { id: 'lessons', name: '習い事', icon: 'Music', cat: 'school', desc: 'スイミング・ピアノ・英会話など（親に頼む）', merit: '運動・創造力・語学などが伸びる', cond: '3歳', ok: a(3), route: '/life/school', go: '習い事を選ぶ', stage: 'pre', age: 3 },
  // ===== 小学校 =====
  { id: 'elem', name: '小学校・勉強', icon: 'BookOpen', cat: 'school', desc: '小学校の生活。勉強すると学力が伸びる', merit: '学力は将来の進学先に直結する', cond: '6歳の4月に入学', ok: inSchool('elem'), route: '/life/school', go: '学校を見る', stage: 'elem', age: 6 },
  { id: 'friends', name: '友達', icon: 'HeartHandshake', cat: 'family', desc: '友人と人脈', merit: '幸福度が上がり、将来は就職や出会いの助けになる', cond: '6歳', ok: a(6), route: '/life/family', go: '友人を見る', stage: 'elem', age: 6 },
  { id: 'leisure', name: '余暇・健康', icon: 'HeartPulse', cat: 'life', desc: '映画・スポーツ・旅行・健康診断など', merit: 'ストレスを下げ、健康と幸福度を保てる', cond: '6歳', ok: a(6), route: '/act', go: '余暇を楽しむ', stage: 'elem', age: 6, routes: ['/act'] },
  { id: 'cram', name: '塾', icon: 'NotebookPen', cat: 'school', desc: '塾に通って受験に備える（費用は親に頼む）', merit: '学力が伸びやすく、受験に有利', cond: '小学3年生', ok: (c) => (c.edu === 'elem' && c.grade >= 3) || inSchool('jhs')(c), route: '/life/school', go: '塾を検討する', stage: 'elem', age: 8 },
  // ===== 中学校 =====
  { id: 'jhs', name: '中学校・部活動・定期テスト', icon: 'Trophy', cat: 'school', desc: '部活動を選び、定期テストで偏差値が分かる', merit: '部活で体力や人間関係が育ち、高校受験の準備ができる', cond: '中学校に入学', ok: inSchool('jhs'), route: '/life/school', go: '部活動を選ぶ', stage: 'jhs', age: 12 },
  { id: 'learn', name: '講座・資格の学習', icon: 'Award', cat: 'school', desc: 'IT・語学・会計などの講座と資格試験', merit: '専門スキルと資格で、就職や年収が有利になる', cond: '12歳', ok: a(12), route: '/learn', go: '講座を見る', stage: 'jhs', age: 12, routes: ['/learn'] },
  { id: 'deposit', name: '定期預金', icon: 'Landmark', cat: 'invest', desc: 'お小遣いやお年玉を預けて利息を受け取る', merit: '元本が減らない、いちばん安全なお金の置き場所', cond: '12歳', ok: a(12), route: '/bank', go: '預金する', stage: 'jhs', age: 12, routes: ['/bank'] },
  // ===== 高校 =====
  { id: 'hs', name: '高校・進路選択', icon: 'Compass', cat: 'school', desc: '高校生活と、卒業後の進路（進学か就職か）', merit: '志望校と専攻で、将来の選択肢が大きく変わる', cond: '高校に入学', ok: inSchool('hs'), route: '/life/school', go: '進路を見る', stage: 'hs', age: 15 },
  { id: 'parttime', name: 'アルバイト', icon: 'Store', cat: 'career', desc: '在学中でもできるアルバイト（学業と両立できる範囲）', merit: '自分でお金を稼げる。接客などのスキルも伸びる', cond: '15歳（中学卒業後）', ok: (c) => c.age >= 15 && c.edu !== 'jhs', route: '/career/jobs', go: '求人を探す', stage: 'hs', age: 15, routes: ['/career'] },
  { id: 'funds', name: '投資信託・積立', icon: 'PiggyBank', cat: 'invest', desc: 'インデックスファンドなどを少しずつ積み立てる（未成年口座・親の同意）', merit: '長い時間をかけて資産を増やす練習ができる', cond: '15歳', ok: a(15), route: '/funds', go: '積立を始める', stage: 'hs', age: 15, routes: ['/funds', '/fund'] },
  { id: 'moped', name: '原付免許', icon: 'Bike', cat: 'life', desc: '原動機付自転車の免許を取る', merit: '行動範囲が広がり、通学やアルバイトに便利', cond: '16歳', ok: a(16), route: '/act', go: '免許を取る', stage: 'hs', age: 16 },
  // ===== 大学・専門学校・成人 =====
  { id: 'univ', name: '大学・専門学校への進学', icon: 'GraduationCap', cat: 'school', desc: '大学・短大・専門学校と専攻を選ぶ', merit: '専攻に応じたスキルと学位が得られ、就ける職業が広がる', cond: '高校3年生', ok: (c) => (c.edu === 'hs' && c.grade >= 3) || ['univ', 'ronin', 'done'].includes(c.edu), route: '/life/school', go: '進路を見る', stage: 'hs', age: 17 },
  { id: 'jobhunt', name: '就職活動', icon: 'BriefcaseBusiness', cat: 'career', desc: '正社員・契約社員の求人に応募する', merit: '安定した給与と賞与、昇進の道が開ける', cond: '18歳で学校を卒業（在学中はアルバイトのみ）', ok: (c) => c.age >= 18 && c.edu === 'done', route: '/career/jobs', go: '求人を探す', stage: 'univ', age: 18, routes: ['/career'] },
  { id: 'stocks', name: '株式投資', icon: 'CandlestickChart', cat: 'invest', desc: '国内・海外の株を売買し、配当を受け取る', merit: '企業の成長と配当で資産を増やせる（値下がりのリスクもある）', cond: '18歳（証券口座の開設）', ok: a(18), route: '/market', go: '株式投資を始める', stage: 'univ', age: 18, routes: ['/market', '/stock', '/portfolio', '/dividend', '/sectors', '/bonds', '/history'] },
  { id: 'nisa', name: '非課税投資枠・暗号資産', icon: 'ShieldCheck', cat: 'invest', desc: '年360万円までの非課税枠と、値動きの大きい暗号資産', merit: '非課税枠の分は、利益にかかる税が戻る', cond: '18歳', ok: a(18), route: '/bank', go: '非課税枠を見る', stage: 'univ', age: 18 },
  { id: 'advisor', name: '投資アドバイザー', icon: 'MessagesSquare', cat: 'invest', desc: '資産の分析と、売買の提案', merit: '自分の状況に合った資産配分を相談できる', cond: '18歳', ok: a(18), route: '/advisor', go: '相談する', stage: 'univ', age: 18, routes: ['/advisor'] },
  { id: 'living', name: '一人暮らし・家計', icon: 'Home', cat: 'life', desc: '住まい・生活水準・毎月の家計', merit: '自分で暮らしを決められる（家賃と生活費は自分持ち）', cond: '18歳で学校を卒業して独立', ok: (c) => c.indep, route: '/life/living', go: '家計を見る', stage: 'univ', age: 18 },
  { id: 'marriage', name: '恋愛・結婚', icon: 'Heart', cat: 'family', desc: '出会いを探し、交際し、プロポーズする', merit: 'パートナーと暮らし、家族を持てる', cond: '18歳', ok: a(18), route: '/act', go: '出会いを探す', stage: 'univ', age: 18 },
  { id: 'carlicense', name: '自動車免許', icon: 'Car', cat: 'life', desc: '普通自動車の免許を取る', merit: '移動が楽になり、ドライブも楽しめる', cond: '18歳', ok: a(18), route: '/act', go: '免許を取る', stage: 'univ', age: 18 },
  { id: 'gamble', name: 'カジノ・競馬・宝くじ', icon: 'Dices', cat: 'fun', desc: 'ゲーム内の架空のお金で遊ぶ娯楽', merit: '息抜きになる（長い目で見ると、ほぼ確実にお金は減る）', cond: '20歳', ok: a(20), route: '/casino', go: '娯楽を見る', stage: 'univ', age: 20, routes: ['/casino', '/racing', '/lottery'] },
  // ===== 社会人 =====
  { id: 'salary', name: '給与・昇進・転職', icon: 'Receipt', cat: 'career', desc: '給与明細、評価と昇進、転職活動', merit: '働きぶりと資格で、役職と年収が上がる', cond: '正社員・契約社員として就職', ok: (c) => c.everFull, route: '/career/pay', go: '給与明細を見る', stage: 'work', age: 22 },
  { id: 'biz', name: '起業・副業', icon: 'Rocket', cat: 'biz', desc: '会社をつくる（副業でできる事業もある）', merit: '当たれば給与より大きく稼げ、上場や売却もありうる', cond: '18歳で、50万円以上の資金があるか、就職して働いた経験がある', ok: (c) => c.age >= 18 && (c.cash >= 500_000 * c.idx || c.everFull), route: '/biz', go: '起業を検討する', stage: 'work', age: 22, routes: ['/biz'] },
  { id: 'estate', name: '不動産投資', icon: 'Building', cat: 'estate', desc: '物件を買って家賃収入を得る（ローンも使える）', merit: '毎月の家賃収入と、値上がりの可能性', cond: '18歳で、純資産300万円以上', ok: (c) => c.age >= 18 && c.net >= 3_000_000 * c.idx, route: '/estate', go: '物件を探す', stage: 'work', age: 25, routes: ['/estate'] },
  { id: 'home', name: '自宅の購入・住宅ローン', icon: 'KeyRound', cat: 'estate', desc: 'マンションや一戸建てを買う', merit: '家賃がかからなくなり、資産として残る', cond: '独立していて、正社員・契約社員として働いた経験か、頭金になる資金（500万円）がある', ok: (c) => c.indep && (c.everFull || c.cash >= 5_000_000 * c.idx), route: '/life/living', go: '住宅を見る', stage: 'work', age: 28 },
  { id: 'household', name: '世帯管理', icon: 'Wallet', cat: 'family', desc: '配偶者の収入・資産と、ふたりの家計', merit: '世帯の収入と支出をまとめて管理できる', cond: '結婚', ok: (c) => c.everMarried, route: '/life/family', go: '世帯を見る', stage: 'work', age: 28 },
  { id: 'childcare', name: '子育て・教育方針', icon: 'Baby', cat: 'family', desc: '子どもの学校（公立・私立）、塾、習い事、大学の費用', merit: '子どもの将来を一緒に考えられる', cond: '子どもが生まれる', ok: (c) => c.kids > 0, route: '/life/family', go: '子どもを見る', stage: 'work', age: 30 },
  { id: 'fire', name: '早期退職（FIRE）', icon: 'Flame', cat: 'old', desc: '仕事を辞めて、資産の運用で暮らす', merit: '時間を自由に使える', cond: '不労所得（配当・家賃・資産の取り崩し）が生活費を上回る', ok: (c) => c.fi >= 1, route: '/career/fi', go: '経済的自立を見る', stage: 'mid', age: 45 },
  // ===== 老後 =====
  { id: 'will', name: '遺言・相続対策', icon: 'FileSignature', cat: 'old', desc: '遺言書を作り、財産を誰に多く残すかを決める', merit: '世代交代のとき、指定した子どもに多くの財産を残せる', cond: '60歳', ok: a(60), route: '/life/living', go: '遺言書を見る', stage: 'mid', age: 60 },
  { id: 'pension', name: '年金・老後生活', icon: 'Landmark', cat: 'old', desc: '年金の受給と、高齢者向け住宅', merit: '毎月の年金で暮らしを支えられる', cond: '65歳（年金の受給開始）', ok: (c) => c.pension || c.age >= 65, route: '/life/living', go: '年金を見る', stage: 'old', age: 65 },
  // ===== 死亡後 =====
  { id: 'legacy', name: '人生評価・世代交代', icon: 'Sparkles', cat: 'old', desc: '人生の総合結果と、子どもとして人生を続ける選択', merit: '一族で資産と地位を築いていける', cond: '人生を終える', ok: (c) => c.dead, route: '/', go: '結果を見る', stage: 'old', age: 90 },
];
export const FEAT_MAP = Object.fromEntries(FEATURES.map((f) => [f.id, f])) as Record<string, FeatDef>;

/** ルートの先頭 → それを解放する機能（年齢制限のある画面だけ） */
export const ROUTE_FEAT: Record<string, string> = {};
for (const f of FEATURES) for (const r of f.routes ?? []) if (!ROUTE_FEAT[r]) ROUTE_FEAT[r] = f.id;
