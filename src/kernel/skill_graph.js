// Buzz Skill Graph — 技巧知識圖譜
//
// 為什麼要這個檔：題庫有 361 個 tag，但那不是能力模型能用的座標系。
// tag 是「出題時順手貼的標籤」，混了技巧、題型、題包來源、難度標記；
// 而能力模型需要的是「數量夠、語意穩、彼此有前後關係」的技巧節點。
//
// 這個檔把 tag 收斂成約 80 個 skill 節點，並定義前置關係。
// 只涵蓋微積分：理科已於 2026-08 移出本站（見 BuzzPhysics）。
//
// 設計規則：
//   1. 純資料 + 純函數。不碰 DOM、不碰 localStorage、不吃 Date.now()。
//   2. 一個 skill 由「tags 命中 且 topic 相符」決定，topics 留空代表不限主題。
//      （taylor 這個 tag 同時出現在極限題與級數題，必須靠 topics 分開，
//        否則極限題會被算成級數技巧。）
//   3. 每個 skill 至少要覆蓋 MIN_PROBLEMS 題，否則統計沒有意義 —— 由
//      tools/validate_skill_graph.js 在 CI 擋住。
//   4. prereq 的 tier 必須嚴格小於自己，且整張圖無環。
//
// 這個檔不決定「要練什麼」（那是 planner），也不算精熟度（那是 ability）。

