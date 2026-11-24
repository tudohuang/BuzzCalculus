// BuzzCalculus 的型別宣告：零 build 架構下的 TypeScript。
//
// 程式碼還是 .js（GitHub Pages 直接部署原始檔，沒有編譯步驟）；型別靠這份 .d.ts
// 加上各檔案裡的 JSDoc，CI 用 `tsc --noEmit` 檢查（tools/typecheck 見 workflow）。
// 目的是抓「打錯的欄位名」「記錄結構改了沒跟上」這類錯，不是把 DOM 型別做到極致——
// 所以下面有兩個故意的寬鬆：
//   1. querySelector 回傳的元素一律當成「什麼都有」的 HTML 元素（value、dataset、
//      focus、getContext…），因為 app.js 一萬多行都是 querySelector 之後直接用。
//   2. 跨檔案的 window.Buzz* 模組 API 先宣告成 any（各 kernel 檔逐步補 JSDoc 後再收緊）。

/* ── 資料形狀 ─────────────────────────────────────────────────────── */

interface BuzzProblem {
  id: string;
  topic: string;
  difficulty: number;
  prompt: string;
  answerKind: string;
  answer?: string;
  answers?: string[];
  canonical?: string;
  variable?: string;
  timeLimit: number;
  tabLimit: number;
  solution?: string;
  source?: string;
  school?: string;
  tags?: string[];
  rankTags?: string[];
  rankLabel?: string;
  choices?: unknown[];
  hints?: string[];
  keyIdea?: string;
  /** 作圖題：判分用的曲線與必須畫到的 x 區段 */
  sketch?: { expr: string; pieces: number[][]; tolerance?: number };
  [key: string]: unknown;
}

interface BuzzSettings {
  /** 一次顯示全部功能（預設 false：功能跟著練習逐步出現） */
  showAllFeatures?: boolean;
  /** 介面語言；沒設就跟瀏覽器（src/kernel/i18n.js 的 detect） */
  lang?: "zh" | "en";
  difficultyCap?: number;
  penColor?: string;
  penNib?: string;
  highlightColor?: string;
  boardSurface?: string;
  /** 分節旁白：語速（1／1.25／1.5）、字幕、聲音（f 女聲預設／m 男聲；src/course_narration.js） */
  narrRate?: number;
  narrSubs?: boolean;
  narrVoice?: "f" | "m";
  [key: string]: unknown;
}

/** localStorage 裡 buzzcalculus.records.v1 的形狀（normalizeRecords 保證每個欄位都在） */
interface BuzzRecords {
  achievements: Record<string, unknown>;
  attempts: unknown[];
  backupNoticeSeen: boolean;
  bestScore: number;
  bestStreak: number;
  conf: Record<string, unknown>;
  daily: Record<string, unknown>;
  dailyOne: Record<string, unknown>;
  examSetupDismissed: boolean;
  favorites: Record<string, unknown>;
  history: BuzzHistoryEntry[];
  mistakes: Record<string, unknown>;
  namedExams: Record<string, unknown>;
  onboardingContext: string;
  onboardingLevel: string;
  onboardingSeen: boolean;
  pathGateAttempts: Record<string, unknown>;
  pathLessonRuns: Record<string, unknown>;
  pathRetest: Record<string, unknown>;
  pathUnlocks: Record<string, unknown>;
  placement: Record<string, unknown> | null;
  plan: Record<string, unknown> | null;
  planHistory: unknown[];
  planReportSeen: Record<string, unknown>;
  practiceRuns: Record<string, unknown>;
  problemReports: Record<string, unknown>;
  problemStats: Record<string, unknown>;
  proofLang: Record<string, BuzzProofLangEntry>;
  proofLangLessons: Record<string, string>;
  proofs: Record<string, BuzzProofProgress>;
  course: Record<string, BuzzCourseProgress>;
  /** 新版課程（中文介面）的進度，key 是大綱的穩定 id；推薦題對錯看 problemStats，不另外記 */
  courseV2: Record<string, BuzzCourseV2Progress>;
  /** 讀完一節課（分節模式）的日子：本地日期 → 節數；連勝與「讀一節課」任務都看它 */
  courseReadDays: Record<string, number>;
  courseGraduation: BuzzCourseGraduation | null;
  /** 課程地圖的偏好：目標一課（大綱 id）、篩選（all / ready / practice） */
  courseMap?: { goal?: string; filter?: string };
  settings: BuzzSettings;
  streakShields: number;
  topicStats: Record<string, unknown>;
  totalAnswered: number;
  totalCorrect: number;
  updatedAt: string;
  weeklyChallenge: Record<string, unknown> | null;
  [key: string]: unknown;
}