(function () {
  "use strict";
  // 語言層：t() 由 src/kernel/i18n.js 掛在 globalThis；node 的驗證器直接 require 這一支時沒有它，
  // 就原樣印出（佔位符照填），所以每個模組都能單獨載入。
  const t = typeof globalThis.t === "function" ? globalThis.t : (text, vars) => (vars ? String(text).replace(/\{(\w+)(?:\|[^}]*)?\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text);

  // ── 非技巧 tag ────────────────────────────────────────────────
  // 題包來源、難度標記、考試類型。這些是抽題用的 key，不是能力座標。
  // 明列出來（而不是靠猜）才能讓驗證器分辨「還沒對應的技巧 tag」和
  // 「本來就不該對應的標記」。
  const NON_SKILL_TAGS = new Set([
    // 校準層自動產生
    "rank-1", "rank-2", "rank-3", "rank-4", "rank-5", "rank-6",
    "boss-rank", "boss-plus", "beginner-friendly",
    // 題包 / 來源
    "burst", "world-universities", "competition", "longform", "putnam",
    // 立體體積包（sv-）：題包 key 與立體的名字（牟合方蓋、Viviani、餐巾環…）——
    // 技巧座標已經由 volume／cross-section／solid-of-revolution／cylindrical-coordinates 那些 tag 認領
    "modeling", "solid-volume", "steinmetz", "viviani", "napkin-ring", "spherical-cap", "wedge", "cavalieri", "paraboloid",
    "true-boss", "hardcore", "long-form", "depth-r5", "depth-r6",
    "series-boss",
    // 20 講隨堂測驗：講次是課程進度，不是技巧
    "lecture", "lecture-01", "lecture-02", "lecture-03", "lecture-04", "lecture-05", "lecture-06", "lecture-07", "lecture-08", "lecture-09", "lecture-10",
    "lecture-11", "lecture-12", "lecture-13", "lecture-14", "lecture-15", "lecture-16", "lecture-17", "lecture-18", "lecture-19", "lecture-20",
    // 考試類型（是情境不是技巧）
    "exam-style", "exam-depth", "transfer-exam", "proficiency-exam",
    "midterm-style", "university-exam-style",
    // 練習型態
    "technique-recognition", "technique-sprint", "trap-drill",
    "beginner-foundation", "mobile-sprint",
    // 過於籠統，無法當能力座標（函數型態而非解題技巧）
    "multivariable", "algebra", "polynomial", "power", "quadratic",
    "rational", "radical", "exponential", "trig", "log", "estimate",
    "application", "applications", "derivative", "limit", "series",
    "special-function", "special-functions", "vector-calculus",
    "definite-integral", "basic-derivative",
    "region", "constraint", "degenerate",
    "cancellation", "repeated-factor", "complete-square", "symmetry",
    "full-expansion", "product", "slope", "speed", "harmonic", "triangle",
    // complex-numbers：把實函數拆成共軛複數的部分分式再微分（題庫精修 2026-10 的兩題高階導數）—— 用到的是複數的代數，不是複變那一個節點
    "complex-numbers",
    // 課程缺口補題（2026-10）用到的代數工具：是手段不是微積分技巧
    "quadratic-formula", "completing-square", "complete-the-square", "similar-triangles", "factorial", "power-sum", "am-gm",
    // 描述題目的性質，不是可以被練起來的技巧：
    //   composition    這題是合成函數（要用的技巧是鏈鎖律，那個有自己的節點）
    //   domain-aware   這題的答案要考慮定義域
    //   repeated-root  這題的根是重根（陷阱的位置，不是能力座標）
    "composition", "domain-aware", "repeated-root",
    //   even-function / odd-function  函數的對稱性，是題目的性質不是能力座標（跟 symmetry 同一類）
    //   absolute-value  函數型態（作圖題的 |x|、|x²−1|），跟 rational / radical 同一類
    "even-function", "odd-function", "absolute-value",
    //   applied-limit / word-problem  這題包著一段情境敘述，要練的技巧在別的標籤上
    //   geometric / geometry          等比與幾何是題材不是技巧
    "applied-limit", "word-problem", "geometric", "geometry",
    //   applied-derivative  同上：情境的外衣，要練的技巧在 optimization / related-rates / curvature 上
    "applied-derivative",
    //   proof / written-proof  這是「作答形式是寫證明」，不是一項能練起來的技巧
    //   induction / inequality 是真的證明技巧，但目前各只有 3 題與 4 題 ——
    //   節點的下限是 8 題（見 validate_skill_graph 的每節點題數），開了節點只會讓
    //   能力模型拿三題去估一整個座標。題數夠了再從這裡搬進 SKILLS。
    "proof", "written-proof", "induction", "inequality",
    //   analysis  分析學包的來源標記（整包都帶著它），不是一項技巧
    "analysis",
    //   worksheet-table  這一題是一張表（作答形式），不是一項技巧
    "worksheet-table",
    //   epsilon-game  這一題是一個互動挑戰（作答形式），不是一項技巧
    "epsilon-game"
  ]);

  // ── Skill 節點 ────────────────────────────────────────────────
  // tier: 1 入門 → 5 進階。prereq 的 tier 必須更小。
  // radarAxis 對應 app.js 既有的 8 軸雷達，可留空（那 8 軸本來就沒涵蓋全部）。
  const SKILLS = [
    /* ===== 極限 ===== */
    { id: "limit.direct", label: t("基本極限"), tier: 1, obscurity: 1, family: "limit", topics: ["limits"], prereq: [],
      tags: ["standard-limit", "direct-substitution", "factoring", "rational-limit", "equivalent-infinitesimal", "common-denominator"] },
    { id: "limit.rationalize", label: t("有理化"), tier: 2, obscurity: 1, family: "limit", topics: ["limits"], prereq: ["limit.direct"],
      tags: ["rationalize", "conjugate"] },
    { id: "limit.trig", label: t("三角極限"), tier: 2, obscurity: 1, family: "limit", topics: ["limits"], prereq: ["limit.direct"],
      tags: ["trig-limit", "half-angle"] },
    { id: "limit.exponential", label: t("指數 / 對數極限"), tier: 2, obscurity: 2, family: "limit", topics: ["limits"], prereq: ["limit.direct"],
      tags: ["exponential-limit", "power-exponential", "log-limit", "log-expansion", "hyperbolic", "indeterminate", "e-limit"] },
    { id: "limit.lhopital", label: "L'Hôpital", tier: 2, obscurity: 1, family: "limit", topics: ["limits"], prereq: ["limit.direct"],
      tags: ["lhopital"] },
    { id: "limit.taylor", label: t("Taylor 求極限"), tier: 3, obscurity: 2, family: "limit", topics: ["limits"], prereq: ["limit.direct"], radarAxis: "taylor",
      tags: ["taylor", "taylor-limit", "nested-taylor", "composite-taylor", "series-expansion"] },
    { id: "limit.asymptotic", label: t("漸近分析"), tier: 4, obscurity: 2, family: "limit", topics: ["limits"], prereq: ["limit.taylor"], radarAxis: "taylor",
      tags: ["asymptotics", "asymptotic", "asymptotic-balance", "asymptotic-expansion",
        "infinity-limit", "infinity", "stirling", "boundary-layer", "stolz",
        "cesaro", "euler-mascheroni", "nth-root", "infinitesimal-order", "leading-term", "limit-at-infinity", "asymptotic-equivalence", "big-o", "little-o"] },
    { id: "limit.squeeze", label: t("夾擠與有界"), tier: 2, obscurity: 1, family: "limit", topics: ["limits"], prereq: ["limit.direct"],
      tags: ["squeeze", "dne", "periodicity", "product-limit", "oscillation"] },
    { id: "limit.riemann", label: t("Riemann 和與達布和"), tier: 3, obscurity: 2, family: "limit", prereq: ["limit.direct"],
      // 達布上下和跟黎曼和是同一件事的兩個切面：一個取樣點、一個取上下界。
      tags: ["riemann-sum", "darboux"] },
    { id: "limit.trap", label: t("極限陷阱"), tier: 3, obscurity: 2, family: "limit", topics: ["limits"], prereq: ["limit.direct"],
      tags: ["limit-trap", "hard-limit"] },
    { id: "limit.continuity", label: t("連續性與 IVT"), tier: 2, obscurity: 1, family: "limit", prereq: ["limit.direct"],
      // domain / rational-function：判定「哪些 x 可以代進去」跟判定連續性
      // 是同一件事的兩個問法，同一個技巧節點。
      tags: ["continuity", "ivt", "removable-singularity", "asymptote", "domain", "rational-function", "one-sided-limit", "removable", "zeros", "limit-from-table", "piecewise", "closed-interval"] },
    { id: "limit.sequence", label: t("數列極限"), tier: 2, obscurity: 1, family: "limit", prereq: ["limit.direct"],
      // 無窮乘積放這裡而不是自成一節：∏ 的定義就是部分乘積這個**數列**的極限，
      // 遞迴、巢狀根式、連分數同理 —— 它們共用「先確定收斂，再對遞迴式取極限」這一步。
      tags: ["sequence", "sequences", "recursive", "recursive-sequence", "recurrence", "nested-radical", "continued-fraction",
        "fixed-point", "newton", "infinite-product", "cauchy-sequence", "bounded-sequence", "subsequence", "stolz-cesaro"] },
    { id: "limit.discontinuous", label: t("單邊極限與跳躍"), tier: 3, obscurity: 2, family: "limit", topics: ["limits"], prereq: ["limit.direct"],
      // 高斯括號與單邊極限合成一個節點：兩者練的是同一件事 ——
      // 函數在不連續點附近的行為，只能用不等式夾，不能代進去也不能展開。
      tags: ["floor", "one-sided", "sequence-limit", "recursion", "floor-function"] },

    /* ===== 微分 ===== */
    { id: "diff.basic", label: t("基本微分律"), tier: 1, obscurity: 1, family: "diff", topics: ["derivatives"], prereq: [],
      tags: ["product-rule", "quotient-rule", "power-rule"] },
    { id: "diff.chain", label: t("鏈鎖律"), tier: 2, obscurity: 1, family: "diff", prereq: ["diff.basic"],
      tags: ["chain-rule"] },
    // 「認出這個極限就是導數」和「這一點到底可不可微」是同一件事的兩面：
    // 兩者都要回到差商的定義去看，而不是套微分表。所以合成一個節點。
    { id: "diff.definition", label: t("導數定義與可微性"), tier: 2, obscurity: 1, family: "diff", topics: ["derivatives"], prereq: ["diff.basic"],
      tags: ["derivative-definition", "differentiability", "difference-quotient"] },
    { id: "diff.log", label: t("對數微分"), tier: 3, obscurity: 2, family: "diff", prereq: ["diff.chain"],
      tags: ["log-differentiation", "logarithmic-differentiation"] },
    { id: "diff.inverse", label: t("反函數 / 反三角微分"), tier: 3, obscurity: 1, family: "diff", topics: ["derivatives"], prereq: ["diff.chain"],
      tags: ["inverse-trig", "inverse-function"] },
    { id: "diff.parametric", label: t("參數微分"), tier: 3, obscurity: 2, family: "diff", prereq: ["diff.chain"],
      tags: ["parametric", "parametric-differentiation"] },
    { id: "diff.higher", label: t("高階導數"), tier: 3, obscurity: 1, family: "diff", prereq: ["diff.chain"], radarAxis: "taylor",
      tags: ["higher-derivative", "second-derivative", "leibniz-rule"] },
    { id: "diff.higher.extreme", label: t("超高階導數"), tier: 5, obscurity: 3, family: "diff", prereq: ["diff.higher"], radarAxis: "taylor",
      tags: ["super-high-derivative"] },
    { id: "diff.shape", label: t("曲線分析與中值定理"), tier: 2, obscurity: 1, family: "diff", prereq: ["diff.basic"],
      // curve-sketching / extrema 歸在這裡而不是列成非技巧：
      // 「把 f′、f″ 合起來看出形狀」就是曲線分析這個技巧本身，
      // 而且這樣選圖題才會算進能力模型（列成非技巧的話它們對雷達是隱形的）。
      tags: ["concavity", "inflection", "critical-point", "critical-points", "derivative-zero", "mean-value-theorem",
        "first-derivative", "monotonicity", "tangent-normal", "curve-sketching", "extrema",
        "mvt", "mean-value", "rolle", "curvature", "derivative-graph", "sign-chart", "derivative-sign", "first-derivative-test", "second-derivative-test", "rolle-theorem"] },
    { id: "diff.optimize", label: t("最佳化"), tier: 3, obscurity: 1, family: "diff", prereq: ["diff.shape"],
      tags: ["optimization"] },
    { id: "diff.related", label: t("隱微分與相關變率"), tier: 3, obscurity: 1, family: "diff", prereq: ["diff.chain"],
      tags: ["implicit-differentiation", "related-rates", "motion"] },
    { id: "diff.approx", label: t("線性近似 / 牛頓法"), tier: 2, obscurity: 1, family: "diff", prereq: ["diff.basic"],
      tags: ["linear-approximation", "linearization", "newton-method", "error-propagation", "differentials"] },
    { id: "diff.applied", label: t("應用情境題"), tier: 3, obscurity: 1, family: "diff", prereq: ["diff.basic"],
      // kinematics 是微積分的運動應用題（位移-速度-加速度的微分積分關係），
      // 不是物理題 —— 理科移出之後它留在這裡是對的。
      tags: ["story-problem", "marginal", "kinematics", "exponential-growth",
        "newton-cooling", "mixing", "half-life", "logistic"] },
    { id: "diff.graph", label: t("圖形判讀"), tier: 2, obscurity: 1, family: "diff", prereq: [],
      tags: ["graph-reading"] },

    /* ===== 多變數微分 ===== */
    { id: "mvcalc.partial", label: t("偏導與多變數極限"), tier: 3, obscurity: 1, family: "mvcalc", prereq: ["diff.chain"], radarAxis: "multivariable",
      // 空間向量（內積／外積／平面）是第 16 講進多變數的門檻，掛在偏導這一節
      tags: ["partial-derivative", "mixed-partial", "path-test", "multivariable-limit", "vector", "dot-product", "cross-product", "plane"] },
    { id: "mvcalc.total", label: t("全微分"), tier: 4, obscurity: 1, family: "mvcalc", prereq: ["mvcalc.partial"], radarAxis: "multivariable",
      tags: ["total-differential", "total-differential-min", "tangent-plane"] },
    { id: "mvcalc.directional", label: t("方向導數 / 梯度"), tier: 4, obscurity: 1, family: "mvcalc", prereq: ["mvcalc.partial"], radarAxis: "multivariable",
      tags: ["directional-derivative", "gradient", "level-curve", "level-set"] },
    { id: "mvcalc.hessian", label: t("Hessian 判別"), tier: 4, obscurity: 2, family: "mvcalc", prereq: ["mvcalc.partial"], radarAxis: "multivariable",
      tags: ["hessian"] },
    { id: "mvcalc.jacobian", label: "Jacobian", tier: 4, obscurity: 2, family: "mvcalc", prereq: ["mvcalc.partial"], radarAxis: "multivariable",
      tags: ["jacobian", "jacobian-chain"] },
    { id: "mvcalc.lagrange", label: t("Lagrange 乘子"), tier: 4, obscurity: 2, family: "mvcalc", prereq: ["mvcalc.partial"], radarAxis: "multivariable",
      tags: ["lagrange-multiplier"] },
    { id: "mvcalc.wronskian", label: "Wronskian", tier: 4, obscurity: 2, family: "mvcalc", prereq: ["diff.higher"],
      tags: ["wronskian", "linear-independence"] },
    { id: "mvcalc.nabla", label: t("Nabla 運算"), tier: 4, obscurity: 2, family: "mvcalc", prereq: ["mvcalc.partial"], radarAxis: "multivariable",
      tags: ["nabla", "laplacian", "vector-identity"] },

    /* ===== 積分：基本技巧 ===== */
    { id: "integral.basic", label: t("基本反導數"), tier: 1, obscurity: 1, family: "integral", topics: ["integrals"], prereq: [],
      tags: ["basic-integral", "standard-integral", "antiderivative"] },
    // 微分方程（2026-09 新包）。掛在 integral family 下 —— 大一課綱把
    // 一階 ODE 與二階常係數放在積分技巧之後，解方程的主要工作也是積分。
    { id: "integral.ode", label: t("微分方程"), tier: 4, obscurity: 2, family: "integral", topics: ["integrals"], prereq: ["integral.ibp"],
      tags: ["ode", "separable", "linear-first-order", "integrating-factor", "second-order", "constant-coefficients",
        // repeated-root 是陷阱標記不是能力座標（NON_SKILL）；newton 屬於數列不動點那一節
        "undetermined-coefficients", "complex-roots", "resonance", "ivp", "logistic", "blow-up", "exact-form",
        "bernoulli-equation", "homogeneous-ode", "exact-equation", "orthogonal-trajectories", "euler-equation", "euler-method", "numerical-method"] },
    { id: "integral.usub", label: t("u 代換"), tier: 1, obscurity: 1, family: "integral", prereq: [], radarAxis: "substitution",
      tags: ["substitution", "u-sub", "binomial-differential", "u-substitution"] },
    { id: "integral.ibp", label: t("分部積分"), tier: 2, obscurity: 1, family: "integral", prereq: ["integral.usub"], radarAxis: "ibp",
      tags: ["integration-by-parts", "ibp"] },
    { id: "integral.ibp.cyclic", label: t("循環分部"), tier: 4, obscurity: 2, family: "integral", prereq: ["integral.ibp"], radarAxis: "ibp",
      tags: ["multi-ibp", "recurrence-formula", "reduction-formula"] },
    { id: "integral.partialfrac", label: t("部分分式"), tier: 2, obscurity: 1, family: "integral", prereq: ["integral.usub"], radarAxis: "partial_fraction",
      tags: ["partial-fraction", "partial-fractions", "rational-integral"] },
    { id: "integral.trigsub", label: t("三角代換"), tier: 3, obscurity: 2, family: "integral", prereq: ["integral.usub"], radarAxis: "substitution",
      tags: ["trig-substitution", "euler-substitution"] },
    { id: "integral.trig", label: t("三角與雙曲積分"), tier: 2, obscurity: 1, family: "integral", topics: ["integrals"], prereq: ["integral.usub"],
      tags: ["trig-integral", "trig-power", "hyperbolic", "universal-substitution", "power-reduction", "trig-identity"] },
    { id: "integral.ftc", label: t("微積分基本定理"), tier: 2, obscurity: 1, family: "integral", prereq: [],
      tags: ["ftc", "fundamental-theorem", "moving-limits"] },

    /* ===== 積分：進階技巧 ===== */
    { id: "integral.improper", label: t("瑕積分"), tier: 3, obscurity: 2, family: "integral", prereq: ["integral.usub"], radarAxis: "improper",
      tags: ["improper-integral", "integral-comparison", "p-test"] },
    { id: "integral.frullani", label: "Frullani", tier: 4, obscurity: 3, family: "integral", prereq: ["integral.improper"], radarAxis: "improper",
      tags: ["frullani"] },
    { id: "integral.kings", label: "King's Property", tier: 3, obscurity: 2, family: "integral", prereq: ["integral.usub"], radarAxis: "improper",
      tags: ["kings-property"] },
    { id: "integral.parameter", label: t("參數微分 / Feynman"), tier: 5, obscurity: 3, family: "integral", prereq: ["integral.improper"], radarAxis: "improper",
      tags: ["parameter-integral", "feynman", "leibniz-integral-rule"] },
    { id: "integral.beta", label: t("Beta 函數"), tier: 4, obscurity: 2, family: "integral", prereq: ["integral.improper"], radarAxis: "special",
      tags: ["beta-function"] },
    { id: "integral.gamma", label: t("Gamma 函數"), tier: 4, obscurity: 2, family: "integral", prereq: ["integral.improper"], radarAxis: "special",
      tags: ["gamma-function", "gamma"] },
    { id: "integral.wallis", label: "Wallis", tier: 3, obscurity: 2, family: "integral", prereq: ["integral.trig"], radarAxis: "special",
      tags: ["wallis"] },
    { id: "integral.log", label: t("對數型積分"), tier: 4, obscurity: 2, family: "integral", topics: ["integrals"], prereq: ["integral.ibp"],
      tags: ["log-integral", "log-sine", "sophomore-dream"] },
    { id: "integral.dirichlet", label: t("Dirichlet 型振盪積分"), tier: 5, obscurity: 3, family: "integral", prereq: ["integral.improper"], radarAxis: "improper",
      tags: ["dirichlet", "dirichlet-beta", "dirichlet-integral", "cosine-integral",
        "fourier", "parseval", "weierstrass"] },
    { id: "integral.special", label: t("特殊常數積分"), tier: 5, obscurity: 3, family: "integral", prereq: ["integral.improper"], radarAxis: "special",
      tags: ["dilogarithm", "ahmed-integral", "eta", "fermi", "poisson", "central-limit",
        "probability", "gaussian", "gaussian-integral", "series-integral"] },

    /* ===== 積分：多重與應用 ===== */
    { id: "integral.double", label: t("二重積分"), tier: 3, obscurity: 1, family: "integral", prereq: ["integral.usub"], radarAxis: "multivariable",
      tags: ["double-integral", "iterated-integral", "change-order", "order-of-integration"] },
    { id: "integral.triple", label: t("三重積分"), tier: 4, obscurity: 1, family: "integral", prereq: ["integral.double"], radarAxis: "multivariable",
      tags: ["triple-integral", "simplex"] },
    { id: "integral.changevars", label: t("變數變換"), tier: 4, obscurity: 2, family: "integral", prereq: ["integral.double"], radarAxis: "substitution",
      tags: ["change-of-variables", "polar-coordinates", "cylindrical-coordinates", "cylindrical",
        "spherical-coordinates", "spherical"] },
    { id: "integral.area", label: t("面積與極座標"), tier: 3, obscurity: 1, family: "integral", prereq: ["integral.ftc"],
      tags: ["area", "polar-area", "polar", "polar-curve", "between-curves"] },
    { id: "integral.volume", label: t("體積與旋轉體"), tier: 3, obscurity: 1, family: "integral", prereq: ["integral.ftc"],
      tags: ["solid-of-revolution", "volume", "surface-area", "centroid", "shell-method", "cross-section", "pappus"] },
    { id: "integral.arclength", label: t("弧長與均值"), tier: 3, obscurity: 1, family: "integral", prereq: ["integral.ftc"],
      tags: ["arc-length", "average-value", "work-integral", "work",
        "fluid-force", "hooke-law", "moment-of-inertia", "integral-estimate"] },

    /* ===== 向量分析 ===== */
    { id: "vector.line", label: t("線積分與保守場"), tier: 3, obscurity: 1, family: "vector", prereq: ["integral.usub"], radarAxis: "multivariable",
      tags: ["line-integral", "conservative-field", "potential", "path-dependence"] },
    { id: "vector.green", label: t("Green 定理"), tier: 4, obscurity: 2, family: "vector", prereq: ["vector.line"], radarAxis: "multivariable",
      tags: ["green-theorem"] },
    { id: "vector.surface", label: t("面積分與通量"), tier: 4, obscurity: 2, family: "vector", prereq: ["integral.double"], radarAxis: "multivariable",
      tags: ["surface-integral", "flux", "surface"] },
    { id: "vector.divergence", label: t("Stokes 與散度定理"), tier: 5, obscurity: 2, family: "vector", prereq: ["vector.surface"], radarAxis: "multivariable",
      tags: ["divergence-theorem", "stokes-theorem", "curl", "divergence"] },

    /* ===== 級數 ===== */
    { id: "series.geometric", label: t("等比與 p 級數"), tier: 1, obscurity: 1, family: "series", prereq: [], radarAxis: "series",
      tags: ["geometric-series", "p-series", "harmonic-number", "harmonic-series"] },
    { id: "series.telescoping", label: t("望遠鏡級數"), tier: 2, obscurity: 2, family: "series", prereq: ["series.geometric"], radarAxis: "series",
      tags: ["telescoping", "telescoping-series"] },
    { id: "series.ratio", label: t("比值判別"), tier: 2, obscurity: 1, family: "series", prereq: ["series.geometric"], radarAxis: "series",
      tags: ["ratio-test"] },
    { id: "series.root", label: t("根值判別"), tier: 2, obscurity: 1, family: "series", prereq: ["series.geometric"], radarAxis: "series",
      tags: ["root-test"] },
    { id: "series.compare", label: t("比較判別"), tier: 2, obscurity: 1, family: "series", prereq: ["series.geometric"], radarAxis: "series",
      tags: ["comparison", "comparison-test", "limit-comparison", "integral-test", "term-test", "convergence-test", "series-test", "divergence-test"] },
    { id: "series.alternating", label: t("交錯級數"), tier: 3, obscurity: 1, family: "series", prereq: ["series.compare"], radarAxis: "series",
      tags: ["alternating-series", "alternating", "absolute-conditional", "rearrangement", "conditional"] },
    { id: "series.power.radius", label: t("冪級數收斂範圍"), tier: 3, obscurity: 1, family: "series", prereq: ["series.ratio"], radarAxis: "series",
      // 收斂區間的端點要不要算進去，正是這個技巧最容易錯的地方
      tags: ["power-series", "radius", "radius-of-convergence", "endpoint-analysis",
        "interval-of-convergence", "endpoint"] },
    { id: "series.taylor.coeff", label: t("Taylor 係數"), tier: 4, obscurity: 2, family: "series", topics: ["series", "derivatives"], prereq: ["series.power.radius"], radarAxis: "taylor",
      tags: ["taylor", "coefficient", "binomial", "binomial-series", "euler-number", "taylor-polynomial", "taylor-series"] },
    { id: "series.sum", label: t("級數求和"), tier: 4, obscurity: 2, family: "series", prereq: ["series.telescoping"], radarAxis: "series",
      tags: ["sum-series", "series-sum", "special-sum", "exponential-series", "log-series"] },
    { id: "series.euler", label: t("Euler 和與 zeta"), tier: 5, obscurity: 3, family: "series", prereq: ["series.sum"], radarAxis: "series",
      tags: ["zeta", "euler-sum", "central-binomial", "mittag-leffler"] },
    { id: "series.generating", label: t("生成函數"), tier: 5, obscurity: 3, family: "series", prereq: ["series.power.radius"], radarAxis: "series",
      tags: ["generating-function"] },

    /* ===== 進階工具 ===== */
    { id: "adv.complex", label: t("複變基礎"), tier: 4, obscurity: 2, family: "adv", prereq: ["diff.chain"],
      tags: ["complex", "cauchy-riemann", "complex-derivative", "real-part",
        "imaginary-part", "modulus", "polar-form", "roots-of-unity", "branch-cut"] },
    { id: "adv.residue", label: t("留數定理"), tier: 5, obscurity: 3, family: "adv", prereq: ["adv.complex"], radarAxis: "special",
      tags: ["residue", "laurent", "contour", "contour-integral"] },
    { id: "adv.ode.first", label: t("一階 ODE"), tier: 3, obscurity: 1, family: "adv", prereq: ["integral.usub"], radarAxis: "improper",
      tags: ["ode-intro", "separable", "first-order", "integrating-factor", "separable-ode", "equilibrium"] },
    { id: "adv.ode.second", label: t("二階 ODE 與積分變換"), tier: 4, obscurity: 2, family: "adv", prereq: ["adv.ode.first"], radarAxis: "improper",
      tags: ["second-order", "ode-style", "laplace-transform", "laplace", "convolution", "variation-of-parameters", "harmonic-oscillator", "damped-oscillator", "driven-oscillator"] },
    { id: "adv.bessel", label: t("Bessel 與特殊方程"), tier: 5, obscurity: 3, family: "adv", prereq: ["adv.ode.second"], radarAxis: "special",
      tags: ["bessel"] },

    /* ===== 積分與級數的圖形／估計（2026-09）=====
       這三個節點練的是「看得見的積分」：累積函數的形狀、數值公式的偏差、
       級數部分和收到哪裡。它們不是新技巧，是既有技巧的圖形面 ——
       但能力模型上必須分得出來：會算 ∫x²dx 不代表看得懂 g(x)=∫₀ˣf 的圖。 */
    { id: "integral.accumulation", label: t("累積函數與 FTC 的圖"), tier: 3, obscurity: 1, family: "integral", topics: ["integrals"], prereq: ["integral.ftc"],
      tags: ["accumulation", "antiderivative-graph"] },
    { id: "integral.numeric", label: t("數值積分"), tier: 3, obscurity: 2, family: "integral", topics: ["integrals"], prereq: ["integral.basic"],
      tags: ["numerical-integration", "simpson"] },
    { id: "series.estimate", label: t("級數與泰勒的誤差估計"), tier: 4, obscurity: 2, family: "series", topics: ["series"], prereq: ["series.alternating"],
      // 拉格朗日餘項跟交錯級數的誤差界練的是同一件事：把「還差多少」變成一個可以算的量。
      tags: ["series-estimate", "error-bound", "lagrange-remainder", "euler-maclaurin"] },
    /* ===== 分析學（2026-09）=====
       微積分問「算出來是多少」，分析學問「這個算法為什麼可以用」。
       三個節點對應三件在計算層看不見、但大二會被考的事：
         嚴格定義   ε-δ / ε-N —— 極限的定義本身變成一個可以算的量
         確界       sup / inf / limsup —— 極限不存在時仍然說得出話的那個上界
         一致性     一致連續 / 一致收斂 —— 「每點都有 δ」與「一個 δ 全區通用」的差別
       epsilon-delta 從 limit.continuity 搬過來：它練的是定義的嚴格性，
       不是「哪些 x 代得進去」，掛在連續性節點下量出來的能力座標會失真。 */
    { id: "analysis.rigor", label: t("ε-δ 與 ε-N"), tier: 4, obscurity: 2, family: "analysis", prereq: ["limit.direct"],
      tags: ["epsilon-delta", "epsilon-n", "limit-definition"] },
    { id: "analysis.supinf", label: t("確界與上下極限"), tier: 4, obscurity: 2, family: "analysis", prereq: ["limit.sequence"],
      tags: ["supremum", "infimum", "limsup", "density", "completeness"] },
    /* 測度與勒貝格積分（2026-09-25）：三個節點。
       分開的理由跟 analysis 其他節點一樣 —— 會算 ∫x dx 不代表看得懂
       「簡單函數的積分就是 Σcᵢm(Eᵢ)」，更不代表分得出 lim∫ 與 ∫lim。 */
    { id: "analysis.measure", label: t("測度與簡單函數"), tier: 4, obscurity: 3, family: "analysis", topics: ["integrals"], prereq: ["integral.basic"],
      // 前置放基本反導數而不是確界：測度那一節真正要先會的是「積分是一個面積」，
      // 確界是它的工具不是它的門檻。
      tags: ["measure", "simple-function", "cantor", "lebesgue"] },
    { id: "analysis.convergence", label: t("收斂定理與 Lᵖ"), tier: 5, obscurity: 3, family: "analysis", topics: ["integrals"], prereq: ["analysis.measure"],
      // Fatou／單調收斂／控制收斂練的是同一個問題：先積分還是先取極限。
      // Lᵖ 範數只有六題（節點下限是八題），併進來而不是自成一節 ——
      // 而且「可積與否」在 Lᵖ 的語言裡本來就是同一個問題的另一種問法。
      tags: ["convergence-theorem", "fatou", "monotone-convergence", "riemann-lebesgue", "lp-space", "dominated-convergence"] },
    { id: "analysis.uniform", label: t("一致連續與一致收斂"), tier: 5, obscurity: 3, family: "analysis", prereq: ["analysis.rigor"],
      tags: ["uniform-continuity", "uniform-convergence", "lipschitz", "weierstrass-m-test"] }
  ];

  // ── 索引 ──────────────────────────────────────────────────────
  const byId = new Map();
  const tagIndex = new Map(); // tag -> skill[]
  SKILLS.forEach((skill) => {
    byId.set(skill.id, skill);
    skill.tags.forEach((tag) => {
      if (!tagIndex.has(tag)) tagIndex.set(tag, []);
      tagIndex.get(tag).push(skill);
    });
  });

  function isSkillTag(tag) {
    return !NON_SKILL_TAGS.has(tag) && !/^rank-\d$/.test(tag);
  }

  // 早期題目沒有技巧 tag，補標表（src/kernel/skill_tags.js）用 id 直接指定
  // skill。刻意每次查詢時才讀，這樣兩個檔案的載入順序就無所謂；
  // 補標表缺席時整個機制靜默降級成純 tag 比對，不會壞。
  function overridesFor(problemId) {
    const table =
      (typeof window !== "undefined" && window.BUZZ_SKILL_TAGS) ||
      (typeof globalThis !== "undefined" && globalThis.BUZZ_SKILL_TAGS) ||
      null;
    return (table && table[problemId]) || [];
  }

  // 一題的 skill = 「tag 命中 且 topic 相符」的所有節點，再聯集補標表。
  // topics 留空代表該技巧不限主題（例如 riemann-sum 同時出現在極限與積分）。
  function skillsForProblem(problem) {
    if (!problem) return [];
    const hit = new Set();
    (problem.tags || []).forEach((tag) => {
      (tagIndex.get(tag) || []).forEach((skill) => {
        if (skill.topics && !skill.topics.includes(problem.topic)) return;
        hit.add(skill.id);
      });
    });
    overridesFor(problem.id).forEach((id) => {
      if (byId.has(id)) hit.add(id);
    });
    return Array.from(hit);
  }

  function tagToSkills(tag, topic) {
    return (tagIndex.get(tag) || [])
      .filter((skill) => !topic || !skill.topics || skill.topics.includes(topic))
      .map((skill) => skill.id);
  }

  // 前置鏈：回傳所有祖先（含間接），已去重。
  function ancestors(id, seen = new Set()) {
    const skill = byId.get(id);
    if (!skill) return [];
    skill.prereq.forEach((parent) => {
      if (seen.has(parent)) return;
      seen.add(parent);
      ancestors(parent, seen);
    });
    return Array.from(seen);
  }

  const api = {
    version: 1,
    skills: SKILLS,
    byId: (id) => byId.get(id) || null,
    ids: () => SKILLS.map((s) => s.id),
    families: () => Array.from(new Set(SKILLS.map((s) => s.family))),
    nonSkillTags: NON_SKILL_TAGS,
    isSkillTag,
    skillsForProblem,
    tagToSkills,
    ancestors,
    label: (id) => (byId.get(id) || {}).label || id
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.BuzzSkillGraph = api;
})();