interface BuzzHistoryEntry {
  mode?: string;
  topic?: string;
  at?: string;
  [key: string]: unknown;
}

interface BuzzProofLangSubmission {
  at: string;
  verdict: string;
  lines: number;
  unsure: number;
  error: number;
  viewedSolution: boolean;
}

interface BuzzProofLangEntry {
  text?: string;
  verdict?: string;
  updatedAt?: string;
  submissions?: BuzzProofLangSubmission[];
  solvedAt?: string;
  solutionViewed?: boolean;
}

interface BuzzProofProgress {
  status?: string;
  blocker?: string;
  solutionViewed?: boolean;
  orderPassed?: boolean;
  clozePassed?: boolean;
  updatedAt?: string;
  lastViewedAt?: string;
}

/* ── 白話證明 ───────────────────────────────────────────────────── */

interface BuzzProofLangSpec {
  id: string;
  family: "epsilon-delta" | "direct" | "cases" | "contradiction" | "induction";
  title: string;
  difficulty: number;
  statement: string;
  prompt: string;
  source?: string;
  /** 二十講隨堂測驗的證明小題：對應考卷上的題號（lec-NN-…） */
  lecture?: string;
  vars?: Record<string, { min?: number; max?: number; int?: boolean }>;
  given?: string[];
  facts?: string[];
  abstract?: Record<string, { min?: number; max?: number }>;
  /** v2.6 隨機抽的具體函數：每個取樣點一組多項式係數；squash 把值域壓進 (lo, hi) */
  sampled?: Record<string, { degree?: number; coeff?: [number, number]; squash?: [number, number] }>;
  functions?: Record<string, (...args: number[]) => number>;
  macros?: { pattern: string; replace: string }[];
  goal: { relation?: string; text?: string[] };
  bound?: { lhs: string; rhs: string; threshold?: string };
  induction?: { variable: string; base: number };
  skeleton: "epsilon-delta" | "induction" | "cases" | "contradiction" | "direct";
  reference: string[];
  optional?: number[];
  allowUnsure?: boolean;
  coach?: string;
  /** proofs.js 裡對應的經典題 id：這題是那題的「自己寫，機器判」版本 */
  classic?: string;
  seed?: number;
  /** v2.7 題目給的極限：{ a: "A" } 表示 aₙ → A，可以「由 aₙ → A，取 N₁ 使 …」 */
  limits?: Record<string, string>;
  /** 常見的錯寫法：validate_proof_lang 要求每一條都不能全綠；題解分頁列出來 */
  traps?: { label: string; lines: string[] }[];
}

/** 證明梯子：一種證法一條，每一級多教一招（proof_lang_content.js 尾端） */
interface BuzzProofLadder {
  id: string;
  title: string;
  note?: string;
  /** 課程裡對應的課（課的結尾連到這條梯子） */
  lessons?: string[];
  steps: { id: string; teaches: string; extra?: string[] }[];
}

interface BuzzProofLangLine {
  n: number;
  raw: string;
  kind: string;
  label: string;
  /** "ok" | "unsure" | "error" */
  status: string;
  note: string;
  rule?: string | null;
  results?: unknown[];
  /** v2.2 接地來源：direct／equivalence／rule（abs_interval、transitive、interval_bound、triangle） */
  grounding?: { kind: string; rule?: string | null; from?: string[]; exact?: boolean } | null;
}

interface BuzzProofLangReport {
  lines: BuzzProofLangLine[];
  counts: { ok: number; unsure: number; error: number };
  missing: string[];
  /** "verified" | "partial" | "incomplete" | "broken" | "empty" */
  verdict: string;
  verdictText: string;
  goalDone: boolean;
  /** v2.2：登記過的關係與它們的來源（哪一行、哪條規則、由哪幾條推出） */
  facts?: Array<{ id: string; expr: string; line: number | null; provenance: { kind: string; rule?: string | null; from?: string[] } }>;
}

interface BuzzProofLangLesson {
  id: string;
  title: string;
  minutes: number;
  intro: string[];
  exampleId: string;
  exercise: { id: string; starter: string[]; task: string };
}

interface BuzzProofLangApi {
  version: number;
  normalize(text: string): string;
  parse(text: string): any[];
  check(spec: BuzzProofLangSpec, text: string, options?: Record<string, unknown>): BuzzProofLangReport;
  patterns: { kind: string; label: string }[];
  rules: { id: string; name: string; aliases: string[] }[];
  [key: string]: any;
}

/* ── 從零開始的課程 ───────────────────────────────────────────── */

/**
 * 計算課：worked.problemId 指向題庫的 R1 題，practice 剛好 3 題。
 * 理論課：practice 是空陣列，worked 沒有 problemId、用 tex 當推導題目，小測至少 3 題。
 */
interface BuzzCourseLesson {
  id: string;
  unit: "functions" | "limits" | "derivatives" | "integrals";
  title: string;
  minutes: number;
  goal: string;
  concept: { text: string; tex?: string }[];
  worked: { problemId?: string; tex?: string; steps: { text: string; tex?: string }[] };
  checks: { ask: string; options: { label: string; correct?: boolean; why?: string }[] }[];
  practice: string[];
}

/** 畢業關：passed 一旦 true 就不會退回；at 每考一次更新（保護期從最近一次算） */
interface BuzzCourseGraduation {
  at: string;
  correct: number;
  total: number;
  passed: boolean;
  attempts: number;
}

/** 完成＝doneAt（小測第一次就選對 ≥ 3 題的那一刻）；熟練／全破由 problemStats 現算，不存 */
interface BuzzCourseV2Progress {
  openedAt?: string;
  quizBest?: number;
  quizAt?: string;
  doneAt?: string;
  practicedAt?: string;
  /** 分節模式：讀到第幾節（下次從那裡接）、做完的節、分節裡小測選過的選項、這一課拿到的 XP、三層加成發到哪一層 */
  secAt?: number;
  secDone?: number[];
  picks?: Record<string, number[]>;
  xp?: number;
  tierXp?: number;
  /** 分節的自己算：節 → first（第一次就對）／later（錯過才對）／shown（看了解法）／tried（錯了、還沒對） */
  solve?: Record<string, "first" | "later" | "shown" | "tried">;
  /** 課程回溫（kernel/planner.js courseReview*）：上次排定／回溫的時間、走到第幾格、課名、題目（s<節> 或題號）、上次回溫的時間與題數 */
  rvAt?: string;
  rvStep?: number;
  rvT?: string;
  rvItems?: string[];
  rvLast?: string;
  rvDid?: number;
}

interface BuzzCourseProgress {
  openedAt?: string;
  checksPassed?: boolean;
  practiceDone?: boolean;
  practiceCorrect?: number;
  practiceTotal?: number;
  practicedAt?: string;
  doneAt?: string;
}

/* proofs.js（自評／骨架判）的題 */
interface BuzzProof {
  id: string;
  tier: string;
  title: string;
  difficulty: number;
  tags: string[];
  statement?: string;
  prompt: string;
  hints?: string[];
  keySteps?: string[];
  solution: { text: string; tex: string }[];
  cloze?: any[];
}

/* ── DOM：故意寬鬆（見檔頭） ──────────────────────────────────────── */

// 不能用 HTMLInputElement & HTMLCanvasElement 這種交集：width、type 等欄位型別互斥，交集會塌成 never。
interface BuzzDomElement extends HTMLElement {
  value: string;
  checked: boolean;
  disabled: boolean;
  open: boolean;
  width: number;
  height: number;
  files: FileList | null;
  selectionStart: number | null;
  selectionEnd: number | null;
  selectedIndex: number;
  options: HTMLOptionsCollection;
  select(): void;
  setSelectionRange(start: number, end: number, direction?: "forward" | "backward" | "none"): void;
  getContext(contextId: "2d", options?: CanvasRenderingContext2DSettings): CanvasRenderingContext2D | null;
  toDataURL(type?: string, quality?: unknown): string;
  submit(): void;
  reset(): void;
  play(): Promise<void>;
  pause(): void;
}

interface ParentNode {
  querySelector(selectors: string): BuzzDomElement | null;
  querySelectorAll(selectors: string): NodeListOf<BuzzDomElement>;
}

interface Event {
  key?: string;
  pointerId?: number;
}

interface EventTarget {
  closest?(selectors: string): BuzzDomElement | null;
}

/* document.activeElement 是 Element；程式會問它游標在哪 */
interface Element {
  selectionStart?: number | null;
  selectionEnd?: number | null;
}

interface Navigator {
  standalone?: boolean;
}

/* ── window 上的模組與資料 ────────────────────────────────────────── */

/** src/kernel/i18n.js：語言層。t("中文") 以原文當 key 查 zh→en 字典；語言在載入時定案。 */
interface BuzzI18nApi {
  lang: "zh" | "en";
  locale: string;
  supported: string[];
  setting: string;
  detected: "zh" | "en";
  t(text: string, vars?: Record<string, unknown>): string;
  fill(text: string, vars?: Record<string, unknown>): string;
  register(code: string, table: Record<string, string>): void;
  registerProblems(code: string, table: Record<string, any>): void;
  problemOverlay(id: string): any;
  localizeProblems<T>(list: T[]): T[];
  localizeSolutions<T>(list: T[]): T[];
  localizeProofs<T>(list: T[]): T[];
  missing: Set<string>;
  hasDictionary(code: string): boolean;
  dictionary(code: string): Record<string, string>;
  problemTable(code: string): Record<string, any>;
  /** 內容句子（解說、提示、課文）的句型表：key 是中文樣板的雜湊，值是英文樣板 */
  registerText(code: string, table: Record<string, string>, part?: string): void;
  /** 目前語言的內容句子；中文介面或查不到就原樣回傳 */
  tx(text: string): string;
  translateText(text: string, code?: string): string;
  textTemplate(text: string): { template: string; spans: string[] };
  textSpans(text: string): string[];
  textKey(text: string): string;
  fillTemplate(template: string, spans: string[]): string;
  textTable(code: string): Record<string, string>;
  missingText: Set<string>;
}
declare function t(text: string, vars?: Record<string, unknown>): string;
declare const BuzzI18n: BuzzI18nApi;

interface Window {
  BuzzI18n: BuzzI18nApi;
  t: typeof t;
  /** src/funcle.js：今日函數（微積分版 Wordle，data-lazy="funcle"） */
  BuzzFuncle?: { open(deps: { evaluate: (src: string, vars: Record<string, number>) => number; loadRecords: () => BuzzRecords; saveRecords: (r: BuzzRecords) => void; today?: () => string; tex?: (src: string) => string; track?: (name: string, params?: Record<string, unknown>) => void; onClose?: () => void }): void };
  /** src/kernel/cas.js、solver.js、solve_page.js：丟一題進來（data-lazy="solver"） */
  BuzzCAS?: any;
  BuzzSolver?: any;
  BuzzSolvePage?: { open(deps: { src?: string; mode?: string; practice: (skill: string) => void; practiceCount: (skill: string) => number; skillLabel: (skill: string) => string; solved?: (status: string, kind: string) => void; onClose?: () => void }): { close(): void }; preview(src: string): { html?: string; err?: string } };
  /** src/search.js：全站搜尋（Ctrl+K／「/」，data-lazy="search"） */
  BuzzSearch?: { open(): void; close(): void; search(q: string): any };
  /** src/course_keys.js：課的重點（三分鐘複習、考前一張紙、翻牌卡，data-lazy="keys"） */
  BuzzCourseKeys?: { review(o: Record<string, any>): void; sheet(o: Record<string, any>): void; flash(o: Record<string, any>): void; cloze(raw: string, term: string): string | null; keysOf(data: any): any[]; html(line: string): string };
  /** src/share_cards.js：訓練頁的模擬考面板（範圍卷／風格卷／20 講隨堂測驗） */
  BuzzNamedExamPanel: {
    render(records: BuzzRecords, deps: { NAMED_EXAMS: Record<string, any>; escapeHtml: (s: unknown) => string; escapeAttr: (s: unknown) => string }): string;
    lectureExams(papers: Record<string, { topic: string; ids: string[] }>): Record<string, any>;
  };
  /** src/problem_lecture_pack.js：20 張固定卷的題序 */
  BUZZ_LECTURE_PAPERS?: Record<string, { topic: string; ids: string[] }>;
  BUZZ_PROBLEMS: BuzzProblem[];
  BUZZ_PROOFS: BuzzProof[];
  BUZZ_COURSE: BuzzCourseLesson[];
  BuzzCourseUI: { create(deps: { escapeHtml: (s: unknown) => string; escapeAttr: (s: unknown) => string; icon: (name: string) => string; referenceAnswerHTML: (problem: BuzzProblem) => string; loadRecords: () => BuzzRecords; saveRecords: (records: BuzzRecords) => void; ensureLazy: (group: string) => Promise<void>; startQuiz: (pool: BuzzProblem[], options?: any) => void; render: () => void; go: (view: string) => void; noteCourseRead?: (records: BuzzRecords) => BuzzRecords; focusModeOn?: () => boolean; abilityProfile?: (records: BuzzRecords) => any; xpLevel?: (xp: unknown) => { level: number; into: number; span: number }; streakDays?: (records: BuzzRecords) => number; track?: (name: string, params?: Record<string, unknown>) => void; /** 課程的「自己算」與回溫（course_solve.js）借作答頁的判分、預覽、鍵盤與作答紀錄 */ checkAnswer?: (problem: any, input: string) => { correct: boolean; message?: string }; answerToTex?: (value: string, problem?: any) => string; updateAnswerRecords?: (records: BuzzRecords, answer: any, finishedAt: string, context?: any) => void; webworkKeys?: (problem: any) => { digits: { label: string; insert: string }[]; rest: { label: string; insert: string }[] }; gentleStartActive?: (records: BuzzRecords) => boolean }): any };
  /** 分節模式（data-lazy="sections"，只有打開有分節的課才載） */
  /** src/kernel/app_update.js（data-lazy="pwa"）：Service Worker 註冊、更新檢查、「有新版本」橫幅、設定頁的版本列 */
  BuzzAppUpdate?: {
    init(deps: { render: () => void; icon: (name: string) => string; track?: (name: string, params?: Record<string, unknown>) => void; version: string; date: string; answering: () => boolean; busy: () => boolean }): void;
    banner(): string;
    panel(): string;
    state(): { registered: boolean; running: BuzzBuild | null; next: BuzzBuild | null; pending: boolean; accepted: boolean; status: string; dismissed: boolean };
    tune: { checkGap: number; resumeGap: number; autoWindow: number; hourly: number };
  };
  /** src/kernel/sampler.js（data-lazy="sampler"，開站閒下來才載）：兩段式抽題與課程先修閘門（題庫精修提案 v1.0） */
  BuzzSampler?: {
    version: number;
    draw(ordered: BuzzProblem[], n: number, opts?: { seed?: number; focus?: boolean; table?: any }): BuzzProblem[];
    gate(pool: BuzzProblem[], records: any, o?: { courseLessonId?: string; bridged?: boolean }, raw?: any): BuzzProblem[];
    clampShares(groups: Map<string, Map<string, number>>, caps: any[]): Map<string, number>;
    profileOf(id: string, raw?: any): any;
    table(raw?: any): any;
    rng(seed: number): () => number;
  };
  /** src/kernel/problem_profiles.js（data-lazy="sampler"）：題目側寫的精簡編碼（tools/build_problem_profiles.js 產生） */
  BuzzProblemProfiles?: any;
  /** src/kernel/metrics.js（data-lazy="metrics"，只有分析開著才載）：漏斗事件、共同欄位、本機回訪訊號（docs/metrics.md） */
  BuzzMetrics?: {
    start(deps: { track: (name: string, params?: Record<string, unknown>) => void; events?: Record<string, string>; records?: () => any; view?: () => string }): void;
    common(params?: Record<string, unknown>): Record<string, unknown>;
    observe(name: string, params?: Record<string, unknown>): void;
    EVENTS: Record<string, string>;
    dayKey(date?: Date): string;
    daysBetween(fromKey: string, toKey: string): number;
  };
  BuzzCourseSections?:{ render(api: any): string; act(api: any, action: string, data: any): void };
  BuzzCourseFinish?: { view(api: any, entry: any): string };
  BuzzCourseProof?: { tag(api: any, section: any): string; why(api: any, si: number, bi: number): string; view(api: any, si: number): string; act(api: any, action: string, data: any): number; shuffle(n: number, seed: string): number[] };
  /** 新版課程的畫面（data-lazy="course"，只有中文介面會載） */
  BuzzCourseV2UI?: { create(deps: any): any };
  /** src/settings_page.js：設定頁的畫面（data-lazy="settings"） */
  /** src/problem_authored_solutions.js：詳解 v2 的分片載入器（src/detail/d-XX.js） */
  BuzzDetail?: { SHARDS: number; shardOf(id: string): number; loaded: Record<number, boolean>; add(shard: number, table: Record<string, any>): void; prefetch(ids: string[]): void; onload?: (shard: number) => void };
  BuzzSettingsPage?: { create(deps: any): { renderSettings(): string } };
  BUZZ_COURSE_V2?: { narration?: string; narrationM?: string; stages: { n: number; title: string; branch?: boolean; chapters: { code: string; title: string; lessons: { id: string; title: string; read?: number; total?: number; practice?: string; worked?: string }[] }[] }[] };
  BUZZ_COURSE_V2_LESSONS?: Record<string, any>;
  /** src/share_cards.js：題目圖形的 SVG 渲染器（從 app.js 搬出去） */
  BuzzGraphRender: { graphCurveFn(expr: string): ((x: number) => number) | null; renderProblemGraph(problem: any, opts: any, escapeAttr: (s: unknown) => string): string; renderMiniGraph(expr: string, windowSpec: number[], domainSpec?: number[]): string; svgGraphContext(svg: Element): any; graphProblemFn(problem: any): ((x: number) => number) | null; renderMasteryRadar(axes: any[], helpers: { escapeHtml: (s: unknown) => string; escapeAttr: (s: unknown) => string }): string; renderActivityHeatmap(records: any, deps: Record<string, any>): string; renderSpeedQuadrant(profile: any, helpers: { escapeHtml: (s: unknown) => string }): string; renderSkillTable(profile: any, helpers: { escapeHtml: (s: unknown) => string }): string };
  /** src/share_cards.js：考卷證明題的作答畫面（判分在 app.js 呼叫檢查器） */
  BuzzProofAnswer: { render(options: Record<string, any>): string };
  /** src/share_cards.js：手寫計算紙的外殼（畫布的事件與筆跡仍在 app.js） */
  BuzzBoardUI: { render(options: Record<string, any>): string };
  /** src/share_cards.js：ε-δ 挑戰（畫面與判分；狀態在 quiz.epsilon） */
  BuzzEpsilonGame: {
    render(options: Record<string, any>): string;
    evaluate(spec: any, delta: number, eps: number): { ok: boolean; worstX: number | null; worstGap: number };
    check(problem: any, input: string): { correct: boolean; message: string };
    serialize(deltas: number[]): string;
    parse(input: string): number[];
    maxDelta(spec: any, eps: number): number;
    solve(problem: any): string;
  };
  /** src/share_cards.js：題庫的題包挑選器（取代 47 個選項的下拉） */
  BuzzPackPicker: { render(options: Record<string, any>): string; matches(pack: any, key: string, query: string): boolean };
  /** src/share_cards.js：打字作答區（輸入框、語法狀態、數學鍵盤、範例） */
  BuzzAnswerWorkspace: { render(options: Record<string, any>): string };
  /** src/share_cards.js：互動圖形題的作答區（點位與選圖） */
  BuzzGraphAnswerUI: { renderTap(options: Record<string, any>): string; renderChoice(options: Record<string, any>): string };
  /** src/share_cards.js：出題工作坊的表單（驗證與存檔仍在 app.js） */
  BuzzCreatorForm: { render(options: Record<string, any>): string };

  /** src/share_cards.js：新手導覽（coach marks）。DOM 在 document.body，render 之後要 refresh() */
  BuzzTour: {
    steps(name: string): Array<{ id: string; title: string; body: string; targets?: string[]; view?: string; pad?: number; required?: boolean }>;
    start(name: string, steps: Array<{ id: string; title: string; body: string; targets?: string[]; view?: string; pad?: number; required?: boolean }>, deps: { view?: () => string; goto?: (view: string) => void; track?: (payload: Record<string, unknown>) => void }, onDone?: (reason: string, name: string) => void): boolean;
    stop(): void;
    running(): boolean;
    paused(): boolean;
    refresh(): void;
  };

  /** src/share_cards.js：作圖題（answerKind "sketch"）的判分、畫面與筆畫綁定 */
  BuzzGraphSketch: {
    parse(input: string): number[][][];
    serialize(strokes: number[][][]): string;
    check(problem: any, input: string): { correct: boolean; message: string };
    renderControls(problem: any, strokes: number[][][], helpers: { done: boolean; tool?: string; renderProblemGraph: (problem: any, opts: any) => string; icon: (name: string) => string; extra?: string }): string;
    bind(svg: Element, ctx: any, strokes: number[][][], onCommit: () => void, options?: { tool?: "draw" | "erase" }): void;
    eraseAt(strokes: number[][][], x: number, y: number, ctx: { xmin: number; xmax: number; ymin: number; ymax: number }): boolean;
    piecesOf(problem: any): number[][];
    trace(problem: any): string;
  };
  /** src/share_cards.js：本週戰報與成就分享卡（canvas → PNG，本機） */
  BuzzShareCards: { create(deps: Record<string, unknown>): { weeklyShareData(records: BuzzRecords): any; downloadWeeklyReport(): void; shareAchievementCard(from: string): void; shareDailyOneCard(data: Record<string, unknown>, onFallback?: () => void): void } };
  BUZZ_PROOF_LANG_PROBLEMS: BuzzProofLangSpec[];
  BUZZ_PROOF_LANG_LESSONS: BuzzProofLangLesson[];
  BUZZ_PROOF_LANG_LADDERS: BuzzProofLadder[];
  /** src/kernel/proof_surface.js：Proof Input v2 自由書寫層，把中英文／LaTeX 翻成句型語言再交給 BuzzProofLang */
  BuzzProofSurface: { version: number; translate(text: string, lang: any): { nodes: any[]; canonicalText: string; problems: any[] }; check(lang: any, spec: any, text: string): any; latexToPlain(source: string): { text: string; unknown: string[] }; segment(text: string): string[]; parseSemanticGoal(lang: any, text: string): any; specSemanticGoal(lang: any, spec: any): any; goalEquivalent(lang: any, a: any, b: any): boolean; matchConclusionToGoal(lang: any, spec: any, proposition: string): boolean | null };
  BUZZ_SKILL_TAGS: Record<string, string[]>;
  BUZZ_DIFFICULTY: any;
  BUZZ_CUSTOM: any;
  BUZZ_DAILY_ONE_HISTORY: Record<string, string>;
  BUZZ_GA_MEASUREMENT_ID?: string;
  BUZZ_SYNC_TOKEN?: string;
  BuzzProofLang: BuzzProofLangApi;
  BuzzProofLabUI: { create(deps: { escapeHtml: (s: unknown) => string; escapeAttr: (s: unknown) => string; icon: (name: string) => string; proofs?: BuzzProof[] }): any };
  BuzzAnswerSampling: { create: (deps: any) => any };
  BuzzCannedHints: any;
  BUZZ_SYNC_ENDPOINT?: string;
  __BUZZ_TEST_HOOKS__: any;
  /** 開發者用 ?allboards：交給 tools/all_boards.js 的延後載入與紀錄讀取 */
  __BUZZ_ALLBOARDS__?: { ensureLazy: (group: string) => Promise<unknown>; loadRecords: () => unknown };
  BuzzAbility: any;
  BuzzPlanner: any;
  BuzzSession: any;
  BuzzRecords: any;
  BuzzSkillGraph: any;
  BuzzEquivalence: any;
  BuzzBoardRender: any;
  BuzzBoardStore: any;
  BuzzInkRead: any;
  BuzzTexLite: any;
  BuzzTagLabels: any;
  BuzzPricing: any;
  BuzzUid: any;
  BuzzRubric: any;
  BuzzDerivedHints: any;
  BuzzVerifiedAnswers: any;
  BuzzOrigin: any;
  katex: any;
  anime: any;
  lucide: any;
  gtag: (...args: unknown[]) => void;
  dataLayer: unknown[];
  webkitAudioContext: typeof AudioContext;
}

/* 檢查器丟出的錯誤帶著「哪個符號沒宣告」 */
interface Error {
  unknownSymbol?: string;
}

/** sw.js 的 BUILD（tools/build_sw_revisions.js 產生）：設定頁的「版本 v… · id · 日期」 */
interface BuzzBuild { version: string; id: string; date: string }
