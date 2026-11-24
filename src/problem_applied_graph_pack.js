(function () {
  "use strict";

  // 應用情境 + 圖形判讀包（2026-07 第二波擴充）：
  // ap- 情境敘述題：運動學 / 成長衰變冷卻 / 功 / 相關變率變體 / 邊際 / 混合 / 形心 / 複合最佳化
  // gp- 圖形題：problem.graph 由 app 以 SVG 呈現；座標同時寫進題幹，工作簿仍自足。
  const SOURCE = "Buzz applied & graph pack";
  const problems = [];

  function add(problem) {
    const rank = problem.rank;
    const tags = [...(problem.tags || []), `rank-${rank}`];
    if (rank >= 5) tags.push("boss-rank");
    if (rank === 6) tags.push("boss-plus");
    if (rank <= 2) tags.push("beginner-friendly");
    problems.push({
      source: SOURCE,
      difficulty: Math.min(4, rank),
      tabLimit: 1,
      ...problem,
      tags
    });
  }

  function num(id, topic, rank, prompt, answer, tags, solution, timeLimit, graph) {
    add({ id, topic, rank, prompt, answerKind: "numeric", answer, tags, solution, timeLimit, graph });
  }

  const STORY = "story-problem";

  // ================= 運動學 =================
  num("ap-kin-001", "derivatives", 2,
    "s(t)=t^3-6t^2+9t\\ \\text{（公尺），速度為零的最早時刻 }t", "1",
    [STORY, "kinematics"], "v=3t²−12t+9=3(t−1)(t−3)，最早 t=1。", 50);
  num("ap-kin-002", "derivatives", 2,
    "s(t)=t^3-6t^2+9t,\\quad t=3\\ \\text{時的加速度}", "6",
    [STORY, "kinematics"], "a=s''=6t−12，代 t=3 得 6。", 45);
  num("ap-kin-003", "derivatives", 3,
    "\\text{鉛直上拋 }h(t)=20t-5t^2\\ \\text{（公尺），最大高度}", "20",
    [STORY, "kinematics", "optimization"], "v=20−10t=0 → t=2，h(2)=40−20=20。", 55);
  num("ap-kin-004", "integrals", 3,
    "v(t)=6t^2-4t+1,\\ s(0)=2,\\quad s(2)=?", "12",
    [STORY, "kinematics", "ftc"], "s(2)=2+∫₀²v = 2+(16−8+2)=12。", 60);
  num("ap-kin-005", "integrals", 4,
    "v(t)=t^2-4t+3,\\ 0\\le t\\le 4,\\quad \\text{質點走的總路程}", "4",
    [STORY, "kinematics"], "v 在 t=1,3 變號：|∫₀¹|+|∫₁³|+|∫₃⁴| = 4/3+4/3+4/3 = 4。", 100);
  num("ap-kin-006", "integrals", 3,
    "\\text{煞車後 }v(t)=30-6t\\ \\text{（m/s），到停止共滑行幾公尺？}", "75",
    [STORY, "kinematics"], "t=5 停止，∫₀⁵(30−6t)dt = 150−75 = 75。", 60);

  // ================= 指數成長 / 衰變 / 冷卻 =================
  num("ap-gro-001", "derivatives", 2,
    "\\text{細菌每 2 小時倍增，初始 100 隻，8 小時後有幾隻？}", "1600",
    [STORY, "exponential-growth"], "倍增 4 次：100·2⁴ = 1600。", 45);
  num("ap-gro-002", "derivatives", 3,
    "\\text{半衰期 10 天的同位素 80 g，30 天後剩幾 g？}", "10",
    [STORY, "half-life"], "3 個半衰期：80·(1/2)³ = 10。", 45);
  num("ap-gro-003", "derivatives", 3,
    "y'=ky,\\ y(0)=50,\\ y(3)=400,\\quad k=?", "log(2)",
    [STORY, "exponential-growth", "ode-intro"], "e^{3k}=8 → 3k=ln 8 → k=ln 2。", 65);
  num("ap-gro-004", "derivatives", 4,
    "\\text{牛頓冷卻：室溫 }20^{\\circ}\\text{C，物體 }100^{\\circ}\\text{C，10 分鐘後 }60^{\\circ}\\text{C，20 分鐘後幾度？}", "40",
    [STORY, "newton-cooling", "ode-intro"], "溫差 80 每 10 分鐘減半：80→40→20，T=20+20=40。", 90);
  num("ap-gro-005", "derivatives", 4,
    "\\text{咖啡 }100^{\\circ}\\text{C 放在 }20^{\\circ}\\text{C 房間，4 分鐘後 }60^{\\circ}\\text{C，幾分鐘後降到 }30^{\\circ}\\text{C？}", "12",
    [STORY, "newton-cooling", "ode-intro"], "溫差 80 每 4 分鐘減半，降到 10（=80/8）需 3 個週期：12 分鐘。", 95);
  num("ap-gro-006", "derivatives", 3,
    "\\text{人口以 }e^{0.02t}\\text{ 成長，幾年後倍增？}", "50*log(2)",
    [STORY, "exponential-growth"], "e^{0.02t}=2 → t = ln 2/0.02 = 50 ln 2 ≈ 34.7。", 60);

  // ================= 功（work） =================
  num("ap-work-001", "integrals", 3,
    "\\text{彈簧拉伸 0.1 m 需 20 N，從自然長拉伸 0.2 m 所需的功（J）}", "4",
    [STORY, "work-integral"], "k=200，W=½kx²=½·200·0.04=4。", 70);
  num("ap-work-002", "integrals", 4,
    "\\text{彈簧常數 k=200 N/m 的彈簧，從伸長 0.1 m 拉到 0.3 m 所需的功（J）}", "8",
    [STORY, "work-integral"], "W=½k(0.3²−0.1²)=100·0.08=8。", 75);
  num("ap-work-003", "integrals", 4,
    "\\text{10 m 長、每公尺 2 kg 的鏈條垂在井中，全部拉上來的功（g=10）}", "1000",
    [STORY, "work-integral"], "深度 x 的小段升高 x：∫₀¹⁰ 2·10·x dx = 1000 J。", 90);
  num("ap-work-004", "integrals", 5,
    "\\text{半徑 2、高 4 的圓柱水槽裝滿水（}\\rho g=10^4\\text{），把水全部抽到頂端的功（J）}", "320000*pi",
    [STORY, "work-integral"], "深 y 的水層抽升 (4−y)：10⁴·4π∫₀⁴(4−y)dy = 10⁴·4π·8 = 32×10⁴π。", 130);

  // ================= 相關變率變體 =================
  num("ap-rr-001", "derivatives", 3,
    "\\text{路燈高 5 m，身高 2 m 的人以 1.5 m/s 走離燈柱，影子頂端的移動速率（m/s）}", "5/2",
    [STORY, "related-rates"], "相似三角形：頂端速率 = v·H/(H−h) = 1.5·5/3 = 2.5。", 90);
  num("ap-rr-002", "derivatives", 4,
    "\\text{路燈高 4 m，身高 1.6 m 的人以 1.2 m/s 走離燈柱，影子長度的增長率（m/s）}", "4/5",
    [STORY, "related-rates"], "影長 s 滿足 s/h=(x+s)/H → s=x·h/(H−h)，速率 1.2·1.6/2.4 = 0.8。", 95);
  num("ap-rr-003", "derivatives", 4,
    "\\text{甲船以 30 km/h 向北、乙船以 40 km/h 向東同時同地出發，1 小時後兩船距離的變化率（km/h）}", "50",
    [STORY, "related-rates"], "d=50t（3-4-5 直角），變化率恆為 50。", 90);
  num("ap-rr-004", "derivatives", 4,
    "\\text{圓錐沙堆高恆等於底半徑，體積以 }9\\pi\\ \\text{m}^3/\\text{min 增加，}h=3\\text{ 時 }\\frac{dh}{dt}", "1",
    [STORY, "related-rates"], "V=πh³/3，dV/dh=πh²=9π → dh/dt=9π/9π=1。", 100);
  num("ap-rr-005", "derivatives", 4,
    "\\text{氣球從距觀察者 40 m 處鉛直上升 3 m/s，高度 30 m 時仰角的變化率（rad/s）}", "6/125",
    [STORY, "related-rates", "inverse-trig"], "θ=arctan(y/40)，dθ/dt = 40/(1600+y²)·3 = 120/2500 = 6/125。", 110);
  num("ap-rr-006", "derivatives", 3,
    "\\text{圓面積以 }8\\ \\text{cm}^2/\\text{s 增加，}r=2\\text{ 時 }\\frac{dr}{dt}", "2/pi",
    [STORY, "related-rates"], "dA/dt=2πr·dr/dt → dr/dt = 8/(4π) = 2/π。", 70);

  // ================= 邊際分析 =================
  num("ap-eco-001", "derivatives", 2,
    "C(x)=1000+5x+0.01x^2,\\quad x=100\\ \\text{時的邊際成本}", "7",
    [STORY, "marginal"], "C'(x)=5+0.02x，代 100 得 7。", 50);
  num("ap-eco-002", "derivatives", 3,
    "\\text{單價 }p=120-2x\\text{，收益 }R=p\\cdot x\\text{ 最大的 }x", "30",
    [STORY, "marginal", "optimization"], "R=120x−2x²，R'=120−4x=0 → x=30。", 60);
  num("ap-eco-003", "derivatives", 4,
    "C(x)=100+4x+x^2,\\quad \\text{平均成本最小的 }x", "10",
    [STORY, "marginal", "optimization"], "平均成本 100/x+4+x，導數 −100/x²+1=0 → x=10。", 80);

  // ================= 混合問題 =================
  num("ap-mix-001", "derivatives", 5,
    "\\text{100 L 水箱含鹽 20 kg，純水以 5 L/min 流入、混合液同速流出，20 分鐘後鹽量（kg）}", "20*exp(-1)",
    [STORY, "mixing", "ode-intro", "separable"], "y'=−5y/100=−y/20 → y=20e^{−t/20}，t=20 得 20/e。", 120);
  num("ap-mix-002", "derivatives", 5,
    "\\text{100 L 清水箱，濃度 0.5 kg/L 鹽水以 4 L/min 流入、混合液同速流出，25 分鐘後鹽量（kg）}", "50*(1-exp(-1))",
    [STORY, "mixing", "ode-intro", "integrating-factor"], "y'=2−y/25 → y=50(1−e^{−t/25})，t=25 得 50(1−1/e)。", 140);

  // ================= 形心 =================
  num("ap-cen-001", "integrals", 4,
    "y=x^2,\\ 0\\le x\\le 1\\ \\text{與 }x\\text{ 軸間區域形心的 }\\bar{x}", "3/4",
    [STORY, "centroid"], "x̄ = ∫x·x²dx / ∫x²dx = (1/4)/(1/3) = 3/4。", 90);
  num("ap-cen-002", "integrals", 5,
    "\\text{上半單位圓盤（}y=\\sqrt{1-x^2}\\text{ 與 }x\\text{ 軸間）形心的 }\\bar{y}", "4/(3*pi)",
    [STORY, "centroid"], "ȳ = (1/A)∫½(1−x²)dx = (2/π)·(2/3) = 4/(3π)。", 120);

  // ================= 複合最佳化 =================
  num("ap-opt-001", "derivatives", 5,
    "\\text{有蓋圓柱罐體積 }54\\pi\\text{，表面積最小時的底半徑 }r", "3",
    [STORY, "optimization"], "S=2πr²+108π/r，S'=4πr−108π/r²=0 → r³=27 → r=3（此時 h=2r）。", 120);
  num("ap-opt-002", "derivatives", 5,
    "\\text{人在岸上，目標在對岸下游：河寬 3 km、下游 8 km，划船 3 km/h、走路 5 km/h，應划向下游 }x\\text{ km 處上岸，}x=?", "9/4",
    [STORY, "optimization"], "T=√(9+x²)/3+(8−x)/5，T'=0 → 5x=3√(9+x²) → x=9/4。", 150);

  // ================= 圖形題 =================
  const G1 = { window: [-1, 5, -1, 5], polylines: [[[0, 0], [2, 4], [4, 0]]] };
  num("gp-001", "integrals", 3,
    "f\\ \\text{為過 }(0,0),(2,4),(4,0)\\text{ 的折線（如圖），}g(x)=\\int_0^x f(t)\\,dt,\\quad g(4)=?", "8",
    ["graph-reading", "ftc", "area"], "g(4) 是三角形面積：½·4·4 = 8。", 70, G1);
  num("gp-002", "derivatives", 3,
    "f\\ \\text{為過 }(0,0),(2,4),(4,0)\\text{ 的折線（如圖），}g(x)=\\int_0^x f(t)\\,dt,\\quad g'(3)=?", "2",
    ["graph-reading", "ftc", "moving-limits"], "FTC：g'(3)=f(3)，讀圖得 2。", 70, G1);
  num("gp-003", "derivatives", 4,
    "f\\ \\text{為過 }(0,0),(2,4),(4,0)\\text{ 的折線（如圖），}g(x)=\\int_0^x f(t)\\,dt\\ \\text{的反曲點 }x", "2",
    ["graph-reading", "ftc", "inflection"], "g''=f'，f 在 x=2 由升轉降，g 的凹向在那裡改變。", 85, G1);
  const G2 = { window: [-1, 7, -4, 6], polylines: [[[0, 4], [2, 0], [5, -2], [6, 0]]] };
  num("gp-004", "integrals", 3,
    "\\text{速度圖：}v\\ \\text{為過 }(0,4),(2,0),(5,-2),(6,0)\\text{ 的折線（如圖），}0\\le t\\le 6\\ \\text{的位移}", "0",
    ["graph-reading", "kinematics", "area"], "正面積 4（三角形），負面積 3+1=4，位移 0。", 90, G2);
  num("gp-005", "integrals", 4,
    "\\text{速度圖：}v\\ \\text{為過 }(0,4),(2,0),(5,-2),(6,0)\\text{ 的折線（如圖），}0\\le t\\le 6\\ \\text{的總路程}", "8",
    ["graph-reading", "kinematics", "area"], "路程取絕對值：4+3+1 = 8。", 90, G2);
  num("gp-006", "derivatives", 3,
    "f\\ \\text{為過 }(0,0),(1,2),(3,-2),(4,0)\\text{ 的折線（如圖），在 }(0,4)\\text{ 內不可微分的點有幾個？}", "2",
    ["graph-reading", "continuity"], "折角 x=1, 3 兩處左右斜率不同。", 60,
    { window: [-1, 5, -4, 4], polylines: [[[0, 0], [1, 2], [3, -2], [4, 0]]] });
  num("gp-007", "integrals", 4,
    "f\\ \\text{為過 }(0,2),(2,-2),(4,2)\\text{ 的折線（如圖），}\\int_0^4 |f(x)|\\,dx=?", "4",
    ["graph-reading", "area"], "四個全等三角形各面積 1（過零於 x=1,3），共 4。", 90,
    { window: [-1, 5, -4, 4], polylines: [[[0, 2], [2, -2], [4, 2]]] });
  num("gp-008", "derivatives", 4,
    "\\text{圖為 }f'\\text{ 的圖形：過 }(0,-3),(4,5)\\text{ 的直線。}f\\ \\text{在 }[0,4]\\text{ 的極小值位置 }x", "3/2",
    ["graph-reading", "optimization"], "f' 在 x=3/2 由負轉正，f 有極小。", 80,
    { window: [-1, 5, -5, 6], polylines: [[[0, -3], [4, 5]]] });
  num("gp-009", "derivatives", 4,
    "\\text{圖為 }f'\\text{ 的圖形：過 }(0,-2),(1,0),(2,2),(3,0),(4,-2)\\text{ 的折線。}f\\ \\text{的極大值位置 }x", "3",
    ["graph-reading", "optimization"], "f' 在 x=3 由正轉負 → 極大；x=1 由負轉正是極小。", 90,
    { window: [-1, 5, -4, 4], polylines: [[[0, -2], [1, 0], [2, 2], [3, 0], [4, -2]]] });
  num("gp-010", "integrals", 3,
    "f\\ \\text{為過 }(0,0),(1,2),(2,2),(3,0)\\text{ 的折線（如圖），}\\int_0^3 f(x)\\,dx=?", "4",
    ["graph-reading", "area"], "梯形面積：½(3+1)·2 = 4。", 65,
    { window: [-1, 4, -1, 4], polylines: [[[0, 0], [1, 2], [2, 2], [3, 0]]] });
  num("gp-011", "integrals", 5,
    "f\\ \\text{為過 }(0,2),(2,2),(4,-2),(6,-2)\\text{ 的折線（如圖），}g(x)=\\int_0^x f\\ \\text{在 }[0,6]\\text{ 的最大值}", "5",
    ["graph-reading", "ftc", "optimization"], "f 在 x=3 過零轉負，g 最大在 x=3：4（矩形）+1（三角形）= 5。", 120,
    { window: [-1, 7, -4, 4], polylines: [[[0, 2], [2, 2], [4, -2], [6, -2]]] });
  num("gp-012", "limits", 3,
    "\\text{如圖：}f\\ \\text{在 }[0,1)\\text{ 沿 }(0,0)\\to(1,2)\\text{ 直線、}x\\ge 1\\text{ 時 }f=3\\text{。求 }\\lim_{x\\to 1^-}f(x)", "2",
    ["graph-reading", "continuity"], "左極限沿直線逼近 (1,2)：答案 2（跳躍不連續）。", 60,
    { window: [-1, 3, -1, 5], polylines: [[[0, 0], [1, 2]], [[1, 3], [2.5, 3]]], points: [{ x: 1, y: 2, open: true }, { x: 1, y: 3 }] });
  num("gp-013", "derivatives", 4,
    "\\text{圖中虛線為 }f\\ \\text{在 }x=2\\text{ 的切線，通過 }(0,-1)\\text{ 與 }(5,9)\\text{。求 }f'(2)", "2",
    ["graph-reading", "tangent-normal"], "切線斜率 = (9−(−1))/(5−0) = 2 = f'(2)。", 70,
    { window: [-1, 6, -2, 10], curves: [{ expr: "x*x/2+1", domain: [-1, 4.2] }], dashed: [[[0, -1], [5, 9]]], points: [{ x: 2, y: 3 }] });
  num("gp-014", "integrals", 4,
    "\\text{如圖 }y=x^2\\text{。用梯形法（}n=2\\text{）估計 }\\int_0^1 x^2\\,dx", "3/8",
    ["graph-reading", "riemann-sum"], "T = ¼(f(0)+2f(½)+f(1)) = ¼(0+½+1) = 3/8（凹向上 → 高估）。", 90,
    { window: [-0.5, 1.5, -0.5, 1.6], curves: [{ expr: "x*x", domain: [-0.4, 1.25] }], dashed: [[[0, 0], [0.5, 0.25], [1, 1]]], points: [{ x: 0.5, y: 0.25 }, { x: 1, y: 1 }] });

  // ---- 獨立驗算規格（2026-10 高曝光題補驗算）----
  // 情境題的題幹是一段文字，自動辨識器讀不出結構；這裡把題幹的物理／幾何
  // 翻成被積函數或微分方程，數值積分／RK4 由驗算器自己跑 —— 不抄解答的代數，
  // 能換一種列式就換（鏈條用「剩下的重量」、水槽用柱座標體積分、形心用水平切片）。
  const VERIFY = {
    // 冷卻：T′ = k(T − 20)，k 只用「10 分鐘後 60°C」這筆資料定，再 RK4 跑到 t = 20
    "ap-gro-004": { m: "odeValue", f: "\\frac{1}{10}\\ln\\left(\\frac{60-20}{100-20}\\right)(y-20)", y0: [0, 100], at: 20 },
    // 降到 30°C 的時刻：模型 T(t) 由「4 分鐘後 60°C」定出，牛頓法解 T(t) = 30
    "ap-gro-005": { m: "root", f: "20+80\\exp\\left(\\frac{x}{4}\\ln\\left(\\frac{60-20}{100-20}\\right)\\right)-30", x0: 5 },
    // 鹽量 y′ = 流入 4·0.5 − 流出 4·y/100，y(0)=0
    "ap-mix-002": { m: "odeValue", f: "4\\cdot 0.5-\\frac{4y}{100}", y0: [0, 0], at: 25 },
    // 圓錐 V = πr²h/3 且 r = h；dh/dt = (dV/dt)/V′(h)
    "ap-rr-004": { m: "relatedRate", f: "\\frac{1}{3}\\pi h^2\\cdot h", v: "h", at: 3, given: "9\\pi" },
    // 虎克定律 F = kx，k = 20/0.1
    "ap-work-001": { m: "integral", f: "\\frac{20}{0.1}x", a: 0, b: 0.2 },
    "ap-work-002": { m: "integral", f: "200x", a: 0.1, b: 0.3 },
    // 已拉上 y 公尺時，還垂著的 (10−y) 公尺重 2·10·(10−y) 牛頓
    "ap-work-003": { m: "integral", v: "y", f: "2\\cdot 10\\cdot(10-y)", a: 0, b: 10 },
    // 柱座標體積分：高度 z 的水升到頂端 4 −z，dV = 2πr dr dz
    "ap-work-004": { m: "double", u: "r", v: "z", f: "10^4(4-z)\\cdot 2\\pi r", a: 0, b: 2, c: 0, d: 4 },
    // 形心定義 x̄ = ∫∫x dA / ∫∫dA（鉛直切片）
    "ap-cen-001": { m: "value", f: "\\frac{\\int_0^1\\int_0^{x^2}x\\,dy\\,dx}{\\int_0^1\\int_0^{x^2}1\\,dy\\,dx}" },
    // 上半圓盤 ȳ：水平切片，高度 y 的切片寬 2√(1−y²)
    "ap-cen-002": { m: "value", f: "\\frac{\\int_0^1 y\\cdot 2\\sqrt{1-y^2}\\,dy}{\\int_0^1 2\\sqrt{1-y^2}\\,dy}" }
  };
  problems.forEach((problem) => {
    if (VERIFY[problem.id]) problem.verify = VERIFY[problem.id];
  });

  window.BUZZ_PROBLEMS = (window.BUZZ_PROBLEMS || []).concat(problems);
})();

/* ═══ 課程缺口補題（3A–3E 導數應用，cg-3a- ～ cg-3e-，2026-10）═══
   課程寫課時記下的缺口：f′ 不存在的臨界點與定義域檢查、斷開定義域的增減與凹性、
   尖角處的一階判別、加速／減速、切線高估低估、f″ 不存在或不換號的反曲點、二階判別失效、
   x→−∞ 與非有理函數的漸近線、作圖前置（定義域、截距、奇偶）與一致性檢查、
   答案在端點的最佳化、相對誤差、Rolle 數根與條件檢查、均值定理適用性、
   L'Hôpital 的誤用與失效、∞⁰ 與通分型 ∞−∞。
   判斷題一律走 choice：每個誘答都被數值條件（導數、極限、見證函數）正面推翻。 */
(function () {
  "use strict";

  const SOURCE = "Buzz course gap fill";
  const STORY = "story-problem";
  // 數值路徑的小幫手：某點的一階／二階導數、v·a 的乘積（加速或減速只看這個正負）
  const D = (f, at, order) => (order ? { m: "deriv", f, at: [at], order } : { m: "deriv", f, at: [at] });
  const VA = (f, t) => ({ m: "let", f: "v\\cdot a", with: { v: D(f, t), a: D(f, t, 2) } });
  const V = (f) => ({ m: "value", f });

  const problems = [
    /* ── 3.1 臨界點：f′ 不存在的點、定義域檢查 ── */
    { id: "cg-3a-001", topic: "derivatives", rank: 1, answerKind: "set",
      prompt: "\\text{求 }f(x)=x+2|x-1|\\text{ 的所有臨界點}",
      answer: "{1}", timeLimit: 45,
      tags: ["critical-undefined-derivative", "critical-points", "absolute-value"],
      hints: ["把絕對值拆成 x<1 與 x>1 兩段，各自求 f′。", "臨界點也包含「f 有定義、但 f′ 不存在」的點。"],
      solution: "x<1 時 f=−x+2，f′=−1；x>1 時 f=3x−2，f′=3。f′ 沒有零點，但在 x=1 左右斜率不同，f′(1) 不存在，所以唯一的臨界點是 x=1。",
      
      verify: { m: "critical", f: "x+2|x-1|", range: [-6, 6] } },
    { id: "cg-3a-002", topic: "derivatives", rank: 2, answerKind: "set",
      prompt: "\\text{求 }f(x)=x-3x^{2/3}\\text{ 的所有臨界點}",
      answer: "{0, 8}", timeLimit: 60,
      tags: ["critical-undefined-derivative", "critical-points", "radical"],
      hints: ["f′(x)=1−2x^{−1/3}，通分寫成一個分式。", "分子為 0 的點與分母為 0 的點都要看：f 在那裡有沒有定義？"],
      solution: "f′(x)=1−2x^{−1/3}=(x^{1/3}−2)/x^{1/3}。分子為 0：x^{1/3}=2，x=8；分母為 0：x=0，而 f(0)=0 有定義、f′(0) 不存在。臨界點 {0, 8}。",
      
      verify: { m: "critical", f: "x-3(x^2)^{1/3}", range: [-6, 20] } },
    { id: "cg-3a-003", topic: "derivatives", rank: 2, answerKind: "set",
      prompt: "\\text{求 }f(x)=\\left(x^2-4\\right)^{2/3}\\text{ 的所有臨界點}",
      answer: "{-2, 0, 2}", timeLimit: 70,
      tags: ["critical-undefined-derivative", "critical-points", "chain-rule"],
      hints: ["用連鎖律：f′(x)=(2/3)(x²−4)^{−1/3}·2x。", "負指數代表分母；分母為 0 的地方 f 本身有沒有定義？"],
      solution: "f′(x)=4x/(3(x²−4)^{1/3})。分子為 0：x=0；分母為 0：x=±2，這兩點 f=0 有定義但 f′ 不存在。臨界點 {−2, 0, 2}。",
      
      verify: { m: "critical", f: "((x^2-4)^2)^{1/3}", range: [-6, 6] } },
    { id: "cg-3a-004", topic: "derivatives", rank: 2, answerKind: "set",
      prompt: "\\text{求 }f(x)=x^2-8\\ln x\\text{ 的所有臨界點}",
      answer: "{2}", timeLimit: 50,
      tags: ["critical-domain-check", "critical-points", "log", "domain-aware"],
      hints: ["先寫定義域。", "f′ 通分成一個分式後，分子的根、分母的根都要拿去跟定義域比。"],
      solution: "定義域 x>0。f′(x)=2x−8/x=2(x²−4)/x。分子為 0 得 x=±2，但 −2 不在定義域；分母為 0 的 x=0 也不在定義域，不算臨界點。臨界點只有 {2}。",
      
      verify: { m: "critical", f: "x^2-8\\ln x", range: [0.05, 12] } },
    { id: "cg-3a-005", topic: "derivatives", rank: 3, answerKind: "set",
      prompt: "\\text{求 }f(x)=\\ln\\left(x^2-1\\right)-x\\text{ 的所有臨界點}",
      answer: "{1+sqrt(2)}", timeLimit: 90,
      tags: ["critical-domain-check", "critical-points", "log", "domain-aware"],
      hints: ["定義域是 x²−1>0，也就是 |x|>1。", "f′ 通分後分子是二次式；用公式解出兩個根，再一個一個檢查在不在定義域。"],
      solution: "定義域 |x|>1。f′=2x/(x²−1)−1=−(x²−2x−1)/(x²−1)。分子為 0：x=1±√2；1−√2≈−0.41 不在定義域。分母為 0 的 ±1 也不在定義域。臨界點 {1+√2}。",
      
      verify: { m: "critical", f: "\\ln(x^2-1)-x", range: [-8, 8] } },

    /* ── 3.2 增減區間：定義域斷開 ── */
    { id: "cg-3a-006", topic: "derivatives", rank: 2, answerKind: "interval",
      prompt: "\\text{求 }f(x)=\\dfrac{x+1}{x-3}\\text{ 的遞減區間（寫成區間，多段用 U）}",
      answer: "(-inf, 3) U (3, inf)", timeLimit: 60,
      tags: ["monotone-domain-split", "monotonicity", "rational-function"],
      hints: ["用商的微分法則算 f′，看它的正負。", "x=3 不在定義域；在它兩邊的區間可以合寫成一段嗎？比較 f(0) 與 f(4)。"],
      solution: "f′(x)=((x−3)−(x+1))/(x−3)²=−4/(x−3)²<0，但 x=3 不在定義域。f(0)=−1/3<f(4)=5，跨過 x=3 不是遞減，所以要寫成兩段 (−∞,3) U (3,∞)。",
      
      verify: { m: "choice", note: "decreasing 掃描會把 x=3 這一個洞併掉；改驗四段 f′ 的正負與 1/f 的零點（極點）",
        options: [{ say: "(-inf, 3) U (3, inf)", all: [
          { v: D("\\frac{x+1}{x-3}", -5), lt: 0 }, { v: D("\\frac{x+1}{x-3}", 2.9), lt: 0 },
          { v: D("\\frac{x+1}{x-3}", 3.1), lt: 0 }, { v: D("\\frac{x+1}{x-3}", 10), lt: 0 },
          { v: { m: "root", f: "\\frac{x-3}{x+1}", x0: 2.5 }, eq: 3 },
          { v: V("\\frac{0+1}{0-3}-\\frac{4+1}{4-3}"), lt: 0 }] }] } },
    { id: "cg-3a-007", topic: "derivatives", rank: 2, answerKind: "interval",
      prompt: "\\text{求 }f(x)=\\dfrac{x^2}{x^2-1}\\text{ 的遞增區間（寫成區間，多段用 U）}",
      answer: "(-inf, -1) U (-1, 0)", timeLimit: 75,
      tags: ["monotone-domain-split", "monotonicity", "rational-function"],
      hints: ["商的微分法則：分子化簡後只剩一項。", "分母 (x²−1)² 恆正；定義域少了哪兩點？"],
      solution: "f′(x)=(2x(x²−1)−x²·2x)/(x²−1)²=−2x/(x²−1)²。x<0 時 f′>0，但 x=−1 不在定義域，所以遞增區間是 (−∞,−1) U (−1,0)。",
      
      verify: { m: "choice", note: "increasing 掃描會把 x=−1 的洞併掉；改驗各段 f′ 的正負、極點與臨界點",
        options: [{ say: "(-inf, -1) U (-1, 0)", all: [
          { v: D("\\frac{x^2}{x^2-1}", -3), gt: 0 }, { v: D("\\frac{x^2}{x^2-1}", -1.1), gt: 0 },
          { v: D("\\frac{x^2}{x^2-1}", -0.5), gt: 0 }, { v: D("\\frac{x^2}{x^2-1}", 0.5), lt: 0 },
          { v: D("\\frac{x^2}{x^2-1}", 2), lt: 0 },
          { v: { m: "root", f: "\\frac{x^2-1}{x^2}", x0: -1.3 }, eq: -1 },
          { v: { m: "criticalPoint", f: "\\frac{x^2}{x^2-1}", x0: 0.3 }, eq: 0 }] }] } },

    /* ── 3.3 一階導數判別：尖角、f′ 不存在；直接給 f 問極值 ── */
    { id: "cg-3a-008", topic: "derivatives", rank: 2, answerKind: "set",
      prompt: "\\text{求 }f(x)=x^{2/3}(x+5)\\text{ 所有局部極小點的 }x\\text{ 座標}",
      answer: "{0}", timeLimit: 80,
      tags: ["fdt-nondifferentiable", "first-derivative-test", "radical"],
      hints: ["展開成 x^{5/3}+5x^{2/3} 再微分，通分成一個分式。", "f′=0 的點與 f′ 不存在的點都是臨界點，各自看 f′ 左右的正負。"],
      solution: "f′=(5/3)x^{2/3}+(10/3)x^{−1/3}=5(x+2)/(3x^{1/3})。臨界點 x=−2 與 x=0（f′ 不存在）。f′ 在 −2 由正變負（極大），在 0 由負變正（極小），局部極小點只有 x=0。",
      
      verify: { m: "localMin", f: "(x^2)^{1/3}(x+5)", range: [-8, 6] } },
    { id: "cg-3a-009", topic: "derivatives", rank: 2, answerKind: "numeric",
      prompt: "\\text{求 }f(x)=x^2-6|x|+1\\text{ 的局部極大值}",
      answer: "1", timeLimit: 70,
      tags: ["fdt-nondifferentiable", "first-derivative-test", "absolute-value"],
      hints: ["分 x>0 與 x<0 兩段寫 f′。", "x=0 處 f′ 不存在，看 f′ 在 0 左右的正負。"],
      solution: "x>0：f′=2x−6；x<0：f′=2x+6。臨界點 x=±3 與 x=0（尖角）。f′ 在 0 左邊接近 6、右邊接近 −6，由正變負，x=0 是局部極大，值 f(0)=1；x=±3 是局部極小。",
      
      verify: { m: "extremum1d", f: "x^2-6|x|+1", v: "x", lo: -2, hi: 2, kind: "max" } },
    { id: "cg-3a-010", topic: "derivatives", rank: 1, answerKind: "numeric",
      prompt: "\\text{求 }f(x)=x^3-12x+5\\text{ 的局部極大值}",
      answer: "21", timeLimit: 50,
      tags: ["fdt-sign-change", "first-derivative-test", "polynomial"],
      hints: ["令 f′(x)=0 找臨界點。", "f′ 由正變負的那一點才是局部極大，把它代回 f。"],
      solution: "f′=3x²−12=3(x−2)(x+2)，臨界點 x=±2。f′ 在 −2 由正變負，局部極大值 f(−2)=−8+24+5=21。",
      
      verify: { m: "extremum1d", f: "x^3-12x+5", v: "x", lo: -3, hi: 0, kind: "max" } },
    { id: "cg-3a-011", topic: "derivatives", rank: 2, answerKind: "numeric",
      prompt: "f(x)=2x^3-3x^2-36x+1\\text{。求「局部極大值}-\\text{局部極小值」}",
      answer: "125", timeLimit: 80,
      tags: ["fdt-sign-change", "first-derivative-test", "polynomial"],
      hints: ["f′(x)=6x²−6x−36，先提出 6 再分解。", "分別判斷兩個臨界點是極大還是極小，再各自代回 f。"],
      solution: "f′=6(x−3)(x+2)。f′ 在 −2 由正變負：局部極大 f(−2)=−16−12+72+1=45；在 3 由負變正：局部極小 f(3)=54−27−108+1=−80。相減 45−(−80)=125。",
      
      verify: { m: "let", f: "M-n", with: {
        M: { m: "extremum1d", f: "2x^3-3x^2-36x+1", v: "x", lo: -3, hi: 0, kind: "max" },
        n: { m: "extremum1d", f: "2x^3-3x^2-36x+1", v: "x", lo: 0, hi: 5, kind: "min" } } } },

    /* ── 3.4 二階導數：加速／減速、f′ 的增減 ── */
    { id: "cg-3a-012", topic: "derivatives", rank: 2, answerKind: "text",
      prompt: "\\text{質點位置 }s(t)=t^3-9t^2+24t\\text{（公尺，}t\\text{ 秒）。在 }t=1\\text{ 秒時，質點的速率正在變快（加速）還是變慢（減速）？}",
      answers: ["減速", "變慢", "在減速"], canonical: "減速", answer: "減速", distractors: ["加速", "等速"], timeLimit: 60,
      tags: ["second-deriv-speeding-up", "kinematics", STORY],
      hints: ["分別算 v(1) 與 a(1) 的正負號。", "速率變快或變慢，看 v 與 a 同號還是異號。"],
      solution: "v=3t²−18t+24，v(1)=9>0；a=6t−18，a(1)=−12<0。速度與加速度異號，速率在變小：減速。",
      
      verify: { m: "choice", options: [
        { say: "減速", all: [{ v: VA("x^3-9x^2+24x", 1), lt: 0 }] },
        { say: "加速", all: [{ v: VA("x^3-9x^2+24x", 1), gt: 0 }] },
        { say: "等速", all: [{ v: D("x^3-9x^2+24x", 1, 2), eq: 0 }] }] } },
    { id: "cg-3a-013", topic: "derivatives", rank: 3, answerKind: "interval",
      prompt: "\\text{質點位置 }s(t)=t^3-6t^2+9t\\text{（公尺，}t>0\\text{ 秒）。求質點在減速（速率變小）的時段（寫成開區間，多段用 U）}",
      answer: "(0, 1) U (2, 3)", timeLimit: 120,
      tags: ["second-deriv-speeding-up", "kinematics", STORY, "sign-chart"],
      hints: ["v=s′、a=s″，分別找出它們變號的時刻。", "把 t>0 切成幾段，在每一段看 v 與 a 是不是異號。"],
      solution: "v=3(t−1)(t−3)，a=6(t−2)。0<t<1：v>0、a<0 減速；1<t<2：同為負，加速；2<t<3：v<0、a>0 減速；t>3：同為正，加速。減速時段 (0,1) U (2,3)。",
      
      verify: { m: "choice", note: "速率的增減區間在 t=0 邊界上掃描會變成 −∞；改驗各段 v·a 的正負與 v、a 的零點",
        options: [{ say: "(0, 1) U (2, 3)", all: [
          { v: VA("x^3-6x^2+9x", 0.5), lt: 0 }, { v: VA("x^3-6x^2+9x", 1.5), gt: 0 },
          { v: VA("x^3-6x^2+9x", 2.5), lt: 0 }, { v: VA("x^3-6x^2+9x", 4), gt: 0 },
          { v: { m: "criticalPoint", f: "x^3-6x^2+9x", x0: 0.8 }, eq: 1 },
          { v: { m: "criticalPoint", f: "x^3-6x^2+9x", x0: 3.3 }, eq: 3 },
          { v: { m: "criticalPoint", f: "x^3-6x^2+9x", x0: 2.2, order: 2 }, eq: 2 }] }] } },
    { id: "cg-3a-014", topic: "derivatives", rank: 2, answerKind: "interval",
      prompt: "f(x)=x^3-6x^2+5x\\text{。求 }f'\\text{ 遞增的區間}",
      answer: "(2, inf)", timeLimit: 50,
      tags: ["second-deriv-fprime-monotone", "second-derivative", "polynomial"],
      hints: ["f′ 遞增，要看 f′ 的導數，也就是 f″ 的正負。", "f″ 是一次式，找它大於 0 的範圍。"],
      solution: "f′=3x²−12x+5，f′ 的導數 f″=6x−12>0 ⇔ x>2。f′ 在 (2,∞) 遞增。",
      
      verify: { m: "concaveUp", f: "x^3-6x^2+5x", range: [-20, 20] } },
    { id: "cg-3a-015", topic: "derivatives", rank: 2, answerKind: "interval",
      prompt: "\\text{已知 }f'(x)=x^2e^{-x}\\text{。求 }f'\\text{ 遞增的區間}",
      answer: "(0, 2)", timeLimit: 70,
      tags: ["second-deriv-fprime-monotone", "second-derivative", "exponential"],
      hints: ["對 f′ 再微分一次（乘積法則），提出 e^{−x}。", "e^{−x} 恆正，正負只看剩下的二次式。"],
      solution: "f″=(x²e^{−x})′=2xe^{−x}−x²e^{−x}=x(2−x)e^{−x}。e^{−x}>0，f″>0 ⇔ x(2−x)>0 ⇔ 0<x<2，所以 f′ 在 (0,2) 遞增。",
      
      verify: { m: "increasing", f: "x^2e^{-x}", range: [-20, 20] } },

    /* ── 3.5 凹向：切線高估低估、f′ 與 f″ 分工、斷開的定義域 ── */
    { id: "cg-3a-016", topic: "derivatives", rank: 2, answerKind: "text",
      prompt: "\\text{用 }f(x)=\\sqrt{x}\\text{ 在 }x=4\\text{ 的切線估計 }\\sqrt{4.1}\\text{。不必算真值，只看凹性：這個估計是高估還是低估？}",
      answers: ["高估", "偏高", "估計值比較大"], canonical: "高估", answer: "高估", distractors: ["低估", "剛好相等"], timeLimit: 50,
      tags: ["concavity-tangent-position", "concavity", "linear-approximation"],
      hints: ["算 f″(x) 在 x>0 的正負。", "凹向下的曲線，切線在曲線的上方還是下方？"],
      solution: "f″(x)=−(1/4)x^{−3/2}<0，√x 凹向下，切線落在曲線上方，所以切線估計值大於真值：高估。",
      
      verify: { m: "choice", options: [
        { say: "高估", all: [{ v: { m: "linApprox", f: "\\sqrt{x}", a: 4, dx: 0.1 }, gt: V("\\sqrt{4.1}") }] },
        { say: "低估", all: [{ v: { m: "linApprox", f: "\\sqrt{x}", a: 4, dx: 0.1 }, lt: V("\\sqrt{4.1}") }] },
        { say: "剛好相等", all: [{ v: { m: "linApprox", f: "\\sqrt{x}", a: 4, dx: 0.1 }, eq: V("\\sqrt{4.1}"), tol: 1e-9 }] }] } },
    { id: "cg-3a-017", topic: "derivatives", rank: 2, answerKind: "text",
      prompt: "\\text{用 }f(x)=\\dfrac{1}{x}\\text{ 在 }x=2\\text{ 的切線估計 }\\dfrac{1}{1.9}\\text{。只看凹性：這個估計是高估還是低估？}",
      answers: ["低估", "偏低", "估計值比較小"], canonical: "低估", answer: "低估", distractors: ["高估", "剛好相等"], timeLimit: 50,
      tags: ["concavity-tangent-position", "concavity", "linear-approximation"],
      hints: ["算 f″(x) 在 x>0 的正負。", "凹向上的曲線，切線在曲線的上方還是下方？"],
      solution: "f″(x)=2/x³>0（x>0），1/x 凹向上，切線落在曲線下方，所以估計值小於真值：低估。",
      
      verify: { m: "choice", options: [
        { say: "低估", all: [{ v: { m: "linApprox", f: "\\frac{1}{x}", a: 2, dx: -0.1 }, lt: V("\\frac{1}{1.9}") }] },
        { say: "高估", all: [{ v: { m: "linApprox", f: "\\frac{1}{x}", a: 2, dx: -0.1 }, gt: V("\\frac{1}{1.9}") }] },
        { say: "剛好相等", all: [{ v: { m: "linApprox", f: "\\frac{1}{x}", a: 2, dx: -0.1 }, eq: V("\\frac{1}{1.9}"), tol: 1e-9 }] }] } },
    { id: "cg-3a-018", topic: "derivatives", rank: 1, answerKind: "text",
      prompt: "f(x)=\\dfrac{1}{x}\\text{ 在 }x>0\\text{ 這一段的圖形是哪一種？}",
      answers: ["遞減且凹向上"], canonical: "遞減且凹向上", answer: "遞減且凹向上",
      distractors: ["遞減且凹向下", "遞增且凹向上", "遞增且凹向下"], timeLimit: 45,
      tags: ["concavity-vs-monotone", "concavity", "monotonicity"],
      hints: ["增減看 f′ 的正負。", "凹向看 f″ 的正負——兩件事分開判斷。"],
      solution: "f′=−1/x²<0，遞減；f″=2/x³>0（x>0），凹向上。增減與凹向是兩個獨立的問題。",
      
      verify: { m: "choice", options: [
        { say: "遞減且凹向上", all: [{ v: D("\\frac{1}{x}", 0.5), lt: 0 }, { v: D("\\frac{1}{x}", 3), lt: 0 }, { v: D("\\frac{1}{x}", 0.5, 2), gt: 0 }, { v: D("\\frac{1}{x}", 3, 2), gt: 0 }] },
        { say: "遞減且凹向下", all: [{ v: D("\\frac{1}{x}", 1, 2), lt: 0 }] },
        { say: "遞增且凹向上", all: [{ v: D("\\frac{1}{x}", 1), gt: 0 }] },
        { say: "遞增且凹向下", all: [{ v: D("\\frac{1}{x}", 1), gt: 0 }, { v: D("\\frac{1}{x}", 1, 2), lt: 0 }] }] } },
    { id: "cg-3a-019", topic: "derivatives", rank: 2, answerKind: "text",
      prompt: "\\text{已知 }f'(x)=\\dfrac{1}{x}\\ (x>0)\\text{。}f\\text{ 在 }x>0\\text{ 上的圖形是哪一種？}",
      answers: ["遞增且凹向下"], canonical: "遞增且凹向下", answer: "遞增且凹向下",
      distractors: ["遞增且凹向上", "遞減且凹向下", "遞減且凹向上"], timeLimit: 50,
      tags: ["concavity-vs-monotone", "concavity", "monotonicity"],
      hints: ["f 的增減：看題目給的 f′ 本身的正負。", "f 的凹向：看 f′ 自己是在變大還是變小。"],
      solution: "f′=1/x>0，所以 f 遞增；f″=(1/x)′=−1/x²<0，所以 f 凹向下。f′ 是正的、但越來越小。",
      
      verify: { m: "choice", options: [
        { say: "遞增且凹向下", all: [{ v: V("\\frac{1}{0.5}"), gt: 0 }, { v: V("\\frac{1}{3}"), gt: 0 }, { v: D("\\frac{1}{x}", 0.5), lt: 0 }, { v: D("\\frac{1}{x}", 3), lt: 0 }] },
        { say: "遞增且凹向上", all: [{ v: D("\\frac{1}{x}", 1), gt: 0 }] },
        { say: "遞減且凹向下", all: [{ v: V("\\frac{1}{1}"), lt: 0 }] },
        { say: "遞減且凹向上", all: [{ v: V("\\frac{1}{1}"), lt: 0 }, { v: D("\\frac{1}{x}", 1), gt: 0 }] }] } },
    { id: "cg-3a-020", topic: "derivatives", rank: 2, answerKind: "interval",
      prompt: "\\text{求 }f(x)=\\dfrac{x}{x+1}\\text{ 凹向上的區間}",
      answer: "(-inf, -1)", timeLimit: 60,
      tags: ["concavity-domain-split", "concavity", "rational-function"],
      hints: ["先把 f 寫成 1−1/(x+1)，微分比較快。", "f″ 的正負由 (x+1)³ 決定；x=−1 不在定義域。"],
      solution: "f=1−1/(x+1)，f′=1/(x+1)²，f″=−2/(x+1)³。x<−1 時 (x+1)³<0，f″>0，凹向上；x>−1 時凹向下。凹向上區間 (−∞,−1)。",
      
      verify: { m: "concaveUp", f: "\\frac{x}{x+1}", range: [-20, 20] } },

    /* ── 3.6 反曲點：f″ 不存在、f″=0 但不換號 ── */
    { id: "cg-3a-021", topic: "derivatives", rank: 2, answerKind: "set",
      prompt: "\\text{求 }f(x)=\\sqrt[3]{x-1}+2\\text{ 所有反曲點的 }x\\text{ 座標}",
      answer: "{1}", timeLimit: 60,
      tags: ["inflection-undefined-second", "inflection", "radical"],
      hints: ["寫成 (x−1)^{1/3}+2，微分兩次。", "f″ 永遠不等於 0，但有一點 f″ 不存在；看那一點兩側 f″ 的正負，並確認 f 在那裡有定義。"],
      solution: "f′=(1/3)(x−1)^{−2/3}，f″=−(2/9)(x−1)^{−5/3}。f″ 沒有零點，但在 x=1 不存在；x<1 時 f″>0、x>1 時 f″<0，凹向改變且 f(1)=2 有定義，所以 x=1 是反曲點。",
      
      verify: { m: "inflection", f: "\\sgn(x-1)|x-1|^{1/3}+2", range: [-6, 6] } },
    { id: "cg-3a-022", topic: "derivatives", rank: 3, answerKind: "set",
      prompt: "\\text{求 }f(x)=x^{1/3}(x+4)\\text{ 所有反曲點的 }x\\text{ 座標}",
      answer: "{0, 2}", timeLimit: 110,
      tags: ["inflection-undefined-second", "inflection", "radical"],
      hints: ["展開成 x^{4/3}+4x^{1/3}，微分兩次後提出 x^{−5/3}。", "f″=0 的點與 f″ 不存在的點都要檢查兩側正負。"],
      solution: "f′=(4/3)x^{1/3}+(4/3)x^{−2/3}，f″=(4/9)x^{−2/3}−(8/9)x^{−5/3}=(4/9)x^{−5/3}(x−2)。x<0：f″>0；0<x<2：f″<0；x>2：f″>0。x=0（f″ 不存在）與 x=2（f″=0）都換號，反曲點 {0, 2}。",
      
      verify: { m: "inflection", f: "\\sgn(x)|x|^{1/3}(x+4)", range: [-6, 8] } },
    { id: "cg-3a-023", topic: "derivatives", rank: 3, answerKind: "set",
      prompt: "\\text{求 }f(x)=x^5-5x^4+1\\text{ 所有反曲點的 }x\\text{ 座標}",
      answer: "{3}", timeLimit: 80,
      tags: ["inflection-sign-check", "inflection", "polynomial"],
      hints: ["f″ 可以提出 x²。", "f″=0 的每一個根都要檢查兩側有沒有換號。"],
      solution: "f″=20x³−60x²=20x²(x−3)。x=0 時 f″=0，但 x² 不換號，兩側 f″ 都是負的，不是反曲點；x=3 兩側由負變正，是反曲點。答案 {3}。",
      
      verify: { m: "choice", note: "inflection 掃描會把 f″ 的偶重根 x=0 也算成根；改驗 f″ 各段正負與換號點",
        options: [{ say: "{3}", all: [
          { v: D("x^5-5x^4+1", -1, 2), lt: 0 }, { v: D("x^5-5x^4+1", 1, 2), lt: 0 },
          { v: D("x^5-5x^4+1", 2.9, 2), lt: 0 }, { v: D("x^5-5x^4+1", 3.1, 2), gt: 0 },
          { v: D("x^5-5x^4+1", 5, 2), gt: 0 },
          // f″(3)=0 直接驗（原本用 criticalPoint 從 3.5 找 f″ 的根，CI 的機器上找不到，本機找得到）
          { v: D("x^5-5x^4+1", 3, 2), eq: 0, tol: 1e-4 }] }] } },
    { id: "cg-3a-024", topic: "derivatives", rank: 2, answerKind: "text",
      prompt: "f(x)=(x-1)^4+x\\text{ 滿足 }f''(1)=0\\text{。}x=1\\text{ 是不是 }f\\text{ 的反曲點？}",
      answers: ["不是"], canonical: "不是", answer: "不是",
      distractors: ["是，因為 f″(1)=0", "是，因為 f′(1)=0"], timeLimit: 50,
      tags: ["inflection-sign-check", "inflection", "polynomial"],
      hints: ["f″(1)=0 只是候選，還要看 f″ 在 1 的兩側。", "把 f″ 算出來，看它在 x=1 左右的正負。"],
      solution: "f″=12(x−1)²≥0，在 x=1 兩側都是正的，凹向沒有改變，所以 x=1 不是反曲點。f′(1)=1 也不是 0。",
      
      verify: { m: "choice", options: [
        { say: "不是", all: [{ v: D("(x-1)^4+x", 0.8, 2), gt: 0 }, { v: D("(x-1)^4+x", 1.2, 2), gt: 0 }] },
        { say: "是，因為 f″(1)=0", all: [{ v: D("(x-1)^4+x", 1, 2), eq: 0, tol: 1e-4 }, { v: D("(x-1)^4+x", 0.8, 2), lt: 0 }] },
        { say: "是，因為 f′(1)=0", all: [{ v: D("(x-1)^4+x", 1), eq: 0 }] }] } },

    /* ── 3.7 二階導數判別：失效時改一階、直接套用 ── */
    { id: "cg-3a-025", topic: "derivatives", rank: 2, answerKind: "text",
      prompt: "f(x)=x^4-4x^3\\text{ 在 }x=0\\text{ 有 }f'(0)=0\\text{、}f''(0)=0\\text{，二階判別失效。改用一階判別，}x=0\\text{ 是什麼點？}",
      answers: ["不是極值", "不是局部極值", "都不是"], canonical: "不是極值", answer: "不是極值",
      distractors: ["局部極大", "局部極小"], timeLimit: 60,
      tags: ["sdt-inconclusive", "second-derivative-test", "first-derivative-test"],
      hints: ["把 f′ 因式分解。", "看 f′ 在 0 的左邊與右邊是什麼號。"],
      solution: "f′=4x³−12x²=4x²(x−3)。x 在 0 附近時 x−3<0、x²>0，f′ 在 0 兩側都是負的，不換號，所以 x=0 不是極值（f 在那裡一路往下）。",
      
      verify: { m: "choice", options: [
        { say: "不是極值", all: [{ v: D("x^4-4x^3", -0.1), lt: 0 }, { v: D("x^4-4x^3", 0.1), lt: 0 }] },
        { say: "局部極大", all: [{ v: D("x^4-4x^3", -0.1), gt: 0 }, { v: D("x^4-4x^3", 0.1), lt: 0 }] },
        { say: "局部極小", all: [{ v: D("x^4-4x^3", -0.1), lt: 0 }, { v: D("x^4-4x^3", 0.1), gt: 0 }] }] } },
    { id: "cg-3a-026", topic: "derivatives", rank: 3, answerKind: "numeric",
      prompt: "\\text{求 }f(x)=x^4-8x^3+24x^2-32x+19\\text{ 的局部極小值}",
      answer: "3", timeLimit: 100,
      tags: ["sdt-inconclusive", "second-derivative-test", "first-derivative-test"],
      hints: ["f′ 提出 4 之後，看看是不是某個一次式的完全立方。", "唯一的臨界點上 f″ 是 0，二階判別說不出結論，改看 f′ 的正負。"],
      solution: "f′=4x³−24x²+48x−32=4(x−2)³，唯一臨界點 x=2，f″(2)=12(2−2)²=0，二階判別失效。f′ 在 2 由負變正，局部極小值 f(2)=16−64+96−64+19=3。",
      
      verify: { m: "extremum1d", f: "x^4-8x^3+24x^2-32x+19", v: "x", lo: -2, hi: 6, kind: "min" } },
    { id: "cg-3a-027", topic: "derivatives", rank: 1, answerKind: "text",
      prompt: "\\text{已知 }f\\text{ 二階可微，}f'(2)=0\\text{ 且 }f''(2)=-5\\text{。}x=2\\text{ 是什麼點？}",
      answers: ["局部極大", "局部極大值", "極大"], canonical: "局部極大", answer: "局部極大",
      distractors: ["局部極小", "反曲點"], timeLimit: 40,
      tags: ["sdt-apply", "second-derivative-test"],
      hints: ["f′(2)=0：切線水平。", "f″(2) 的正負告訴你那附近是凹向上還是凹向下。"],
      solution: "二階判別：f′(2)=0 且 f″(2)<0，曲線在 2 附近凹向下，水平切線點在山頂，所以是局部極大。f″ 在 2 附近不換號，也不是反曲點。",
      
      verify: { m: "choice", note: "見證函數 −(5/2)(x−2)² 滿足兩個條件，用它推翻誘答；正解是二階判別本身",
        options: [
          { say: "局部極大", given: [{ v: D("-\\frac{5}{2}(x-2)^2", 2), eq: 0 }, { v: D("-\\frac{5}{2}(x-2)^2", 2, 2), eq: -5, tol: 1e-4 }],
            all: [{ v: D("-\\frac{5}{2}(x-2)^2", 1.9), gt: 0 }, { v: D("-\\frac{5}{2}(x-2)^2", 2.1), lt: 0 }] },
          { say: "局部極小", given: [{ v: D("-\\frac{5}{2}(x-2)^2", 2), eq: 0 }, { v: D("-\\frac{5}{2}(x-2)^2", 2, 2), eq: -5, tol: 1e-4 }],
            all: [{ v: D("-\\frac{5}{2}(x-2)^2", 1.9), lt: 0 }, { v: D("-\\frac{5}{2}(x-2)^2", 2.1), gt: 0 }] },
          { say: "反曲點", given: [{ v: D("-\\frac{5}{2}(x-2)^2", 2), eq: 0 }, { v: D("-\\frac{5}{2}(x-2)^2", 2, 2), eq: -5, tol: 1e-4 }],
            all: [{ v: { m: "let", f: "p\\cdot q", with: { p: D("-\\frac{5}{2}(x-2)^2", 1.9, 2), q: D("-\\frac{5}{2}(x-2)^2", 2.1, 2) } }, lt: 0 }] }] } },
    { id: "cg-3a-028", topic: "derivatives", rank: 2, answerKind: "numeric",
      prompt: "\\text{用二階導數判別，求 }f(x)=x^3-3x^2-9x+2\\text{ 的局部極小值}",
      answer: "-25", timeLimit: 60,
      tags: ["sdt-apply", "second-derivative-test", "polynomial"],
      hints: ["先解 f′(x)=0。", "把兩個臨界點代進 f″，正的那個是極小。"],
      solution: "f′=3x²−6x−9=3(x−3)(x+1)，f″=6x−6。f″(3)=12>0 → 局部極小 f(3)=27−27−27+2=−25；f″(−1)=−12<0 → 局部極大。",
      
      verify: { m: "extremum1d", f: "x^3-3x^2-9x+2", v: "x", lo: 0, hi: 6, kind: "min" } },

    /* ── 3.8 漸近線：x→−∞、非有理函數的垂直與斜漸近線 ── */
    { id: "cg-3b-001", topic: "limits", rank: 2, answerKind: "numeric",
      prompt: "f(x)=\\dfrac{3x}{\\sqrt{x^2+4}}\\text{ 在 }x\\to-\\infty\\text{ 的水平漸近線是 }y=c\\,\\text{，求 }c",
      answer: "-3", timeLimit: 60,
      tags: ["asymptote-negative-infinity-root", "asymptote", "limit-at-infinity", "radical"],
      hints: ["分子分母同除以 |x|，因為 √(x²)=|x|。", "x<0 時 |x|=−x，分子除以 |x| 會多一個負號。"],
      solution: "x<0 時 √(x²+4)=|x|√(1+4/x²)=−x√(1+4/x²)。f=3x/(−x√(1+4/x²))=−3/√(1+4/x²)→−3。（x→+∞ 時是 y=3，兩邊不同。）",
      
      verify: { m: "limit", f: "\\frac{3x}{\\sqrt{x^2+4}}", at: "-inf" } },
    { id: "cg-3b-002", topic: "limits", rank: 3, answerKind: "numeric",
      prompt: "f(x)=\\sqrt{4x^2+x}+2x\\text{ 在 }x\\to-\\infty\\text{ 的水平漸近線是 }y=c\\,\\text{，求 }c",
      answer: "-1/4", timeLimit: 100,
      tags: ["asymptote-negative-infinity-root", "asymptote", "limit-at-infinity", "rationalize"],
      hints: ["x→−∞ 時 2x 是很大的負數，是 ∞−∞ 型：乘以共軛 √(4x²+x)−2x。", "通分後分子分母同除以 |x|=−x。"],
      solution: "乘共軛：f=(4x²+x−4x²)/(√(4x²+x)−2x)=x/(√(4x²+x)−2x)。x<0 時同除以 −x：−1/(√(4+1/x)+2)→−1/4。",
      
      verify: { m: "limit", f: "\\sqrt{4x^2+x}+2x", at: "-inf" } },
    { id: "cg-3b-003", topic: "limits", rank: 2, answerKind: "set",
      prompt: "\\text{求 }f(x)=\\tan(2x)\\text{ 在 }0<x<\\pi\\text{ 範圍內所有垂直漸近線的 }x",
      answer: "{pi/4, 3*pi/4}", timeLimit: 60,
      tags: ["asymptote-vertical", "asymptote", "trig"],
      hints: ["tan(2x)=sin(2x)/cos(2x)，分母為 0 時分子不為 0。", "解 cos(2x)=0，注意 2x 的範圍是 (0, 2π)。"],
      solution: "tan(2x) 在 cos(2x)=0 處趨向 ±∞。2x∈(0,2π)，2x=π/2 或 3π/2，所以 x=π/4、3π/4。",
      
      verify: { m: "zeros", f: "\\cos(2x)", range: [0.01, 3.13] } },
    { id: "cg-3b-004", topic: "limits", rank: 3, answerKind: "numeric",
      prompt: "f(x)=\\dfrac{\\ln x}{x-1}\\text{ 只有一條垂直漸近線 }x=a\\,\\text{，求 }a",
      answer: "0", timeLimit: 80,
      tags: ["asymptote-vertical", "asymptote", "log", "asymptote-hole-vs-vertical"],
      hints: ["分母為 0 的 x=1：分子也是 0，算 x→1 的極限看看是不是有限。", "定義域的邊界 x=0⁺：ln x 會怎樣？"],
      solution: "x→1 時是 0/0，用 L'Hôpital 得 (1/x)/1→1，有限，不是漸近線。x→0⁺ 時 ln x→−∞、x−1→−1，f→+∞，所以 a=0。",
      
      verify: { m: "choice", note: "f→+∞ 改驗 e^{−f}=x^{1/(1−x)}→0；x=1 驗極限有限",
        options: [{ say: "0", all: [
          { v: { m: "limit", f: "x^{\\frac{1}{1-x}}", at: 0, dir: "+" }, eq: 0 },
          { v: { m: "limit", f: "\\frac{\\ln x}{x-1}", at: 1 }, eq: 1 }] }] } },
    { id: "cg-3b-005", topic: "limits", rank: 3, answerKind: "numeric",
      prompt: "f(x)=xe^{1/x}\\text{ 在 }x\\to\\infty\\text{ 有斜漸近線 }y=m\\,x+b\\,\\text{，求 }b",
      answer: "1", timeLimit: 110,
      tags: ["asymptote-slant", "asymptote", "limit-at-infinity", "exponential"],
      hints: ["先求 m=lim f(x)/x。", "再求 b=lim (f(x)−mx)；令 t=1/x 會變成 0/0 型。"],
      solution: "m=lim e^{1/x}=1。b=lim (xe^{1/x}−x)=lim (e^{1/x}−1)/(1/x)，令 t=1/x→0⁺，得 lim (e^t−1)/t=1。斜漸近線 y=x+1，b=1。",
      
      verify: { m: "choice", note: "m 與 b 各自數值取極限",
        options: [{ say: "1", all: [
          { v: { m: "limit", f: "e^{1/x}", at: "inf" }, eq: 1 },
          { v: { m: "limit", f: "xe^{1/x}-x", at: "inf" }, eq: 1 }] }] } },

    /* ── 3.9 作圖前置：定義域、截距、奇偶 ── */
    { id: "cg-3b-006", topic: "derivatives", rank: 2, answerKind: "interval",
      prompt: "\\text{求 }f(x)=\\sqrt{x+4}+\\ln(1-x)\\text{ 的定義域}",
      answer: "[-4, 1)", timeLimit: 50,
      tags: ["sketch-domain-intercepts", "domain", "curve-sketching"],
      hints: ["根號裡要 ≥ 0，對數裡要 > 0。", "兩個條件同時成立，取交集；端點要看是 ≥ 還是 >。"],
      solution: "√(x+4) 要 x+4≥0，即 x≥−4；ln(1−x) 要 1−x>0，即 x<1。交集 [−4, 1)。",
      
      verify: { m: "domain", f: "\\sqrt{x+4}+\\ln(1-x)", range: [-10, 10] } },
    { id: "cg-3b-007", topic: "derivatives", rank: 2, answerKind: "set",
      prompt: "\\text{求 }f(x)=\\left(x^2-4\\right)\\sqrt{x+1}\\text{ 所有 }x\\text{ 截距}",
      answer: "{-1, 2}", timeLimit: 60,
      tags: ["sketch-domain-intercepts", "curve-sketching", "domain-aware", "radical"],
      hints: ["乘積為 0：其中一個因式為 0。", "解出來的每個 x 都要在定義域 x≥−1 裡。"],
      solution: "定義域 x≥−1。x²−4=0 得 x=±2，但 −2 不在定義域；√(x+1)=0 得 x=−1。x 截距是 {−1, 2}。",
      
      verify: { m: "zeros", f: "(x^2-4)\\sqrt{x+1}", range: [-1, 6] } },
    { id: "cg-3b-008", topic: "derivatives", rank: 1, answerKind: "text",
      prompt: "f(x)=\\dfrac{x^3}{x^2+1}\\text{ 是奇函數、偶函數，還是都不是？}",
      answers: ["奇函數", "奇"], canonical: "奇函數", answer: "奇函數", distractors: ["偶函數", "都不是"], timeLimit: 30,
      tags: ["sketch-symmetry", "symmetry", "curve-sketching"],
      hints: ["把 x 換成 −x，化簡 f(−x)。", "f(−x)=f(x) 是偶，f(−x)=−f(x) 是奇。"],
      solution: "f(−x)=(−x)³/((−x)²+1)=−x³/(x²+1)=−f(x)，所以是奇函數，圖形對原點對稱。",
      
      verify: { m: "choice", options: [
        { say: "奇函數", all: [{ v: V("\\frac{1.3^3}{1.3^2+1}+\\frac{(-1.3)^3}{(-1.3)^2+1}"), eq: 0 }, { v: V("\\frac{0.7^3}{0.7^2+1}+\\frac{(-0.7)^3}{(-0.7)^2+1}"), eq: 0 }] },
        { say: "偶函數", all: [{ v: V("\\frac{1.3^3}{1.3^2+1}-\\frac{(-1.3)^3}{(-1.3)^2+1}"), eq: 0 }] },
        { say: "都不是", all: [{ v: V("\\frac{1.3^3}{1.3^2+1}+\\frac{(-1.3)^3}{(-1.3)^2+1}"), ne: 0 }] }] } },
    { id: "cg-3b-009", topic: "derivatives", rank: 1, answerKind: "text",
      prompt: "f(x)=x\\tan x\\text{ 是奇函數、偶函數，還是都不是？}",
      answers: ["偶函數", "偶"], canonical: "偶函數", answer: "偶函數", distractors: ["奇函數", "都不是"], timeLimit: 30,
      tags: ["sketch-symmetry", "symmetry", "trig"],
      hints: ["x 是奇函數，tan x 也是奇函數。", "算 f(−x)=(−x)·tan(−x)。"],
      solution: "f(−x)=(−x)·tan(−x)=(−x)(−tan x)=x tan x=f(x)，兩個奇函數相乘是偶函數。",
      
      verify: { m: "choice", options: [
        { say: "偶函數", all: [{ v: V("1.1\\tan(1.1)-(-1.1)\\tan(-1.1)"), eq: 0 }, { v: V("0.4\\tan(0.4)-(-0.4)\\tan(-0.4)"), eq: 0 }] },
        { say: "奇函數", all: [{ v: V("1.1\\tan(1.1)+(-1.1)\\tan(-1.1)"), eq: 0 }] },
        { say: "都不是", all: [{ v: V("1.1\\tan(1.1)-(-1.1)\\tan(-1.1)"), ne: 0 }] }] } },

    /* ── 3.10 作圖一致性檢查 ── */
    { id: "cg-3b-010", topic: "derivatives", rank: 2, answerKind: "text",
      prompt: "\\text{同學分析 }f(x)=x^3-3x\\text{ 寫了四句話，哪一句是錯的？}",
      answers: ["在 (−1, 1) 凹向下"], canonical: "在 (−1, 1) 凹向下", answer: "在 (−1, 1) 凹向下",
      distractors: ["x=−1 是局部極大", "x=1 是局部極小", "在 (0, ∞) 凹向上"], timeLimit: 70,
      tags: ["sketch-consistency-check", "curve-sketching", "concavity"],
      hints: ["極值看 f′=3x²−3 的換號，凹向看 f″=6x 的正負。", "凹向改變的點在哪裡？它有沒有落在 (−1, 1) 裡面？"],
      solution: "f′=3(x−1)(x+1)：−1 極大、1 極小，兩句都對。f″=6x：(0,∞) 凹向上對；但 (−1,0) 凹向下、(0,1) 凹向上，「(−1,1) 凹向下」是錯的——反曲點 0 在中間。",
      
      verify: { m: "choice", pick: "false", options: [
        { say: "在 (−1, 1) 凹向下", all: [{ v: D("x^3-3x", -0.5, 2), lt: 0 }, { v: D("x^3-3x", 0.5, 2), lt: 0 }] },
        { say: "x=−1 是局部極大", all: [{ v: D("x^3-3x", -1.1), gt: 0 }, { v: D("x^3-3x", -0.9), lt: 0 }] },
        { say: "x=1 是局部極小", all: [{ v: D("x^3-3x", 0.9), lt: 0 }, { v: D("x^3-3x", 1.1), gt: 0 }] },
        { say: "在 (0, ∞) 凹向上", all: [{ v: D("x^3-3x", 0.1, 2), gt: 0 }, { v: D("x^3-3x", 1, 2), gt: 0 }, { v: D("x^3-3x", 10, 2), gt: 0 }] }] } },
    { id: "cg-3b-011", topic: "derivatives", rank: 3, answerKind: "text",
      prompt: "\\text{某函數 }f\\text{ 二階可微。下列哪一組結論不可能同時成立？}",
      answers: ["f′(1)=0、f″(1)>0、f(1) 是局部極大"], canonical: "f′(1)=0、f″(1)>0、f(1) 是局部極大", answer: "f′(1)=0、f″(1)>0、f(1) 是局部極大",
      distractors: ["f′(1)=0、f″(1)=0、f(1) 是局部極小", "f′(1)=0、f″(1)=0、f(1) 不是極值", "f′(1)=0、f″(1)<0、f(1) 是局部極大"], timeLimit: 90,
      tags: ["sketch-consistency-check", "second-derivative-test", "curve-sketching"],
      hints: ["f″(1)>0 代表 1 附近凹向上；凹向上的水平切線點是山頂還是谷底？", "f″(1)=0 的兩組：試試 (x−1)⁴ 與 (x−1)³。"],
      solution: "f′(1)=0 且 f″(1)>0 時二階判別保證 f(1) 是嚴格局部極小，不可能是局部極大。其餘三組都有例子：(x−1)⁴（極小）、(x−1)³（不是極值）、−(x−1)²（極大）。",
      
      verify: { m: "choice", pick: "false", note: "選項讀成「可以同時成立」：三組誘答各用一個見證函數正面成立；正解是二階判別本身",
        options: [
          { say: "f′(1)=0、f″(1)>0、f(1) 是局部極大", unknown: "二階判別定理：f′(1)=0、f″(1)>0 必為嚴格局部極小" },
          { say: "f′(1)=0、f″(1)=0、f(1) 是局部極小", all: [{ v: D("(x-1)^4", 1), eq: 0 }, { v: D("(x-1)^4", 1, 2), eq: 0, tol: 1e-4 }, { v: D("(x-1)^4", 0.9), lt: 0 }, { v: D("(x-1)^4", 1.1), gt: 0 }] },
          { say: "f′(1)=0、f″(1)=0、f(1) 不是極值", all: [{ v: D("(x-1)^3", 1), eq: 0 }, { v: D("(x-1)^3", 1, 2), eq: 0, tol: 1e-4 }, { v: D("(x-1)^3", 0.9), gt: 0 }, { v: D("(x-1)^3", 1.1), gt: 0 }] },
          { say: "f′(1)=0、f″(1)<0、f(1) 是局部極大", all: [{ v: D("-(x-1)^2", 1), eq: 0 }, { v: D("-(x-1)^2", 1, 2), lt: 0 }, { v: D("-(x-1)^2", 0.9), gt: 0 }, { v: D("-(x-1)^2", 1.1), lt: 0 }] }] } },

    /* ── 3.11 最佳化：臨界點落在範圍外，答案在端點 ── */
    { id: "cg-3c-001", topic: "derivatives", rank: 2, answerKind: "numeric",
      prompt: "\\text{用 100 公尺圍籬靠著一面長牆圍出長方形菜園（靠牆的那一邊不用圍）。因為地形，和牆平行的那一邊最長只能 40 公尺。菜園面積最大是多少平方公尺？}",
      answer: "1200", timeLimit: 120,
      tags: ["optimization-domain", "optimization", STORY, "closed-interval"],
      hints: ["設和牆平行的邊長 x，寫出面積 A(x)，並寫出 x 的範圍。", "A′=0 解出的 x 落在範圍裡嗎？不在的話，看範圍的端點。"],
      solution: "設平行牆的邊 x（0<x≤40），另兩邊各 (100−x)/2，A=x(100−x)/2。A′=50−x=0 得 x=50，超出範圍；A 在 (0,40] 遞增，最大在 x=40：A=40×30=1200 平方公尺。",
      
      verify: { m: "extremum1d", f: "\\frac{x(100-x)}{2}", v: "x", lo: 0, hi: 40, kind: "max" } },
    { id: "cg-3c-002", topic: "derivatives", rank: 3, answerKind: "numeric",
      prompt: "\\text{從 12 公分}\\times 12\\text{ 公分的正方形紙板四角各剪掉邊長 }x\\text{ 公分的小正方形，折成無蓋盒。規定盒子不能太淺：}x\\ge 3\\text{。盒子最大容積是多少立方公分？}",
      answer: "108", timeLimit: 150,
      tags: ["optimization-domain", "optimization", STORY, "closed-interval"],
      hints: ["V(x)=x(12−2x)²，x 的範圍是 3≤x<6。", "V′=0 的解有沒有落在範圍裡？沒有的話，V 在範圍裡怎麼變化？"],
      solution: "V=x(12−2x)²，V′=(12−2x)(12−6x)，臨界點 x=2、6，都不在 [3,6) 的內部。範圍內 V′<0，V 遞減，最大在 x=3：V=3×6²=108 立方公分。",
      
      verify: { m: "extremum1d", f: "x(12-2x)^2", v: "x", lo: 3, hi: 6, kind: "max" } },

    /* ── 3.13 路線最佳化：最佳解在端點 ── */
    { id: "cg-3c-003", topic: "derivatives", rank: 3, answerKind: "numeric",
      prompt: "\\text{你在湖上的小船裡，離筆直的湖岸 3 公里（垂足為 }P\\,\\text{）。目的地 }Q\\,\\text{ 在岸上、離 }P\\,\\text{ 4 公里。划船時速 5 公里、跑步時速 4 公里。先划到岸上某點再沿岸跑到 }Q\\,\\text{，最少要幾分鐘？}",
      answer: "60", timeLimit: 180,
      tags: ["optimization-endpoint-check", "optimization", STORY, "optimization-path-time"],
      hints: ["設上岸點離 P 為 x 公里（0≤x≤4），寫出總時間 T(x)。", "試著解 T′(x)=0：x/√(9+x²) 永遠小於 1，等式有沒有解？"],
      solution: "T(x)=√(9+x²)/5+(4−x)/4。T′=x/(5√(9+x²))−1/4，因為 x/√(9+x²)<1，T′<1/5−1/4<0，T 一路遞減，最小在 x=4：直接划到 Q，T=5/5=1 小時=60 分鐘。",
      
      verify: { m: "extremum1d", f: "60\\left(\\frac{\\sqrt{9+x^2}}{5}+\\frac{4-x}{4}\\right)", v: "x", lo: 0, hi: 4, kind: "min" } },
    { id: "cg-3c-004", topic: "derivatives", rank: 3, answerKind: "numeric",
      prompt: "\\text{河寬 2 公里，工廠在對岸、下游 6 公里處。電纜沿本岸鋪每公里 60 萬元、在水下鋪每公里 50 萬元。先沿本岸鋪 }x\\text{ 公里（}0\\le x\\le 6\\text{）再斜穿河到工廠，最低總成本是多少萬元？}",
      answer: "100sqrt(10)", timeLimit: 180,
      tags: ["optimization-endpoint-check", "optimization", STORY, "optimization-path-cost"],
      hints: ["水下那段長 √(4+(6−x)²)，寫出 C(x)。", "C′(x) 裡的 (6−x)/√(4+(6−x)²) 永遠小於 1，C′ 的正負會改變嗎？"],
      solution: "C(x)=60x+50√(4+(6−x)²)。C′=60−50(6−x)/√(4+(6−x)²)>60−50>0，C 遞增，最小在 x=0：全部走水下，C=50√40=100√10≈316.2 萬元。",
      
      verify: { m: "extremum1d", f: "60x+50\\sqrt{4+(6-x)^2}", v: "x", lo: 0, hi: 6, kind: "min" } },

    /* ── 3.15 線性近似：高估還是低估 ── */
    { id: "cg-3d-001", topic: "derivatives", rank: 2, answerKind: "text",
      prompt: "\\text{用 }\\ln x\\text{ 在 }x=1\\text{ 的線性近似估計 }\\ln 0.9\\text{，得到 }-0.1\\text{。這個估計比真值大（高估）還是小（低估）？}",
      answers: ["高估", "偏高", "比真值大"], canonical: "高估", answer: "高估", distractors: ["低估", "剛好相等"], timeLimit: 50,
      tags: ["linapprox-over-under", "linear-approximation", "concavity", "log"],
      hints: ["(ln x)″ 的正負決定切線在曲線上方還是下方。", "不管往左還是往右估計，結論都一樣。"],
      solution: "(ln x)″=−1/x²<0，凹向下，切線在曲線上方，所以 −0.1 大於真值 ln 0.9≈−0.1054：高估。",
      
      verify: { m: "choice", options: [
        { say: "高估", all: [{ v: { m: "linApprox", f: "\\ln x", a: 1, dx: -0.1 }, gt: V("\\ln 0.9") }] },
        { say: "低估", all: [{ v: { m: "linApprox", f: "\\ln x", a: 1, dx: -0.1 }, lt: V("\\ln 0.9") }] },
        { say: "剛好相等", all: [{ v: { m: "linApprox", f: "\\ln x", a: 1, dx: -0.1 }, eq: V("\\ln 0.9"), tol: 1e-9 }] }] } },
    { id: "cg-3d-002", topic: "derivatives", rank: 2, answerKind: "text",
      prompt: "\\text{用 }(1+x)^{10}\\text{ 在 }x=0\\text{ 的線性近似估計 }1.02^{10}\\text{，得到 }1.2\\text{。這個估計比真值大（高估）還是小（低估）？}",
      answers: ["低估", "偏低", "比真值小"], canonical: "低估", answer: "低估", distractors: ["高估", "剛好相等"], timeLimit: 50,
      tags: ["linapprox-over-under", "linear-approximation", "concavity"],
      hints: ["算 (1+x)^{10} 的二階導數，看 x=0 附近的正負。", "凹向上的曲線，切線在曲線的哪一邊？"],
      solution: "f″=90(1+x)^8>0，凹向上，切線在曲線下方，所以 1.2 小於真值 1.02^{10}≈1.219：低估。",
      
      verify: { m: "choice", options: [
        { say: "低估", all: [{ v: { m: "linApprox", f: "(1+x)^{10}", a: 0, dx: 0.02 }, lt: V("1.02^{10}") }] },
        { say: "高估", all: [{ v: { m: "linApprox", f: "(1+x)^{10}", a: 0, dx: 0.02 }, gt: V("1.02^{10}") }] },
        { say: "剛好相等", all: [{ v: { m: "linApprox", f: "(1+x)^{10}", a: 0, dx: 0.02 }, eq: V("1.02^{10}"), tol: 1e-9 }] }] } },

    /* ── 3.16 微分與誤差：相對誤差、dy 與 Δy ── */
    { id: "cg-3d-003", topic: "derivatives", rank: 2, answerKind: "numeric",
      prompt: "\\text{量球的半徑時相對誤差最多 }2\\%\\text{。用微分估計：算出來的體積，相對誤差最多約百分之幾？（填數字，例如 5 代表 }5\\%\\text{）}",
      answer: "6", timeLimit: 70,
      tags: ["differential-relative-error", "differentials", STORY, "error-propagation"],
      hints: ["dV=V′(r)dr，相對誤差是 dV/V。", "把 dV/V 寫成 dr/r 的倍數。"],
      solution: "V=(4/3)πr³，dV=4πr²dr，dV/V=3·dr/r=3×2%=6%。",
      
      verify: { m: "let", f: "100\\frac{d}{W}", with: {
        d: { m: "differential", f: "\\frac{4}{3}\\pi x^3", a: 1, dx: 0.02 }, W: V("\\frac{4}{3}\\pi") } } },
    { id: "cg-3d-004", topic: "derivatives", rank: 2, answerKind: "numeric",
      prompt: "\\text{單擺週期 }T=2\\pi\\sqrt{L/g}\\text{。擺長 }L\\text{ 量錯了 }4\\%\\text{，用微分估計週期的相對誤差約百分之幾？（填數字）}",
      answer: "2", timeLimit: 70,
      tags: ["differential-relative-error", "differentials", STORY, "error-propagation"],
      hints: ["T 是 L 的 1/2 次方乘上常數。", "dT/T 是 dL/L 的幾倍？"],
      solution: "T=kL^{1/2}，dT=(1/2)kL^{−1/2}dL，dT/T=(1/2)(dL/L)=(1/2)×4%=2%。",
      
      verify: { m: "let", f: "100\\frac{d}{W}", with: {
        d: { m: "differential", f: "2\\pi\\sqrt{x/9.8}", a: 1, dx: 0.04 }, W: V("2\\pi\\sqrt{1/9.8}") } } },
    { id: "cg-3d-005", topic: "derivatives", rank: 3, answerKind: "numeric",
      prompt: "\\text{要讓算出來的正立方體體積相對誤差不超過 }3\\%\\text{，邊長量測的相對誤差最多可以是百分之幾？（用微分估計，填數字）}",
      answer: "1", timeLimit: 80,
      tags: ["differential-relative-error", "differentials", STORY, "error-propagation"],
      hints: ["先找出 dV/V 和 dx/x 的關係。", "反過來：體積的誤差上限給定，解邊長的誤差上限。"],
      solution: "V=x³，dV/V=3·dx/x。要 3·dx/x≤3%，所以 dx/x≤1%。",
      
      verify: { m: "let", f: "\\frac{3}{100d}", with: { d: { m: "differential", f: "x^3", a: 1, dx: 0.01 } } } },
    { id: "cg-3d-006", topic: "derivatives", rank: 1, answerKind: "numeric",
      prompt: "y=\\sqrt{x}\\text{，}x=16\\text{、}dx=0.5\\text{。求微分 }dy",
      answer: "1/16", timeLimit: 40,
      tags: ["differential-dy", "differentials"],
      hints: ["dy=f′(x)·dx。", "先算 f′(16)。"],
      solution: "f′(x)=1/(2√x)，f′(16)=1/8，dy=(1/8)(0.5)=1/16=0.0625。",
      
      verify: { m: "differential", f: "\\sqrt{x}", a: 16, dx: 0.5 } },
    { id: "cg-3d-007", topic: "derivatives", rank: 2, answerKind: "numeric",
      prompt: "y=x^3\\text{，}x=2\\text{、}\\Delta x=dx=0.1\\text{。求 }\\Delta y-dy",
      answer: "0.061", timeLimit: 70,
      tags: ["differential-dy", "differentials"],
      hints: ["Δy 是真正的變化量 f(2.1)−f(2)；dy=f′(2)·dx。", "分別算出兩個數再相減。"],
      solution: "Δy=2.1³−2³=9.261−8=1.261；dy=3·2²·0.1=1.2。Δy−dy=0.061，差很小——這就是 dy≈Δy 的意思。",
      
      verify: { m: "let", f: "P-q", with: { P: V("2.1^3-2^3"), q: { m: "differential", f: "x^3", a: 2, dx: 0.1 } } } },

    /* ── 3.17 Rolle：數根、條件檢查 ── */
    { id: "cg-3e-001", topic: "derivatives", rank: 2, answerKind: "numeric",
      prompt: "x^3+4x-7=0\\quad\\text{的實根個數}",
      answer: "1", timeLimit: 60,
      tags: ["rolle-root-count", "rolle-theorem", "monotonicity"],
      hints: ["至少一個：f(0) 與 f(2) 異號，用中間值定理。", "至多一個：如果有兩個根，Rolle 定理說 f′ 在中間有零點——f′ 會是 0 嗎？"],
      solution: "f(0)=−7<0、f(2)=9>0，至少一根。若有兩根 a<b，Rolle 給 c 使 f′(c)=0，但 f′=3x²+4>0，矛盾。恰有 1 個實根。",
      
      verify: { m: "rootCount", f: "x^3+4x-7", range: [-10, 10] } },
    { id: "cg-3e-002", topic: "derivatives", rank: 2, answerKind: "numeric",
      prompt: "2x-1-\\sin x=0\\quad\\text{的實根個數}",
      answer: "1", timeLimit: 70,
      tags: ["rolle-root-count", "rolle-theorem", "trig"],
      hints: ["令 f(x)=2x−1−sin x，比較 f(0) 與 f(π) 的正負。", "f′=2−cos x 會不會等於 0？"],
      solution: "f(0)=−1<0、f(π)=2π−1>0，至少一根。f′=2−cos x≥1>0，若有兩根，Rolle 會給 f′(c)=0，矛盾。恰有 1 個實根。",
      
      verify: { m: "rootCount", f: "2x-1-\\sin x", range: [-10, 10] } },
    { id: "cg-3e-003", topic: "derivatives", rank: 3, answerKind: "numeric",
      prompt: "x^4-4x+1=0\\quad\\text{的實根個數}",
      answer: "2", timeLimit: 100,
      tags: ["rolle-root-count", "rolle-theorem", "polynomial"],
      hints: ["f′=4x³−4 只有一個實根；由 Rolle，f 最多有幾個根？", "再用 f(0)、f(1)、f(2) 的正負找出實際有幾個。"],
      solution: "f′=4(x³−1) 只在 x=1 為 0。若 f 有三根，Rolle 給 f′ 兩個零點，矛盾，所以至多 2 根。f(0)=1>0、f(1)=−2<0、f(2)=9>0，(0,1) 與 (1,2) 各一根：恰 2 個。",
      
      verify: { m: "rootCount", f: "x^4-4x+1", range: [-10, 10] } },
    { id: "cg-3e-004", topic: "derivatives", rank: 1, answerKind: "text",
      prompt: "f(x)=x^{2/3}\\text{ 在 }[-1,1]\\text{ 上 }f(-1)=f(1)\\text{，卻找不到 }c\\,\\text{ 使 }f'(c)=0\\text{。Rolle 定理的哪個條件不成立？}",
      answers: ["在 (−1, 1) 不是處處可微"], canonical: "在 (−1, 1) 不是處處可微", answer: "在 (−1, 1) 不是處處可微",
      distractors: ["在 [−1, 1] 不連續", "f(−1) ≠ f(1)"], timeLimit: 45,
      tags: ["rolle-hypothesis-check", "rolle-theorem", "radical"],
      hints: ["f(−1) 和 f(1) 各是多少？f 在 0 連續嗎？", "算 f′(x)=(2/3)x^{−1/3}，x=0 時會怎樣？"],
      solution: "f(±1)=1，f 處處連續；但 f′(x)=(2/3)x^{−1/3} 在 x=0 不存在（尖點），(−1,1) 上不是處處可微，Rolle 的條件不成立，所以不保證有 c。",
      
      verify: { m: "choice", options: [
        { say: "在 (−1, 1) 不是處處可微", all: [{ v: { m: "limit", f: "\\frac{x}{(x^2)^{1/3}}", at: 0, dir: "+" }, eq: 0 }] },
        { say: "在 [−1, 1] 不連續", all: [{ v: { m: "limit", f: "(x^2)^{1/3}", at: 0 }, ne: 0 }] },
        { say: "f(−1) ≠ f(1)", all: [{ v: V("((-1)^2)^{1/3}-(1^2)^{1/3}"), ne: 0 }] }] } },
    { id: "cg-3e-005", topic: "derivatives", rank: 2, answerKind: "text",
      prompt: "f(x)=x\\ (0\\le x<1)\\text{，而 }f(1)=0\\text{。}f(0)=f(1)=0\\text{，但 }(0,1)\\text{ 裡沒有 }c\\,\\text{ 使 }f'(c)=0\\text{。Rolle 定理的哪個條件不成立？}",
      answers: ["在 [0, 1] 不連續"], canonical: "在 [0, 1] 不連續", answer: "在 [0, 1] 不連續",
      distractors: ["在 (0, 1) 不可微", "f(0) ≠ f(1)"], timeLimit: 50,
      tags: ["rolle-hypothesis-check", "rolle-theorem", "piecewise"],
      hints: ["在 (0,1) 裡 f(x)=x，它可微嗎？", "x→1⁻ 時 f(x) 趨近多少？和 f(1) 一樣嗎？"],
      solution: "(0,1) 上 f(x)=x，f′=1，可微；f(0)=f(1)=0 也成立。但 x→1⁻ 時 f→1≠0=f(1)，f 在 x=1 不連續，[0,1] 上連續的條件不成立。",
      
      verify: { m: "choice", options: [
        { say: "在 [0, 1] 不連續", all: [{ v: { m: "limit", f: "x", at: 1, dir: "-" }, ne: 0 }] },
        { say: "在 (0, 1) 不可微", all: [{ v: D("x", 0.5), ne: 1 }] },
        { say: "f(0) ≠ f(1)", all: [{ v: V("0-0"), ne: 0 }] }] } },

    /* ── 3.18 均值定理：適不適用 ── */
    { id: "cg-3e-006", topic: "derivatives", rank: 1, answerKind: "text",
      prompt: "f(x)=\\dfrac{1}{x}\\text{ 在 }[-1,1]\\text{ 上，均值定理能不能用？}",
      answers: ["不能用：f 在 x=0 不連續"], canonical: "不能用：f 在 x=0 不連續", answer: "不能用：f 在 x=0 不連續",
      distractors: ["能用：f 在 [−1, 1] 連續", "能用：因為 f(−1)=f(1)"], timeLimit: 40,
      tags: ["mvt-hypothesis-check", "mean-value-theorem"],
      hints: ["均值定理要 f 在 [a,b] 連續、在 (a,b) 可微。", "x=0 在 [−1,1] 裡面嗎？f(0) 有定義嗎？"],
      solution: "x=0 在 [−1,1] 裡，但 1/x 在 0 沒有定義、兩側趨向 ±∞，不連續，所以均值定理不能用。實際上平均斜率 (1−(−1))/2=1，而 f′=−1/x²<0，真的找不到 c。",
      
      verify: { m: "choice", options: [
        { say: "不能用：f 在 x=0 不連續", all: [{ v: { m: "limit", f: "\\frac{1}{1/x}", at: 0 }, eq: 0 }] },
        { say: "能用：f 在 [−1, 1] 連續", all: [{ v: { m: "limit", f: "\\frac{1}{1/x}", at: 0 }, ne: 0 }] },
        { say: "能用：因為 f(−1)=f(1)", all: [{ v: V("\\frac{1}{-1}-\\frac{1}{1}"), eq: 0 }] }] } },
    { id: "cg-3e-007", topic: "derivatives", rank: 2, answerKind: "text",
      prompt: "\\text{下列哪個函數在 }[-1,2]\\text{ 上滿足均值定理的所有條件？}",
      answers: ["x²", "x^2"], canonical: "x²", answer: "x²", distractors: ["|x|", "x^(2/3)", "1/x"], timeLimit: 60,
      tags: ["mvt-hypothesis-check", "mean-value-theorem", "absolute-value"],
      hints: ["每個候選都檢查 x=0：連續嗎？可微嗎？", "均值定理不要求 f(−1)=f(2)。"],
      solution: "均值定理只要 [−1,2] 連續、(−1,2) 可微。|x| 在 0 有尖角、x^{2/3} 在 0 有尖點，都不可微；1/x 在 0 不連續。只有 x² 符合，c=1/2。",
      
      verify: { m: "choice", options: [
        { say: "x²", all: [
          { v: { m: "limit", f: "\\frac{x^2}{x}", at: 0, dir: "+" }, eq: { m: "limit", f: "\\frac{x^2}{x}", at: 0, dir: "-" } },
          { v: { m: "mvtPoint", f: "x^2", a: -1, b: 2 }, eq: 0.5 }] },
        { say: "|x|", all: [{ v: { m: "limit", f: "\\frac{|x|}{x}", at: 0, dir: "+" }, eq: { m: "limit", f: "\\frac{|x|}{x}", at: 0, dir: "-" } }] },
        { say: "x^(2/3)", all: [{ v: { m: "limit", f: "\\frac{x}{(x^2)^{1/3}}", at: 0, dir: "+" }, ne: 0 }] },
        { say: "1/x", all: [{ v: { m: "limit", f: "\\frac{1}{1/x}", at: 0 }, ne: 0 }] }] } },

    /* ── 3.19 L'Hôpital：先檢查型式、f′/g′ 沒有極限 ── */
    { id: "cg-3e-008", topic: "limits", rank: 1, answerKind: "numeric",
      prompt: "\\lim_{x\\to 0}\\frac{e^x+1}{x+1}",
      answer: "2", timeLimit: 30,
      tags: ["lhopital-check-form", "lhopital", "direct-substitution"],
      hints: ["先把 x=0 直接代進分子和分母。", "不是 0/0 也不是 ∞/∞，就不能用 L'Hôpital。"],
      solution: "代入：分子 e⁰+1=2、分母 1，不是不定型，極限就是 2。誤用 L'Hôpital 會得到 e⁰/1=1，是錯的。"},
    { id: "cg-3e-009", topic: "limits", rank: 2, answerKind: "numeric",
      prompt: "\\lim_{x\\to\\pi}\\frac{\\sin x}{1-\\cos x}",
      answer: "0", timeLimit: 45,
      tags: ["lhopital-check-form", "lhopital", "trig", "direct-substitution"],
      hints: ["x=π 時 sin π 與 cos π 各是多少？", "分母不是 0 的話，可以直接代入。"],
      solution: "sin π=0、1−cos π=2，是 0/2 不是 0/0，極限 0。誤用 L'Hôpital 會變成 cos x/sin x→−1/0，得到錯的結論。"},
    { id: "cg-3e-010", topic: "limits", rank: 2, answerKind: "numeric",
      prompt: "\\lim_{x\\to\\infty}\\frac{2x+\\sin x}{x}",
      answer: "2", timeLimit: 50,
      tags: ["lhopital-inconclusive", "lhopital", "squeeze", "trig"],
      hints: ["用 L'Hôpital 會得到 2+cos x，它在 x→∞ 時有極限嗎？", "改成分項：2+(sin x)/x，再用 |sin x|≤1。"],
      solution: "L'Hôpital 得 (2+cos x)/1，沒有極限，但這不代表原極限不存在。直接拆開：2+(sin x)/x，|sin x/x|≤1/x→0，所以極限是 2。",
      
      // x→∞ 的振盪數列外插不穩；換元 x=1/t（只代換、不化簡）後在 t→0⁺ 走夾擠
      verify: { m: "limit", f: "\\frac{2/x+\\sin(1/x)}{1/x}", at: 0, dir: "+" } },
    { id: "cg-3e-011", topic: "limits", rank: 3, answerKind: "numeric",
      prompt: "\\lim_{x\\to 0}\\frac{x^2\\sin(1/x)}{\\sin x}",
      answer: "0", timeLimit: 90,
      tags: ["lhopital-inconclusive", "lhopital", "squeeze", "trig"],
      hints: ["L'Hôpital 後分子會出現 cos(1/x)，它在 x→0 時有極限嗎？", "改寫成 (x/sin x)·(x sin(1/x))，兩個因式分別看。"],
      solution: "L'Hôpital 得 (2x sin(1/x)−cos(1/x))/cos x，沒有極限，法則失效。改寫：(x/sin x)·x sin(1/x)，前者→1，|x sin(1/x)|≤|x|→0，極限 0。"},

    /* ── 3.20 其他不定型：∞⁰、通分型 ∞−∞ ── */
    { id: "cg-3e-012", topic: "limits", rank: 3, answerKind: "numeric",
      prompt: "\\lim_{x\\to\\infty}\\left(x^2+1\\right)^{1/\\ln x}",
      answer: "e^2", timeLimit: 100,
      tags: ["indeterminate-inf-pow-zero", "indeterminate-take-log", "lhopital"],
      hints: ["底數→∞、指數→0：∞⁰ 型，先取 ln。", "ln y=ln(x²+1)/ln x 是 ∞/∞ 型。"],
      solution: "ln y=ln(x²+1)/ln x，L'Hôpital：(2x/(x²+1))/(1/x)=2x²/(x²+1)→2，所以極限是 e²。"},
    { id: "cg-3e-013", topic: "limits", rank: 2, answerKind: "numeric",
      prompt: "\\lim_{x\\to 0^+}\\left(\\frac{1}{x}\\right)^{\\tan x}",
      answer: "1", timeLimit: 80,
      tags: ["indeterminate-inf-pow-zero", "indeterminate-take-log", "trig"],
      hints: ["底數→∞、指數→0：取 ln 變成 tan x·ln(1/x)=−tan x·ln x。", "tan x 和 x 在 0 附近差不多；x ln x→0。"],
      solution: "ln y=tan x·ln(1/x)=−(tan x/x)·(x ln x)。tan x/x→1、x ln x→0，所以 ln y→0，極限 e⁰=1。"},
    { id: "cg-3e-014", topic: "limits", rank: 2, answerKind: "numeric",
      prompt: "\\lim_{x\\to 3}\\left(\\frac{1}{x-3}-\\frac{6}{x^2-9}\\right)",
      answer: "1/6", timeLimit: 60,
      tags: ["indeterminate-inf-minus-inf", "common-denominator", "factoring"],
      hints: ["x²−9=(x−3)(x+3)，通分成同一個分母。", "分子化簡後會出現 (x−3)，可以約掉。"],
      solution: "通分：((x+3)−6)/((x−3)(x+3))=(x−3)/((x−3)(x+3))=1/(x+3)→1/6。"},
    { id: "cg-3e-015", topic: "limits", rank: 2, answerKind: "numeric",
      prompt: "\\lim_{x\\to 0}\\left(\\frac{1}{x}-\\frac{2}{x^2+2x}\\right)",
      answer: "1/2", timeLimit: 55,
      tags: ["indeterminate-inf-minus-inf", "common-denominator", "factoring"],
      hints: ["x²+2x=x(x+2)，通分。", "分子化簡後可以和分母約掉一個 x。"],
      solution: "通分：((x+2)−2)/(x(x+2))=x/(x(x+2))=1/(x+2)→1/2。"}
  ];

  window.BUZZ_PROBLEMS = (window.BUZZ_PROBLEMS || []).concat(problems.map((problem) => ({
    source: SOURCE,
    difficulty: Math.min(4, problem.rank),
    ...problem
  })));
})();

// ════════════════════════════════════════════════════════════════════
// 建模與應用擴充包（mx-，2026-11-24）：121 題。
// 盤點：極限與級數的應用題加起來不到 25 題，積分應用全擠在「水壓、抽水、彈簧」，
// 機率密度、經濟剩餘、藥物動力、人口與捕撈、資料擬合、讀表估計幾乎沒有；不定積分也只有 197 題、高階的少。
// 這一包補的是情境與題型：同一個 verify 規格只重述題幹（被積函數、限制式、遞迴），不重複作者的推導。
// 沒有生活情境的是中、高難度的單變數題（不定積分、收斂區間、黎曼和的誤差）。
(function () {
  "use strict";

  const SOURCE = "Buzz modeling pack 2026-11";
  const problems = [
    {"id":"mx-lim-001","topic":"limits","rank":2,"answerKind":"numeric","prompt":"\\text{酵素反應速率 }v(s)=\\frac{12s}{0.3+s}\\text{，}s\\text{ 是基質濃度。濃度極低時速率近似正比於濃度，求比例常數 }\\lim_{s\\to0^+}\\frac{v(s)}{s}","answer":"40","timeLimit":60,"tags":["story-problem","rational-limit","modeling"],"hints":["先把 s 約掉。","約完之後就可以直接代 0。"],"solutionSteps":["v/s = 12/(0.3+s)，約分合法因為 s > 0。","代 s = 0：12/0.3 = 40。"],"solution":"低濃度的斜率是 40，高濃度的上限是 12：同一個公式兩種極端。","verify":{"m":"limit","f":"\\frac{12x}{(0.3+x)x}","at":0,"dir":"+"}},
    {"id":"mx-lim-002","topic":"limits","rank":4,"answerKind":"numeric","prompt":"\\text{一年共存 12000 元，分成 }n\\text{ 次在每期末等額存入，年利率 5\\%、每期複利。一年後的本利和是 }\\frac{12000}{n}\\cdot\\frac{(1+0.05/n)^n-1}{0.05/n}\\text{ 元。求 }n\\to\\infty\\text{ 時的極限}","answer":"240000*(exp(0.05)-1)","timeLimit":180,"tags":["story-problem","e-limit","exponential-limit","modeling"],"hints":["外面的兩個 n 會怎樣？","(1 + r/n)ⁿ 的極限是你認得的。"],"solutionSteps":["n 約掉：240000[(1 + 0.05/n)ⁿ − 1]。","(1 + 0.05/n)ⁿ → e^0.05，所以極限是 240000(e^0.05 − 1) ≈ 12305。"],"solution":"連續存入就是積分 ∫₀¹ 12000e^(0.05t) dt。","verify":{"m":"limit","f":"\\frac{12000}{0.05}\\left((1+0.05x)^{1/x}-1\\right)","at":0,"dir":"+"}},
    {"id":"mx-lim-003","topic":"limits","rank":4,"answerKind":"numeric","prompt":"\\text{相對論動能 }K=m\\,c^2\\left(\\frac{1}{\\sqrt{1-v^2/c^2}}-1\\right)\\text{。取 }m=2,\\ v=3\\text{，求 }\\lim_{c\\to\\infty}K","answer":"9","timeLimit":180,"tags":["story-problem","binomial","taylor-limit","modeling"],"hints":["令 u = 1/c²，變成 0/0。","(1 − z) 的 −1/2 次方展到一次。"],"solutionSteps":["u → 0⁺：K = 2[(1 − 9u)^(−1/2) − 1]/u。","(1 − 9u)^(−1/2) ≈ 1 + 9u/2。","K → 2 · 9/2 = 9。"],"solution":"光速推到無限大就回到牛頓的 mv²/2。","verify":{"m":"limit","f":"\\frac{2}{x}\\left(\\frac{1}{\\sqrt{1-9x}}-1\\right)","at":0,"dir":"+"}},
    {"id":"mx-lim-004","topic":"limits","rank":4,"answerKind":"numeric","prompt":"\\text{櫃台最多容納 4 人，擠滿的機率是 }P(\\rho)=\\frac{(1-\\rho)\\rho^4}{1-\\rho^5}\\text{，}\\rho\\text{ 是到達率與服務率的比。求 }\\lim_{\\rho\\to1}P(\\rho)","answer":"1/5","timeLimit":150,"tags":["story-problem","lhopital","modeling"],"hints":["代 1 是 0/0。","分母有因式 (1 − ρ)。"],"solutionSteps":["1 − ρ⁵ = (1 − ρ)(1 + ρ + ρ² + ρ³ + ρ⁴)。","約掉後代 ρ = 1：1/5。"],"solution":"到達與服務一樣快時，0 到 4 人五種狀態機率相同。","verify":{"m":"limit","f":"\\frac{(1-x)x^4}{1-x^5}","at":1}},
    {"id":"mx-lim-005","topic":"limits","rank":4,"answerKind":"numeric","prompt":"\\text{有阻力時的水平位移 }x(k)=\\frac{20}{k}\\left(1-e^{-3k}\\right)\\text{ 公尺，}k>0\\text{ 是阻力係數，無阻力時是 60 公尺。求阻力造成的一階修正 }\\lim_{k\\to0^+}\\frac{x(k)-60}{k}","answer":"-90","timeLimit":150,"tags":["story-problem","taylor-limit","modeling"],"hints":["e^(−3k) 要展到哪一次？","一次項剛好跟 60 抵消。"],"solutionSteps":["1 − e^(−3k) = 3k − 9k²/2 + …。","x = 60 − 90k + …，修正係數 −90。"],"solution":"−90 = −v t²/2：阻力加速度 −kv 造成的位移。","verify":{"m":"limit","f":"\\frac{20(1-e^{-3x})-60x}{x^2}","at":0,"dir":"+"}},
    {"id":"mx-lim-006","topic":"limits","rank":4,"answerKind":"numeric","prompt":"\\text{受線性阻力的物體從靜止落下，}t\\text{ 秒落下 }y=\\frac{9.8}{k^2}\\left(kt-1+e^{-kt}\\right)\\text{ 公尺。}t=2\\text{ 時求 }\\lim_{k\\to0^+}y","answer":"19.6","timeLimit":180,"tags":["story-problem","taylor-limit","modeling"],"hints":["括號裡前兩階會抵消。","展到 k²。"],"solutionSteps":["e^(−2k) = 1 − 2k + 2k² − …。","括號 ≈ 2k²，所以 y → 9.8 · 2 = 19.6。"],"solution":"沒有阻力就是 gt²/2，公式在 k = 0 的洞補得起來。","verify":{"m":"limit","f":"\\frac{9.8(2x-1+e^{-2x})}{x^2}","at":0,"dir":"+"}},
    {"id":"mx-lim-007","topic":"limits","rank":5,"answerKind":"numeric","prompt":"\\text{放射性衰變 }y'=-y,\\ y(0)=1\\text{ 用步長 }h\\text{ 的 Euler 法算到 }t=1\\text{，得 }(1-h)^{1/h}\\text{。求誤差係數 }\\lim_{h\\to0^+}\\frac{(1-h)^{1/h}-e^{-1}}{h}","answer":"-1/(2*e)","timeLimit":300,"tags":["story-problem","taylor-limit","numerical-method","modeling"],"hints":["先取 ln，再展開。","ln(1 − h)/h 展到 h 的一次。"],"solutionSteps":["ln(1 − h)/h = −1 − h/2 − …。","(1 − h)^(1/h) = e⁻¹(1 − h/2 + …)。","差除以 h → −1/(2e)。"],"solution":"誤差正比於 h：Euler 是一階方法，而且低估。","verify":{"m":"limit","f":"\\frac{(1-x)^{1/x}-e^{-1}}{x}","at":0,"dir":"+"}},
    {"id":"mx-lim-008","topic":"limits","rank":5,"answerKind":"numeric","prompt":"\\text{一年有 }n^2\\text{ 天的星球上，}n\\text{ 個人生日全都不同的機率是 }\\prod_{k=1}^{n-1}\\left(1-\\frac{k}{n^2}\\right)\\text{。求 }n\\to\\infty\\text{ 的極限}","answer":"e^(-1/2)","timeLimit":300,"tags":["story-problem","product-limit","riemann-sum","modeling"],"hints":["乘積取 ln 變成和。","k/n² 都很小，ln(1 − u) ≈ −u。"],"solutionSteps":["ln P = Σ ln(1 − k/n²) ≈ −Σ k/n²。","Σ k = n(n − 1)/2，除以 n² → 1/2；二次項總和是 1/n 級，→ 0。","P → e^(−1/2) ≈ 0.61。"],"solution":"人數跟天數的平方根同級時，撞生日才不會幾乎必然、也不會幾乎不可能。","verify":{"m":"seqLimit","f":"\\prod_{k=1}^{n-1}\\left(1-\\frac{k}{n^2}\\right)","tol":0.001}},
    {"id":"mx-lim-009","topic":"limits","rank":5,"answerKind":"numeric","prompt":"\\text{用圓內接正 }n\\text{ 邊形的周長 }2n\\sin\\frac{\\pi}{n}\\text{ 估計單位圓的周長 }2\\pi\\text{。求 }\\lim_{n\\to\\infty}n^2\\left(2\\pi-2n\\sin\\frac{\\pi}{n}\\right)","answer":"pi^3/3","timeLimit":240,"tags":["story-problem","taylor-limit","modeling"],"hints":["令 u = π/n，sin u 展到三次。","主項 2π 會抵消。"],"solutionSteps":["2n sin(π/n) = 2π − π³/(3n²) + …。","乘 n² 後極限是 π³/3。"],"solution":"邊數加倍，誤差變四分之一。","verify":{"m":"limit","f":"\\frac{2\\pi-\\frac{2}{x}\\sin(\\pi x)}{x^2}","at":0,"dir":"+"}},
    {"id":"mx-lim-010","topic":"limits","rank":5,"answerKind":"numeric","prompt":"\\text{單位圓的外切、內接正 }n\\text{ 邊形面積是 }n\\tan\\frac{\\pi}{n}\\text{ 與 }\\frac{n}{2}\\sin\\frac{2\\pi}{n}\\text{。求外面多的與裡面少的之比的極限 }\\lim_{n\\to\\infty}\\frac{n\\tan\\frac{\\pi}{n}-\\pi}{\\pi-\\frac{n}{2}\\sin\\frac{2\\pi}{n}}","answer":"1/2","timeLimit":300,"tags":["story-problem","taylor-limit","modeling"],"hints":["上下都展到三次。","tan u ≈ u + u³/3，sin 2u ≈ 2u − (2u)³/6。"],"solutionSteps":["u = π/n：分子 ≈ n u³/3。","分母 ≈ (n/2)(8u³/6) = 2n u³/3。","比值 1/2。"],"solution":"所以（2 × 外切 + 內接）/3 會把主誤差消掉。","verify":{"m":"limit","f":"\\frac{\\frac{1}{x}\\tan(\\pi x)-\\pi}{\\pi-\\frac{1}{2x}\\sin(2\\pi x)}","at":0,"dir":"+"}},
    {"id":"mx-lim-011","topic":"limits","rank":5,"answerKind":"numeric","prompt":"\\text{產量函數 }Q(\\rho)=\\left(\\frac12\\cdot4^{\\rho}+\\frac12\\cdot9^{\\rho}\\right)^{1/\\rho}\\text{（資本 4、勞力 9）。求 }\\lim_{\\rho\\to0}Q(\\rho)","answer":"6","timeLimit":240,"tags":["story-problem","indeterminate","power-exponential","modeling"],"hints":["這是 1 的 ∞ 次方型，先取 ln。","ln Q 是 0/0，微一次。"],"solutionSteps":["ln Q = ln((4^ρ + 9^ρ)/2)/ρ，是 0/0。","L'Hôpital 在 ρ = 0：(ln 4 + ln 9)/2 = ln 6。","Q → 6。"],"solution":"CES 產量函數在這裡退化成幾何平均，也就是 Cobb–Douglas。","verify":{"m":"limit","f":"\\left(\\frac{1}{2}4^{x}+\\frac{1}{2}9^{x}\\right)^{1/x}","at":0}},
    {"id":"mx-lim-012","topic":"limits","rank":3,"answerKind":"numeric","prompt":"\\text{貸款 120000 元分 60 期償還，月利率 }r\\text{ 時每期要付 }\\,M(r)=\\frac{120000\\,r}{1-(1+r)^{-60}}\\text{ 元。求 }\\lim_{r\\to0^+}M(r)","answer":"2000","timeLimit":120,"tags":["story-problem","lhopital","modeling"],"hints":["利率趨近 0，直覺上每期多少？","0/0，分子分母各微一次。"],"solutionSteps":["分子導數 120000；分母導數 60(1 + r)^(−61) → 60。","極限 120000/60 = 2000。"],"solution":"沒有利息就是本金平分。","verify":{"m":"limit","f":"\\frac{120000x}{1-(1+x)^{-60}}","at":0,"dir":"+"}},
    {"id":"mx-lim-013","topic":"limits","rank":5,"answerKind":"numeric","prompt":"\\text{貸款 120000 元分 60 期償還，每期付 }\\,M(r)=\\frac{120000\\,r}{1-(1+r)^{-60}}\\text{ 元，}r\\to0^+\\text{ 時 }\\,M\\to2000\\text{。求 }\\lim_{r\\to0^+}\\frac{M(r)-2000}{r}","answer":"61000","timeLimit":300,"tags":["story-problem","taylor-limit","modeling"],"hints":["分母要展到 r²。","(1 + r)^(−60) 的二次係數是 60·61/2。"],"solutionSteps":["1 − (1 + r)^(−60) = 60r − 1830r² + …。","M = 2000/(1 − 30.5r + …) = 2000 + 61000r + …。"],"solution":"月利率每多 0.1%，每期約多付 61 元。","verify":{"m":"limit","f":"\\frac{\\frac{120000x}{1-(1+x)^{-60}}-2000}{x}","at":0,"dir":"+","tol":0.0001}},
    {"id":"mx-lim-014","topic":"limits","rank":3,"answerKind":"interval","prompt":"\\text{感測器的靈敏度 }S(v)=\\frac{\\sqrt{25-v^2}}{\\sqrt{v-1}}\\text{，}v\\text{ 是電壓。求讓公式有意義的 }v\\text{（寫成區間）}","answer":"(1, 5]","timeLimit":120,"tags":["domain","story-problem","modeling"],"hints":["兩個根號，一個在分母。","分母不能是 0。"],"solutionSteps":["25 − v² ≥ 0 給 −5 ≤ v ≤ 5。","v − 1 > 0 給 v > 1（不能等於）。","取交集 (1, 5]。"],"solution":"同樣是根號，在分子可以等於 0，在分母不行。","verify":{"m":"domain","f":"\\frac{\\sqrt{25-x^2}}{\\sqrt{x-1}}","range":[-11,11]}},
    {"id":"mx-lim-015","topic":"limits","rank":6,"answerKind":"numeric","prompt":"\\lim_{n\\to\\infty}n\\left(\\frac1n\\sum_{k=1}^{n}\\ln\\left(1+\\frac kn\\right)-(2\\ln2-1)\\right)","answer":"ln(2)/2","timeLimit":420,"tags":["riemann-sum","asymptotic-expansion","modeling"],"hints":["2 ln 2 − 1 是哪個積分？","右端點和與積分差多少？每一格的誤差大約是小三角形。"],"solutionSteps":["∫₀¹ ln(1 + x) dx = 2 ln 2 − 1，所以括號是右端點和的誤差。","每一格誤差 ≈ f′(xₖ)/(2n²)，總和 ≈ [f(1) − f(0)]/(2n)。","乘 n：(ln 2)/2。"],"solution":"這就是 Euler–Maclaurin 的第一個修正項。","verify":{"m":"seqLimit","f":"n\\left(\\frac{1}{n}\\sum_{k=1}^{n}\\ln(1+\\frac{k}{n})-(2\\ln 2-1)\\right)","tol":0.001}},
    {"id":"mx-lim-016","topic":"limits","rank":5,"answerKind":"numeric","prompt":"\\lim_{x\\to0^+}\\frac{1}{x^5}\\int_{0}^{x^2}\\left(\\sqrt t-\\sin\\sqrt t\\right)dt","answer":"1/15","timeLimit":240,"tags":["ftc","lhopital","modeling"],"hints":["0/0，用微積分基本定理微上限。","別忘了上限 x² 的內層導數。"],"solutionSteps":["分子導數：(x − sin x)·2x；分母導數 5x⁴。","x − sin x ≈ x³/6，比值 → (2/6)/5 = 1/15。"],"solution":"變動上限的 0/0：先 FTC，再展開。","verify":{"m":"limit","f":"\\frac{2}{x^5}\\left(\\frac{x^3}{3}-\\sin x+x\\cos x\\right)","at":0,"dir":"+"}},
    {"id":"mx-ser-001","topic":"series","rank":2,"answerKind":"numeric","prompt":"\\text{每 8 小時吃 200 毫克的藥，8 小時後體內只剩 30\\%。長期下來，剛吃完那一刻體內的藥量趨近幾毫克？}","answer":"2000/7","timeLimit":70,"tags":["story-problem","geometric-series","modeling"],"hints":["把每一次的殘留加起來。","上一次剩 30%，再上一次剩 30% 的 30%。"],"solutionSteps":["總量 = 200(1 + 0.3 + 0.3² + …)。","等比級數：200/0.7 = 2000/7 ≈ 286。"],"solution":"穩定時吃進去的 200 剛好補上排掉的 70%。","verify":{"m":"series","v":"n","f":"200\\cdot 0.3^n","from":0}},
    {"id":"mx-ser-002","topic":"series","rank":3,"answerKind":"numeric","prompt":"\\text{某藥每天吃一次，隔天剩 40\\%。體內藥量不能超過 500 毫克，長期服用時每次最多吃幾毫克？}","answer":"300","timeLimit":90,"tags":["story-problem","geometric-series","modeling"],"hints":["最大值出現在剛吃完的時候。","長期的峰值是等比級數和。"],"solutionSteps":["峰值 D(1 + 0.4 + 0.4² + …) = D/0.6。","D/0.6 ≤ 500，D ≤ 300。"],"solution":"級數和是遞增的上界，用它當安全線。","verify":{"m":"root","f":"\\frac{x}{1-0.4}-500","x0":200}},
    {"id":"mx-ser-003","topic":"series","rank":3,"answerKind":"numeric","prompt":"\\text{一張永續債券第一年底付 5 萬元，之後每年的付款比前一年多 2\\%。年折現率 6\\%，它現在值幾萬元？}","answer":"125","timeLimit":120,"tags":["story-problem","geometric-series","modeling"],"hints":["第 n 年的付款折現後是多少？","公比是 1.02/1.06。"],"solutionSteps":["第 n 年現值 5 · 1.02ⁿ⁻¹/1.06ⁿ。","和 = (5/1.06)/(1 − 1.02/1.06) = 5/0.04 = 125。"],"solution":"成長型永續年金：首期 ÷（折現率 − 成長率）。","verify":{"m":"series","v":"n","f":"\\frac{5\\cdot 1.02^{n-1}}{1.06^n}","from":1}},
    {"id":"mx-ser-004","topic":"series","rank":4,"answerKind":"numeric","prompt":"\\text{一項專利第 }n\\text{ 年底付 }n\\text{ 萬元（一直付下去），年折現率 5\\%。它的現值 }\\sum_{n=1}^{\\infty}\\frac{n}{1.05^n}\\text{ 是幾萬元？}","answer":"420","timeLimit":150,"tags":["story-problem","power-series","series-sum","modeling"],"hints":["Σ n xⁿ 是等比級數微分再乘 x。","x = 1/1.05。"],"solutionSteps":["Σ n xⁿ = x/(1 − x)²。","x = 1/1.05：1.05/0.05² = 420。"],"solution":"線性成長的年金，現值是 (1 + r)/r²。","verify":{"m":"series","v":"n","f":"\\frac{n}{1.05^n}","from":1}},
    {"id":"mx-ser-005","topic":"series","rank":3,"answerKind":"numeric","prompt":"\\text{球從 4.9 公尺高落下，每次反彈高度是前一次的 64\\%，}g=9.8\\text{。從放手到完全停下共幾秒？}","answer":"9","timeLimit":150,"tags":["story-problem","geometric-series","modeling"],"hints":["落下時間跟高度的平方根成正比。","每次反彈有上升和下降兩段。"],"solutionSteps":["第一次落下 √(2·4.9/9.8) = 1 秒。","高度比 0.64，時間比 √0.64 = 0.8。","總時間 1 + 2(0.8 + 0.8² + …) = 1 + 2·4 = 9。"],"solution":"彈無限多次，但只花有限的時間。","verify":{"m":"let","f":"1+2s","with":{"s":{"m":"series","v":"n","f":"0.8^n","from":1}}}},
    {"id":"mx-ser-006","topic":"series","rank":4,"answerKind":"numeric","prompt":"\\text{連續丟一顆公正骰子，直到六個點數都至少出現過一次。平均要丟幾次？}","answer":"147/10","timeLimit":150,"tags":["story-problem","harmonic-number","modeling"],"hints":["已經看過 k 種時，下一次丟到新點數的機率？","成功機率 p 的平均等待是 1/p。"],"solutionSteps":["看過 k 種後平均再等 6/(6 − k) 次。","總和 6(1/6 + 1/5 + … + 1) = 6 · 49/20 = 14.7。"],"solution":"收集問題的平均是 n 乘上調和數。","verify":{"m":"series","v":"n","f":"\\frac{6}{n}","from":1,"to":6}},
    {"id":"mx-ser-007","topic":"series","rank":5,"answerKind":"numeric","prompt":"\\text{丟公正骰子直到第一次出現 6，共丟 }N\\text{ 次，}\\,P(N=n)=\\frac16\\left(\\frac56\\right)^{n-1}\\text{。求 }E[N^2]=\\sum_{n=1}^{\\infty}n^2\\cdot\\frac16\\left(\\frac56\\right)^{n-1}","answer":"66","timeLimit":240,"tags":["story-problem","power-series","series-sum","modeling"],"hints":["Σ n² xⁿ⁻¹ 怎麼從等比級數得到？","微分、乘 x、再微分。"],"solutionSteps":["Σ n xⁿ = x/(1 − x)²；再微分 Σ n² xⁿ⁻¹ = (1 + x)/(1 − x)³。","x = 5/6：(11/6)·216 = 396，乘 1/6 得 66。"],"solution":"變異數是 66 − 6²，也就是 30。","verify":{"m":"series","v":"n","f":"n^2\\frac{1}{6}(\\frac{5}{6})^{n-1}","from":1}},
    {"id":"mx-ser-008","topic":"series","rank":3,"answerKind":"numeric","prompt":"\\text{甲乙輪流射擊，甲先。甲每次命中率 }\\frac13\\text{，乙 }\\frac12\\text{，先命中者贏。甲贏的機率是多少？}","answer":"1/2","timeLimit":120,"tags":["story-problem","geometric-series","modeling"],"hints":["甲在第 n+1 輪贏，前 n 輪兩人都沒中。","把一輪兩人都沒中的機率當公比。"],"solutionSteps":["P = (1/3)(1 + 1/3 + 1/9 + …)。","= (1/3)/(1 − 1/3) = 1/2。"],"solution":"甲比較不準但先射，剛好公平。","verify":{"m":"series","v":"n","f":"\\frac{1}{3}(\\frac{2}{3}\\cdot\\frac{1}{2})^n","from":0}},
    {"id":"mx-ser-009","topic":"series","rank":3,"answerKind":"numeric","prompt":"\\text{用鐵絲把一個個半圓接成往內捲的螺線，半徑依序是 8、6、4.5 …（每次乘 }\\frac34\\text{）公分。鐵絲總長幾公分？}","answer":"32*pi","timeLimit":90,"tags":["story-problem","geometric-series","modeling"],"hints":["半徑 r 的半圓長 πr。","半徑是等比，長度也是。"],"solutionSteps":["總長 π(8 + 6 + 4.5 + …)。","= 8π/(1 − 3/4) = 32π。"],"solution":"捲無限圈，長度有限。","verify":{"m":"series","v":"n","f":"8\\pi(\\frac{3}{4})^n","from":0}},
    {"id":"mx-ser-010","topic":"series","rank":4,"answerKind":"numeric","prompt":"\\text{某時段的來客數 }N\\text{ 服從 Poisson 分布，}\\,P(N=n)=e^{-3}\\frac{3^n}{n!}\\text{。每兩人互相握手一次，握手次數的期望值 }\\sum_{n=0}^{\\infty}\\frac{n(n-1)}{2}e^{-3}\\frac{3^n}{n!}\\text{ 是多少？}","answer":"9/2","timeLimit":180,"tags":["story-problem","exponential-series","series-sum","modeling"],"hints":["n(n − 1)/n! 可以約成什麼？","提出 3²。"],"solutionSteps":["n ≥ 2 時 n(n − 1)/n! = 1/(n − 2)!。","和 = (1/2)e⁻³ · 3² · e³ = 9/2。"],"solution":"階乘動差：E[N(N − 1)] = λ²。","verify":{"m":"series","v":"n","f":"\\frac{n(n-1)}{2}e^{-3}\\frac{3^n}{n!}","from":0}},
    {"id":"mx-ser-011","topic":"series","rank":5,"answerKind":"numeric","prompt":"\\text{一年的理賠件數服從平均 4 的 Poisson 分布。件數是偶數（含 0）的機率 }\\sum_{n=0}^{\\infty}e^{-4}\\frac{4^{2n}}{(2n)!}\\text{ 是多少？}","answer":"(1+e^(-8))/2","timeLimit":240,"tags":["story-problem","exponential-series","taylor-series","modeling"],"hints":["只留偶數次項的指數級數是哪個函數？","把 e⁴ 與 e⁻⁴ 的級數相加。"],"solutionSteps":["Σ 4²ⁿ/(2n)! = cosh 4 = (e⁴ + e⁻⁴)/2。","乘 e⁻⁴：(1 + e⁻⁸)/2。"],"solution":"偶數永遠比奇數稍微可能一點。","verify":{"m":"series","v":"n","f":"e^{-4}\\frac{4^{2n}}{(2n)!}","from":0}},
    {"id":"mx-ser-012","topic":"series","rank":4,"answerKind":"numeric","prompt":"\\text{賭局以機率 }2^{-n}\\text{ 得到 }2^n\\text{ 元（}n=1,2,\\dots\\text{），期望金額無限大。若效用是金額的自然對數，期望效用 }\\sum_{n=1}^{\\infty}2^{-n}\\ln 2^n\\text{ 是多少？}","answer":"2*ln(2)","timeLimit":150,"tags":["story-problem","power-series","modeling"],"hints":["ln 2ⁿ 先化簡。","剩下 Σ n/2ⁿ。"],"solutionSteps":["Σ 2⁻ⁿ n ln 2 = ln 2 · Σ n/2ⁿ。","Σ n xⁿ = x/(1 − x)²，x = 1/2 得 2。","期望效用 2 ln 2，等同確定拿 4 元。"],"solution":"發散的期望值配上對數效用就收斂了。","verify":{"m":"series","v":"n","f":"2^{-n}n\\ln 2","from":1}},
    {"id":"mx-ser-013","topic":"series","rank":6,"answerKind":"numeric","prompt":"\\text{從 0 出發，每步以機率 }\\frac13\\text{ 往右 1、以 }\\frac23\\text{ 往左 1。走到過 1 的機率是 }\\sum_{n=0}^{\\infty}\\frac{1}{n+1}\\binom{2n}{n}\\left(\\frac13\\right)^{n+1}\\left(\\frac23\\right)^{n}\\text{，求它的值}","answer":"1/2","timeLimit":480,"tags":["story-problem","generating-function","central-binomial","modeling"],"hints":["Catalan 數的生成函數是 (1 − √(1 − 4x))/(2x)。","x = (1/3)(2/3)。"],"solutionSteps":["提出 1/3，剩 C(x)，x = 2/9。","√(1 − 8/9) = 1/3，C = (1 − 1/3)/(4/9) = 3/2。","機率 (1/3)(3/2) = 1/2。"],"solution":"另一條路：設機率為 s，s = 1/3 + (2/3)s²。","verify":{"m":"series","v":"n","f":"\\frac{1}{n+1}\\binom{2n}{n}(\\frac{1}{3})^{n+1}(\\frac{2}{3})^n","from":0}},
    {"id":"mx-ser-014","topic":"series","rank":4,"answerKind":"numeric","prompt":"\\text{無限長的電阻梯，每一節串聯 1 歐姆、並聯 1 歐姆。}n\\text{ 節的總電阻滿足 }R_{n+1}=1+\\frac{R_n}{1+R_n},\\ R_0=1\\text{。求 }\\lim R_n\\text{（歐姆）}","answer":"(1+sqrt(5))/2","timeLimit":150,"tags":["story-problem","recursive-sequence","fixed-point","modeling"],"hints":["極限 R 滿足同一個式子。","電阻是正的，取正根。"],"solutionSteps":["R = 1 + R/(1 + R)。","R + R² = 1 + 2R，也就是 R² − R − 1 = 0。","R = (1 + √5)/2。"],"solution":"無限梯子多接一節不變，這就是固定點。","verify":{"m":"recurrence","a0":"1","f":"1+\\frac{a}{1+a}"}},
    {"id":"mx-ser-015","topic":"series","rank":4,"answerKind":"numeric","prompt":"\\text{一維離子鏈，相鄰離子距離 1、電荷正負交錯。一個正離子受到的靜電位能（負號去掉）是 }2\\sum_{n=1}^{\\infty}\\frac{(-1)^{n+1}}{n}\\text{，求它的值}","answer":"2*ln(2)","timeLimit":120,"tags":["story-problem","alternating-series","log-series","modeling"],"hints":["這是 ln(1 + x) 的級數。","x 代多少？"],"solutionSteps":["ln(1 + x) = x − x²/2 + x³/3 − …，x = 1 也成立（Abel 定理）。","和 = 2 ln 2。"],"solution":"條件收斂：離子要照距離一圈一圈加，換順序會加出別的數。","verify":{"m":"series","v":"n","f":"2\\frac{(-1)^{n+1}}{n}","from":1}},
    {"id":"mx-ser-016","topic":"series","rank":4,"answerKind":"text","prompt":"\\text{橡皮筋原長 1 公尺，每秒結束時均勻拉長 1 公尺。螞蟻每秒爬 1 公分，第 }n\\text{ 秒走完的是全長的 }\\frac{0.01}{n}\\text{。}\\sum_{n=1}^{\\infty}\\frac{0.01}{n}\\text{ 收斂還是發散？（這決定牠到不到得了終點）}","timeLimit":120,"tags":["story-problem","harmonic-series","convergence-test","modeling"],"answers":["發散","diverges"],"canonical":"發散","distractors":["收斂","無法判斷"],"hints":["乘上常數 0.01 會改變斂散嗎？","這是調和級數。"],"solutionSteps":["0.01 · Σ 1/n 是調和級數的常數倍。","調和級數發散，比例總會超過 1。答案：發散。"],"solution":"螞蟻一定到得了，只是要等大約 e¹⁰⁰ 秒。","verify":{"m":"seriesConverges","f":"\\frac{0.01}{n}","from":1}},
    {"id":"mx-ser-017","topic":"series","rank":4,"answerKind":"text","prompt":"\\text{橡皮筋原長 1 公尺，每秒結束時長度變成 2 倍。螞蟻每秒爬 1 公分，第 }n\\text{ 秒走完全長的 }\\frac{0.01}{2^{n-1}}\\text{。}\\sum_{n=1}^{\\infty}\\frac{0.01}{2^{n-1}}\\text{ 收斂還是發散？}","timeLimit":120,"tags":["story-problem","geometric-series","convergence-test","modeling"],"answers":["收斂","converges"],"canonical":"收斂","distractors":["發散","無法判斷"],"hints":["這是什麼級數？","公比是 1/2。"],"solutionSteps":["首項 0.01、公比 1/2 的等比級數。","和是 0.02，只走完 2%。答案：收斂。"],"solution":"拉長的速度是指數級時，螞蟻永遠到不了。","verify":{"m":"seriesConverges","f":"\\frac{0.01}{2^{n-1}}","from":1}},
    {"id":"mx-ser-018","topic":"series","rank":4,"answerKind":"numeric","prompt":"\\text{求 }\\sum_{n=0}^{\\infty}\\frac{(3x-1)^n}{4^n(n+1)}\\text{ 的收斂半徑}","answer":"4/3","timeLimit":180,"tags":["power-series","endpoint-analysis","modeling"],"hints":["先要 |3x − 1|/4 < 1。","解出來是 x 到中心 1/3 的距離。"],"solutionSteps":["|3x − 1| < 4 就是 |x − 1/3| < 4/3。","x = −1 是交錯級數，收斂；x = 5/3 是 Σ 1/(n + 1)，發散。","收斂半徑 4/3。"],"solution":"中心是 1/3、半徑 4/3，先提出 3 才看得清楚。","verify":{"m":"seqLimit","f":"\\frac{4(n+2)}{3(n+1)}"}},
    {"id":"mx-ser-019","topic":"series","rank":5,"answerKind":"numeric","prompt":"\\text{求 }\\sum_{n=1}^{\\infty}\\frac{n!\\,(x-1)^n}{n^n}\\text{ 的收斂半徑}","answer":"e","timeLimit":240,"tags":["power-series","ratio-test","modeling"],"hints":["比值裡會出現 (n/(n + 1))ⁿ。","(1 + 1/n)ⁿ 的極限你認得。"],"solutionSteps":["比值 → |x − 1|/e，所以 R = e。","順帶一提，|x − 1| = e：n! eⁿ/nⁿ ~ √(2πn)，項不趨近 0，發散。","收斂半徑 e。"],"solution":"Stirling 公式一句話解決端點。","verify":{"m":"seqLimit","f":"\\left(1+\\frac{1}{n}\\right)^n"}},
    {"id":"mx-ser-020","topic":"series","rank":4,"answerKind":"expression","prompt":"\\text{求 }\\sum_{n=1}^{\\infty}n\\,x^{2n}\\text{ 的和函數（}|x|<1\\text{）}","answer":"x^2/(1-x^2)^2","timeLimit":150,"tags":["power-series","series-sum","modeling"],"variable":"x","hints":["令 u = x²。","Σ n uⁿ 是背得起來的。"],"solutionSteps":["u = x²：Σ n uⁿ = u/(1 − u)²。","代回 x²/(1 − x²)²。"],"solution":"先換元再套公式，不用重新微分。","verify":{"m":"fn","vars":["x"],"cases":[{"at":{"x":0.3},"v":{"m":"series","v":"n","f":"n\\cdot 0.09^{n}","from":1}},{"at":{"x":0.5},"v":{"m":"series","v":"n","f":"n\\cdot 0.25^{n}","from":1}},{"at":{"x":-0.7},"v":{"m":"series","v":"n","f":"n\\cdot 0.49^{n}","from":1}}]}},
    {"id":"mx-ser-021","topic":"series","rank":3,"answerKind":"expression","prompt":"\\text{丟骰子直到出現 6，}\\,P(N=n)=\\frac16\\left(\\frac56\\right)^{n-1}\\text{。求機率生成函數 }G(x)=\\sum_{n=1}^{\\infty}P(N=n)\\,x^n\\text{（}|x|\\le1\\text{）}","answer":"x/(6-5x)","timeLimit":120,"tags":["story-problem","geometric-series","power-series","modeling"],"variable":"x","hints":["這是等比級數，首項和公比是什麼？","首項 x/6，公比 5x/6。"],"solutionSteps":["G = (x/6)/(1 − 5x/6)。","上下乘 6：x/(6 − 5x)。"],"solution":"G(1) = 1 檢查機率總和，G′(1) = 6 是平均次數。","verify":{"m":"fn","vars":["x"],"cases":[{"at":{"x":0.3},"v":{"m":"series","v":"n","f":"\\frac{1}{6}(\\frac{5}{6})^{n-1}\\cdot 0.3^n","from":1}},{"at":{"x":0.6},"v":{"m":"series","v":"n","f":"\\frac{1}{6}(\\frac{5}{6})^{n-1}\\cdot 0.6^n","from":1}},{"at":{"x":0.9},"v":{"m":"series","v":"n","f":"\\frac{1}{6}(\\frac{5}{6})^{n-1}\\cdot 0.9^n","from":1}}]}},
    {"id":"mx-ser-022","topic":"series","rank":5,"answerKind":"numeric","prompt":"\\text{光在薄膜裡來回反射，每次振幅變一半、相位多 }\\frac{\\pi}{3}\\text{。疊加後的同相分量是 }\\sum_{n=0}^{\\infty}\\left(\\frac12\\right)^n\\cos\\frac{n\\pi}{3}\\text{，求它的值}","answer":"1","timeLimit":240,"tags":["story-problem","geometric-series","modeling"],"hints":["cos 是 e^(iθ) 的實部。","複數公比的等比級數。"],"solutionSteps":["和 = Re 1/(1 − z)，z = (1/2)e^(iπ/3)。","Re = (1 − 1/4)/(1 − 1/2 + 1/4) = 1。"],"solution":"公式：Σ rⁿ cos nθ = (1 − r cos θ)/(1 − 2r cos θ + r²)。","verify":{"m":"series","v":"n","f":"0.5^n\\cos(\\frac{n\\pi}{3})","from":0}},
    {"id":"mx-ser-023","topic":"series","rank":3,"answerKind":"numeric","prompt":"\\text{每月底領 1 萬元、共 120 個月，月利率 0.5\\%。這筆年金現在值幾萬元？（保留次方）}","answer":"(1-1.005^(-120))/0.005","timeLimit":120,"tags":["story-problem","geometric-series","modeling"],"hints":["第 n 個月那筆的現值是 1.005⁻ⁿ。","有限等比級數。"],"solutionSteps":["和 = 1.005⁻¹(1 − 1.005⁻¹²⁰)/(1 − 1.005⁻¹)。","化簡：(1 − 1.005⁻¹²⁰)/0.005 ≈ 90.07。"],"solution":"領 120 萬，現值只有約 90 萬。","verify":{"m":"series","v":"n","f":"1.005^{-n}","from":1,"to":120}},
    {"id":"mx-ser-024","topic":"series","rank":5,"answerKind":"numeric","prompt":"\\text{兩人各自丟一枚公正硬幣直到出現正面，等兩人都丟到為止的輪數期望值是 }\\sum_{n=0}^{\\infty}\\left(1-(1-2^{-n})^2\\right)\\text{。求它的值}","answer":"8/3","timeLimit":240,"tags":["story-problem","geometric-series","modeling"],"hints":["括號展開。","變成兩個等比級數。"],"solutionSteps":["1 − (1 − 2⁻ⁿ)² = 2·2⁻ⁿ − 4⁻ⁿ。","和 = 2·2 − 4/3 = 8/3。"],"solution":"期望值就是 Σ P(N > n)，不用先算分布。","verify":{"m":"series","v":"n","f":"2\\cdot 2^{-n}-4^{-n}","from":0}},
    {"id":"mx-der-001","topic":"derivatives","rank":5,"answerKind":"numeric","prompt":"\\text{口服藥的血中濃度 }C(t)=20\\left(e^{-0.2t}-e^{-0.8t}\\right)\\text{，峰值過後濃度下降。下降最快是第幾小時？}","answer":"ln(16)/0.6","timeLimit":240,"tags":["story-problem","second-derivative","modeling"],"hints":["下降最快＝C′ 最小，所以看 C″。","C″ = 0 可以寫成 e^(0.6t) = 常數。"],"solutionSteps":["C″ = 20(0.04e^(−0.2t) − 0.64e^(−0.8t)) = 0。","e^(0.6t) = 16，t = ln 16/0.6 ≈ 4.62。"],"solution":"剛好是峰值時刻 ln 4/0.6 的兩倍。","verify":{"m":"criticalPoint","f":"-0.2e^{-0.2x}+0.8e^{-0.8x}","x0":4.6}},
    {"id":"mx-der-002","topic":"derivatives","rank":4,"answerKind":"numeric","prompt":"\\text{一年賣 1200 件商品，每次進貨手續費 50 元，每件一年的倉儲費 3 元，平均庫存是訂購量 }q\\text{ 的一半。年成本 }\\frac{60000}{q}+\\frac{3q}{2}\\text{ 最小時一次訂幾件？}","answer":"200","timeLimit":150,"tags":["story-problem","optimization","modeling"],"hints":["對 q 微分設 0。","q² = 2 × 60000 ÷ 3。"],"solutionSteps":["−60000/q² + 3/2 = 0，q² = 40000。","q = 200，二階導數為正，是最小。"],"solution":"最佳時訂購成本等於倉儲成本（各 300）。","verify":{"m":"criticalPoint","f":"\\frac{60000}{x}+\\frac{3x}{2}","x0":150}},
    {"id":"mx-der-003","topic":"derivatives","rank":4,"answerKind":"numeric","prompt":"\\text{記分板的下緣比眼睛高 2 公尺、上緣高 5 公尺。離牆 }x\\text{ 公尺時看到的張角是 }\\arctan\\frac5x-\\arctan\\frac2x\\text{。}x\\text{ 是多少時張角最大？}","answer":"sqrt(10)","timeLimit":180,"tags":["story-problem","optimization","inverse-trig","modeling"],"hints":["(arctan(a/x))′ = −a/(x² + a²)。","設 0 後交叉相乘。"],"solutionSteps":["2/(x² + 4) = 5/(x² + 25)。","2x² + 50 = 5x² + 20，x² = 10。"],"solution":"最佳距離是兩個高度的幾何平均。","verify":{"m":"criticalPoint","f":"\\arctan(\\frac{5}{x})-\\arctan(\\frac{2}{x})","x0":3}},
    {"id":"mx-der-004","topic":"derivatives","rank":5,"answerKind":"numeric","prompt":"\\text{寬 8 公尺的走道接到寬 1 公尺的直角走道，搬一根細直的水管水平轉過轉角。水管最長幾公尺？}","answer":"5*sqrt(5)","timeLimit":300,"tags":["story-problem","optimization","modeling"],"hints":["水管碰著內角，用角度 θ 表示兩段長。","要過得去，長度不能超過這個函數的最小值。"],"solutionSteps":["L(θ) = 8/sin θ + 1/cos θ。","L′ = 0 給 tan³θ = 8，tan θ = 2。","L = 8·√5/2 + √5 = 5√5。"],"solution":"最長的管子是一個最小值問題。","verify":{"m":"extremum1d","f":"\\frac{8}{\\sin h}+\\frac{1}{\\cos h}","v":"h","lo":0.1,"hi":1.5,"kind":"min"}},
    {"id":"mx-der-005","topic":"derivatives","rank":5,"answerKind":"numeric","prompt":"\\text{寬 8 公分的長紙條，把右下角折到左邊緣上，底邊被折起的長度是 }x\\text{（}x>4\\text{），折痕長 }L=\\sqrt{\\frac{2x^3}{2x-8}}\\text{ 公分。折痕最短是多少？}","answer":"6*sqrt(3)","timeLimit":300,"tags":["story-problem","optimization","modeling"],"hints":["最小化 L²。","x³/(x − 4) 微分。"],"solutionSteps":["L² = x³/(x − 4)，分子導數：3x²(x − 4) − x³ = 2x²(x − 6)。","x = 6：L² = 216/2 = 108，L = 6√3。"],"solution":"最佳的 x 是紙寬的 3/4。","verify":{"m":"extremum1d","f":"\\sqrt{\\frac{2h^3}{2h-8}}","v":"h","lo":4.5,"hi":8,"kind":"min"}},
    {"id":"mx-der-006","topic":"derivatives","rank":4,"answerKind":"numeric","prompt":"\\text{燈塔離直線海岸 3 公里，每分鐘轉 2 圈。光點離最近點 4 公里時，光點沿岸移動的速率是每分鐘幾公里？}","answer":"100*pi/3","timeLimit":180,"tags":["story-problem","related-rates","modeling"],"hints":["光點位置 3 tan θ。","每分鐘 2 圈等於 4π 弧度。"],"solutionSteps":["dx/dt = 3 sec²θ · 4π。","tan θ = 4/3，sec²θ = 25/9。","3 · 25/9 · 4π = 100π/3。"],"solution":"角速度固定，光點卻越遠跑越快。","verify":{"m":"chainRate","f":"3\\tan x","at":"\\arctan(4/3)","given":"4\\pi"}},
    {"id":"mx-der-007","topic":"derivatives","rank":5,"answerKind":"numeric","prompt":"\\text{時鐘的時針長 9 公分、分針長 12 公分。三點整時，兩針尖端的距離以每小時幾公分變化？（縮小為負）}","answer":"-66*pi/5","timeLimit":240,"tags":["story-problem","related-rates","modeling"],"hints":["餘弦定理寫距離。","分針每小時 2π，時針 π/6；三點後夾角在縮小。"],"solutionSteps":["D² = 225 − 216 cos θ，θ = π/2 時 D = 15。","2D D′ = 216 sin θ · θ′，θ′ = −11π/6。","D′ = 216(−11π/6)/30 = −66π/5。"],"solution":"方向最容易錯：夾角是變大還是變小要先想。","verify":{"m":"chainRate","f":"\\sqrt{225-216\\cos x}","at":"\\pi/2","given":"-\\frac{11\\pi}{6}"}},
    {"id":"mx-der-008","topic":"derivatives","rank":4,"answerKind":"numeric","prompt":"\\text{水槽長 4 公尺，截面是上寬 2 公尺、高 1 公尺的倒等腰三角形。以每分鐘 0.5 立方公尺注水，水深 0.25 公尺時水面每分鐘上升幾公尺？}","answer":"1/4","timeLimit":150,"tags":["story-problem","related-rates","modeling"],"hints":["水深 h 時水面寬多少？","相似三角形：寬 2h。"],"solutionSteps":["V = 4 · (1/2)(2h)h = 4h²。","V′ = 8h h′：0.5 = 8(0.25)h′。","h′ = 1/4。"],"solution":"水面面積 × 上升速率 = 注水速率。","verify":{"m":"relatedRate","f":"4r^2","at":0.25,"given":0.5}},
    {"id":"mx-der-009","topic":"derivatives","rank":4,"answerKind":"numeric","prompt":"\\text{半徑 10 公分的半球形碗，水深 }h\\text{ 時水量是 }V=\\frac{\\pi h^2(30-h)}{3}\\text{。水以每小時 }12.8\\pi\\text{ 立方公分蒸發，水深 4 公分時水深每小時變化幾公分？（下降為負）}","answer":"-1/5","timeLimit":180,"tags":["story-problem","related-rates","modeling"],"hints":["dV/dh 正好是水面面積。","π(20h − h²)。"],"solutionSteps":["V′(h) = π(20h − h²)，h = 4 時 64π。","h′ = −12.8π/(64π) = −0.2。"],"solution":"若蒸發正比於水面面積，水深就等速下降，跟碗的形狀無關。","verify":{"m":"relatedRate","f":"\\frac{\\pi r^2(30-r)}{3}","at":4,"given":"-12.8\\pi"}},
    {"id":"mx-der-010","topic":"derivatives","rank":3,"answerKind":"numeric","prompt":"\\text{某國 GDP 以每年 3\\% 的連續成長率成長，人口以 1.2\\% 的連續成長率成長。人均 GDP 的連續成長率是百分之幾？}","answer":"1.8","timeLimit":90,"tags":["story-problem","logarithmic-differentiation","modeling"],"hints":["成長率就是 (ln y)′。","商的 ln 是差。"],"solutionSteps":["ln(G/N) = ln G − ln N。","微分：3% − 1.2% = 1.8%。"],"solution":"商的成長率相減，乘積的相加。","verify":{"m":"deriv","f":"100\\ln\\frac{e^{0.03x}}{e^{0.012x}}","vars":["x"],"at":[0]}},
    {"id":"mx-der-011","topic":"derivatives","rank":4,"answerKind":"numeric","prompt":"\\text{產量 }Q=L^{0.6}K^{0.4}\\text{ 維持不變。}L=10,\\ K=20\\text{ 時，多用一點勞力可以少用多少資本？求 }\\frac{dK}{d\\,L}","answer":"-3","timeLimit":120,"tags":["story-problem","implicit-differentiation","marginal","modeling"],"hints":["取 ln 再隱微分最快。","0.6/L + 0.4K′/K = 0。"],"solutionSteps":["0.6 ln L + 0.4 ln K = 常數。","K′ = −(0.6/0.4)(K/L) = −1.5 · 2 = −3。"],"solution":"這叫邊際技術替代率。","verify":{"m":"implicit","F":"x^{0.6}y^{0.4}-10^{0.6}20^{0.4}","at":[10,20]}},
    {"id":"mx-der-012","topic":"derivatives","rank":4,"answerKind":"numeric","prompt":"\\text{約化的 van der Waals 方程 }P=\\frac{8T}{3V-1}-\\frac{3}{V^2}\\text{。溫度 }T\\text{ 是多少時，等溫線在 }V=2\\text{ 的切線是水平的？}","answer":"25/32","timeLimit":180,"tags":["story-problem","quotient-rule","modeling"],"hints":["T 固定，對 V 微分。","代 V = 2 解 T。"],"solutionSteps":["dP/dV = −24T/(3V − 1)² + 6/V³。","V = 2：24T/25 = 3/4，T = 25/32。"],"solution":"水平切線標出氣液共存的不穩定邊界。","verify":{"m":"let","f":"\\frac{b}{a}","with":{"a":{"m":"deriv","f":"\\frac{8}{3x-1}","vars":["x"],"at":[2]},"b":{"m":"deriv","f":"\\frac{3}{x^2}","vars":["x"],"at":[2]}}}},
    {"id":"mx-der-013","topic":"derivatives","rank":4,"answerKind":"set","prompt":"\\text{劑量反應曲線 }R(x)=\\frac{x^2}{4+x^2}\\text{（}x>0\\text{ 是劑量）。反應增加最快的劑量是反曲點，求所有正的反曲點 }x\\text{（寫成集合）}","answer":"{2/sqrt(3)}","timeLimit":150,"tags":["story-problem","inflection","modeling"],"hints":["改寫成 1 − 4/(4 + x²) 比較好微。","R″ 的分子是一個二次式。"],"solutionSteps":["R′ = 8x/(4 + x²)²。","R″ = 8(4 − 3x²)/(4 + x²)³。","x² = 4/3，正根 2/√3。"],"solution":"不是半效劑量 x = 2：最陡的地方在那之前。","verify":{"m":"inflection","f":"\\frac{x^2}{4+x^2}","range":[0.1,10]}},
    {"id":"mx-der-014","topic":"derivatives","rank":4,"answerKind":"interval","prompt":"\\text{疫情每日新增 }I(t)=t^2e^{-t/3}\\text{（}t\\ge0\\text{ 天）。求 }I\\text{ 的圖形凹向下的區間}","answer":"(6-3sqrt(2), 6+3sqrt(2))","timeLimit":200,"tags":["story-problem","concavity","modeling"],"hints":["I″ 是 e^(−t/3) 乘一個二次式。","t² − 12t + 18 的根。"],"solutionSteps":["I″ = e^(−t/3)(2 − 4t/3 + t²/9)。","t² − 12t + 18 < 0。","(6 − 3√2, 6 + 3√2)，中間夾著峰值 t = 6。"],"solution":"進入凹向下的那天，疫情已經「踩煞車」了，雖然數字還在升。","verify":{"m":"concaveDown","f":"x^2e^{-x/3}","range":[0,40]}},
    {"id":"mx-der-015","topic":"derivatives","rank":3,"answerKind":"graphtap","prompt":"\\text{圖是水庫的淨流入率 }r(t)\\text{，過 }(0,2),(2,4),(6,-4),(9,2)\\text{ 的折線。點出水量在 }(0,9)\\text{ 內的極大時刻}","answer":"4","timeLimit":70,"tags":["graph-reading","derivative-graph","story-problem","modeling"],"graph":{"window":[-1,10,-5,5],"polylines":[[[0,2],[2,4],[6,-4],[9,2]]],"labels":[{"x":1.2,"y":4.3,"text":"r"}]},"tapKind":"fmax","hints":["水量的導數就是 r。","極大：r 由正轉負。"],"solutionSteps":["r 的零點在 t = 4 與 t = 8。","t = 4 由正轉負，是極大；t = 8 是極小。"],"solution":"r 最高的 t = 2 只是漲最快，不是水最多。"},
    {"id":"mx-der-016","topic":"derivatives","rank":4,"answerKind":"graphtap","prompt":"\\text{圖是某股價的變化率 }p'(t)\\text{，過 }(0,-1),(3,3),(5,-2),(8,1)\\text{ 的折線。點出股價 }p\\text{ 在 }(0,8)\\text{ 內的所有反曲點位置}","answer":"3,5","timeLimit":80,"tags":["graph-reading","derivative-graph","story-problem","modeling"],"graph":{"window":[-1,9,-3,4],"polylines":[[[0,-1],[3,3],[5,-2],[8,1]]],"labels":[{"x":3.3,"y":3.4,"text":"p'"}]},"tapKind":"finflection","hints":["p 的反曲點是 p′ 的什麼？","p′ 由升轉降或由降轉升的地方。"],"solutionSteps":["p″ 是折線的斜率。","斜率在 t = 3 由正變負、t = 5 由負變正。"],"solution":"p′ 的零點給極值，p′ 的轉折給反曲點，別混在一起。"},
    {"id":"mx-der-017","topic":"derivatives","rank":3,"answerKind":"expression","prompt":"\\text{焦距 10 公分的透鏡，物距 }x\\text{（}x>10\\text{）與像距 }v\\text{ 滿足 }\\frac1x+\\frac1v=\\frac1{10}\\text{。求像距對物距的變化率 }\\frac{dv}{dx}\\text{（用 }x\\text{ 表示）}","answer":"-100/(x-10)^2","timeLimit":120,"tags":["story-problem","quotient-rule","modeling"],"variable":"x","hints":["先解出 v。","v = 10x/(x − 10)。"],"solutionSteps":["v = 10x/(x − 10)。","商法則：[10(x − 10) − 10x]/(x − 10)² = −100/(x − 10)²。"],"solution":"物體靠近焦點時，像跑得飛快。","verify":{"m":"fn","vars":["x"],"kind":"deriv","f":"\\frac{10x}{x-10}","pts":[[11.3],[14],[17.7],[25],[40]]}},
    {"id":"mx-der-018","topic":"derivatives","rank":5,"answerKind":"expression","prompt":"\\text{懸垂的電纜 }y=2\\cosh\\frac x2\\text{。求它的曲率函數 }\\kappa(x)","answer":"1/(2*cosh(x/2)^2)","timeLimit":240,"tags":["story-problem","curvature","modeling"],"variable":"x","hints":["κ = |y″|/(1 + y′²)^(3/2)。","1 + sinh² = cosh²。"],"solutionSteps":["y′ = sinh(x/2)，y″ = (1/2)cosh(x/2)。","1 + y′² = cosh²(x/2)。","κ = (1/2)cosh(x/2)/cosh³(x/2) = 1/(2cosh²(x/2))。"],"solution":"最低點最彎，κ = 1/2。","verify":{"m":"fn","vars":["x"],"cases":[{"at":{"x":0},"v":{"m":"curvature","f":"e^{x/2}+e^{-x/2}","at":0}},{"at":{"x":1},"v":{"m":"curvature","f":"e^{x/2}+e^{-x/2}","at":1}},{"at":{"x":-1.6},"v":{"m":"curvature","f":"e^{x/2}+e^{-x/2}","at":-1.6}},{"at":{"x":2.5},"v":{"m":"curvature","f":"e^{x/2}+e^{-x/2}","at":2.5}}]}},
    {"id":"mx-der-019","topic":"derivatives","rank":5,"answerKind":"numeric","prompt":"\\text{需求 }p=100-q^2\\text{、供給 }p=q^2+4q+4\\text{，政府課每單位 }t\\text{ 元的稅，所以 }100-q^2=q^2+4q+4+t\\text{。求 }t=0\\text{ 時 }\\frac{d\\,q}{dt}","answer":"-1/28","timeLimit":240,"tags":["story-problem","implicit-differentiation","marginal","modeling"],"hints":["先求 t = 0 的成交量。","兩邊對 t 隱微分。"],"solutionSteps":["2q² + 4q − 96 = 0，q = 6。","−2q q′ = (2q + 4)q′ + 1，q′ = −1/(4q + 4)。","q = 6：−1/28。"],"solution":"供需曲線越陡，課稅對成交量影響越小。","verify":{"m":"implicit","F":"100-y^2-(y^2+4y+4)-x","at":[0,6]}},
    {"id":"mx-der-020","topic":"derivatives","rank":4,"answerKind":"numeric","prompt":"\\text{預算 90 元買 }x\\text{ 個 2 元的和 }y\\text{ 個 3 元的東西，}2x+3y=90\\text{。效用 }x^2y\\text{ 最大是多少？}","answer":"9000","timeLimit":180,"tags":["story-problem","lagrange-multiplier","modeling"],"hints":["∇f = λ∇g。","兩式相除消掉 λ。"],"solutionSteps":["2xy = 2λ，x² = 3λ，所以 x = 3y。","代回 9y = 90，y = 10、x = 30。","效用 900 · 10 = 9000。"],"solution":"指數 2:1，預算也照 2:1 分：60 元與 30 元。","verify":{"m":"extremum1d","f":"h^2\\frac{90-2h}{3}","v":"h","lo":0,"hi":45}},
    {"id":"mx-der-021","topic":"derivatives","rank":5,"answerKind":"numeric","prompt":"\\text{做一個容積 4 立方公尺的無蓋長方箱，底面每平方公尺 2 元、側面每平方公尺 1 元。最低成本是多少元？}","answer":"6*4^(2/3)","timeLimit":300,"tags":["story-problem","lagrange-multiplier","optimization","modeling"],"hints":["用 z = 4/(xy) 消去高。","由對稱 x = y。"],"solutionSteps":["成本 2xy + 2(x + y)z，z = 4/(xy)：2xy + 8/x + 8/y。","2y = 8/x²、2x = 8/y²，所以 x = y，x³ = 4。","成本 2x² + 16/x = 6x² = 6 · 4^(2/3)。"],"solution":"底面、兩組側面三項成本相等時最省。","verify":{"m":"stationary","f":"2xy+2(x+y)\\frac{4}{xy}","vars":["x","y"],"x0":[1.5,1.6]}},
    {"id":"mx-der-022","topic":"derivatives","rank":4,"answerKind":"numeric","prompt":"\\text{四筆資料 }(0,1),(1,2),(2,2),(3,5)\\text{。用最小平方法配直線 }y=m\\,x+b\\text{，求斜率 }\\,m","answer":"6/5","timeLimit":200,"tags":["story-problem","partial-derivative","modeling"],"hints":["對 m、b 的偏導數都是 0。","m 等於共變異數除以 x 的變異數。"],"solutionSteps":["平均 x̄ = 1.5、ȳ = 2.5。","Σ(x − x̄)(y − ȳ) = 6，Σ(x − x̄)² = 5。","m = 6/5。"],"solution":"迴歸直線一定通過平均點。","verify":{"m":"stationary","f":"(b-1)^2+(a+b-2)^2+(2a+b-2)^2+(3a+b-5)^2","vars":["a","b"],"x0":[1,1],"out":"a"}},
    {"id":"mx-der-023","topic":"derivatives","rank":4,"answerKind":"numeric","prompt":"\\text{溫度 }T(x,y)=100-x^2-2y^2\\text{。昆蟲的位置是 }x=1+t^2,\\ y=\\sqrt{4+5t}\\text{，求 }t=1\\text{ 時牠感受到的 }\\frac{dT}{dt}","answer":"-18","timeLimit":180,"tags":["story-problem","chain-rule","partial-derivative","modeling"],"hints":["dT/dt = T_x x′ + T_y y′。","t = 1 時在 (2, 3)。"],"solutionSteps":["x′ = 2t = 2，y′ = 5/(2√9) = 5/6。","T_x = −4，T_y = −12。","−4 · 2 − 12 · 5/6 = −18。"],"solution":"梯度點乘速度。","verify":{"m":"deriv","f":"100-(1+x^2)^2-2(4+5x)","vars":["x"],"at":[1]}},
    {"id":"mx-der-024","topic":"derivatives","rank":5,"answerKind":"numeric","prompt":"\\text{圓柱桶平放，從桶身正中央的孔插一根尺斜到桶底邊緣最遠處，尺浸入 6 分米。桶高 }h\\text{、底半徑 }r\\text{ 滿足 }\\frac{h^2}{4}+4r^2=36\\text{。這樣的桶體積最大是多少立方分米？}","answer":"24*sqrt(3)*pi","timeLimit":300,"tags":["story-problem","optimization","modeling"],"hints":["用限制式消去 r²。","V 是 h 的三次式。"],"solutionSteps":["V = πr²h = (π/4)(36h − h³/4)。","V′ = 0：h² = 48。","r² = 6，V = 6π · 4√3 = 24√3π。"],"solution":"Kepler 就是從這個酒桶問題開始研究極值的。","verify":{"m":"extremum1d","f":"\\pi\\frac{36-h^2/4}{4}h","v":"h","lo":0,"hi":12}},
    {"id":"mx-der-025","topic":"derivatives","rank":3,"answerKind":"numeric","prompt":"\\text{用 20 公尺的圍欄圍一個扇形花圃（兩條半徑加一段弧）。面積最大是幾平方公尺？}","answer":"25","timeLimit":100,"tags":["story-problem","optimization","modeling"],"hints":["弧長 s = 20 − 2r。","扇形面積 rs/2。"],"solutionSteps":["A = r(20 − 2r)/2 = 10r − r²。","r = 5 時最大，A = 25。"],"solution":"最佳圓心角是 2 弧度。","verify":{"m":"extremum1d","f":"\\frac{h(20-2h)}{2}","v":"h","lo":0,"hi":10}},
    {"id":"mx-der-026","topic":"derivatives","rank":5,"answerKind":"numeric","prompt":"\\text{15 公尺高的路燈旁 9 公尺處，球從同樣高度自由落下，落下 }4.9t^2\\text{ 公尺，影子離燈柱 }x=\\frac{135}{4.9t^2}\\text{ 公尺。}t=1\\text{ 秒時影子以每秒幾公尺移動？（靠近燈柱為負）}","answer":"-2700/49","timeLimit":240,"tags":["story-problem","related-rates","modeling"],"hints":["直接對 t 微分。","t⁻² 微成 −2t⁻³。"],"solutionSteps":["x′ = −270/(4.9t³)。","t = 1：−270/4.9 = −2700/49 ≈ −55。"],"solution":"球剛落下時影子從無窮遠衝過來。","verify":{"m":"deriv","f":"\\frac{135}{4.9x^2}","vars":["x"],"at":[1]}},
    {"id":"mx-der-027","topic":"derivatives","rank":4,"answerKind":"numeric","prompt":"\\text{行星位置要解 }E-0.5\\sin E=1\\text{。從 }E_0=1.5\\text{ 用牛頓法走一步，求 }E_1\\text{（不用化成小數）}","answer":"1.5-(0.5-0.5*sin(1.5))/(1-0.5*cos(1.5))","timeLimit":150,"tags":["story-problem","newton-method","modeling"],"hints":["f(E) = E − 0.5 sin E − 1。","E₁ = E₀ − f/f′。"],"solutionSteps":["f(1.5) = 0.5 − 0.5 sin 1.5。","f′ = 1 − 0.5 cos E。","E₁ = 1.5 − (0.5 − 0.5 sin 1.5)/(1 − 0.5 cos 1.5) ≈ 1.4987。"],"solution":"角度用弧度。","verify":{"m":"root","f":"x-0.5\\sin x-1","x0":1.5,"n":1}},
    {"id":"mx-der-028","topic":"derivatives","rank":5,"answerKind":"numeric","prompt":"y\\,e^{y}=x\\text{ 定義 }y\\text{ 為 }x\\text{ 的函數。求 }\\frac{d^2y}{dx^2}\\text{ 在 }(e,1)\\text{ 的值}","answer":"-3/(8*e^2)","timeLimit":240,"tags":["implicit-differentiation","second-derivative","modeling"],"hints":["先得 y′ = 1/(e^y(1 + y))。","再微一次，記得 y 是 x 的函數。"],"solutionSteps":["y′ = e^(−y)/(1 + y)，在 (e, 1) 是 1/(2e)。","y″ = −e^(−y)(2 + y)/(1 + y)² · y′。","代入：−(3/(4e))(1/(2e)) = −3/(8e²)。"],"solution":"這是 Lambert W 函數的二階導數。","verify":{"m":"implicitDeriv","F":"ye^{y}-x","at":["e",1],"order":2}},
    {"id":"mx-der-029","topic":"derivatives","rank":6,"answerKind":"numeric","prompt":"\\text{曲線 }y=x^3\\text{ 在 }x>0\\text{ 的曲率最大處，}x\\text{ 是多少？}","answer":"45^(-1/4)","timeLimit":360,"tags":["curvature","optimization","modeling"],"hints":["寫出 κ(x)，再微分。","取 ln 會比較好微。"],"solutionSteps":["κ = 6x/(1 + 9x⁴)^(3/2)。","(ln κ)′ = 1/x − 54x³/(1 + 9x⁴) = 0。","1 + 9x⁴ = 54x⁴，x⁴ = 1/45。"],"solution":"原點是反曲點，曲率為零；轉最急的地方在旁邊。","verify":{"m":"criticalPoint","f":"\\frac{6x}{(1+9x^4)^{3/2}}","x0":0.4}},
    {"id":"mx-der-030","topic":"derivatives","rank":3,"answerKind":"set","prompt":"\\text{無人機的高度 }h(t)=2t^3-15t^2+24t+30\\text{ 公尺，}0<t<6\\text{。求它瞬間懸停（垂直速度為 0）的所有時刻（寫成集合）}","answer":"{1, 4}","timeLimit":90,"tags":["story-problem","critical-points","modeling"],"hints":["垂直速度是 h′。","提出 6 再因式分解。"],"solutionSteps":["h′ = 6t² − 30t + 24 = 6(t − 1)(t − 4)。","t = 1 或 4。"],"solution":"懸停的瞬間就是升降轉向的瞬間。","verify":{"m":"critical","f":"2x^3-15x^2+24x+30","range":[0.05,5.95]}},
    {"id":"mx-der-031","topic":"derivatives","rank":4,"answerKind":"numeric","prompt":"\\text{廣告費 }x\\text{ 萬元時的營收 }R(x)=60x^2-x^3\\text{ 萬元（}0\\le x\\le40\\text{）。邊際營收從遞增轉為遞減的「報酬遞減點」在 }x\\text{ 是多少？}","answer":"20","timeLimit":150,"tags":["story-problem","second-derivative","marginal","modeling"],"hints":["邊際營收是 R′。","R′ 的極大在 R″ = 0。"],"solutionSteps":["R′ = 120x − 3x²。","R″ = 120 − 6x = 0，x = 20。"],"solution":"報酬遞減點是反曲點，不是營收的最大點 x = 40。","verify":{"m":"criticalPoint","f":"120x-3x^2","x0":15}},
    {"id":"mx-int-001","topic":"integrals","rank":3,"answerKind":"numeric","prompt":"\\text{需求曲線 }p=100-0.1q^2\\text{，市場成交量 20、價格 60。求消費者剩餘 }\\int_0^{20}(100-0.1q^2-60)\\,d\\,q","answer":"1600/3","timeLimit":120,"tags":["story-problem","area","between-curves","modeling"],"hints":["消費者剩餘是需求曲線到價格線之間的面積。","q² 積成 q³/3。"],"solutionSteps":["∫₀²⁰ (40 − 0.1q²) dq = 800 − 0.1 · 8000/3。","= 800 − 800/3 = 1600/3。"],"solution":"願意付的減掉實際付的。","verify":{"m":"integral","f":"40-0.1x^2","a":0,"b":20}},
    {"id":"mx-int-002","topic":"integrals","rank":4,"answerKind":"numeric","prompt":"\\text{需求 }p=48-q^2\\text{、供給 }p=q^2+4q\\text{。求均衡時的總剩餘（兩條曲線之間、從 0 到均衡量的面積）}","answer":"352/3","timeLimit":150,"tags":["story-problem","area","between-curves","modeling"],"hints":["先解均衡量。","上減下積分。"],"solutionSteps":["48 − q² = q² + 4q，q = 4。","∫₀⁴ (48 − 2q² − 4q) dq = 192 − 128/3 − 32 = 352/3。"],"solution":"總剩餘跟價格怎麼分無關。","verify":{"m":"integral","f":"48-2x^2-4x","a":0,"b":4}},
    {"id":"mx-int-003","topic":"integrals","rank":4,"answerKind":"numeric","prompt":"\\text{需求 }p=48-q^2\\text{、供給 }p=q^2+4q\\text{，均衡量是 4。政府限量 3，求無謂損失（3 到 4 之間兩曲線圍的面積）}","answer":"28/3","timeLimit":150,"tags":["story-problem","area","between-curves","modeling"],"hints":["上減下，從 3 積到 4。","∫q² 從 3 到 4 是 37/3。"],"solutionSteps":["∫₃⁴ (48 − 2q² − 4q) dq。","48 − 74/3 − 14 = 28/3。"],"solution":"沒有成交的那一段，誰都沒拿到。","verify":{"m":"integral","f":"48-2x^2-4x","a":3,"b":4}},
    {"id":"mx-int-004","topic":"integrals","rank":3,"answerKind":"numeric","prompt":"\\text{所得分配的 Lorenz 曲線是 }L(x)=0.4x+0.6x^3\\text{。求 Gini 係數 }1-2\\int_0^1L(x)\\,dx","answer":"3/10","timeLimit":110,"tags":["story-problem","area","modeling"],"hints":["逐項積分。","0.2 + 0.15。"],"solutionSteps":["∫₀¹ L = 0.2 + 0.15 = 0.35。","G = 1 − 0.7 = 0.3。"],"solution":"0 是完全平均，1 是一人獨得。","verify":{"m":"integral","f":"2(x-0.4x-0.6x^3)","a":0,"b":1}},
    {"id":"mx-int-005","topic":"integrals","rank":3,"answerKind":"numeric","prompt":"\\text{等候時間的密度 }f(x)=\\frac{3}{64}x^2(4-x)\\text{，}0\\le x\\le4\\text{（分鐘）。求等超過 2 分鐘的機率}","answer":"11/16","timeLimit":130,"tags":["story-problem","probability","basic-integral","modeling"],"hints":["機率＝從 2 積到 4。","先展開。"],"solutionSteps":["(3/64)[4x³/3 − x⁴/4] 從 2 到 4。","(3/64)(64/3 − 20/3) = (3/64)(44/3) = 11/16。"],"solution":"密度的峰在 8/3，所以過半的人會等超過 2 分鐘。","verify":{"m":"integral","f":"\\frac{3}{64}x^2(4-x)","a":2,"b":4}},
    {"id":"mx-int-006","topic":"integrals","rank":5,"answerKind":"numeric","prompt":"\\text{零件壽命的密度 }f(x)=\\frac x8e^{-x^2/16}\\text{，}x\\ge0\\text{（年）。求平均壽命}","answer":"2*sqrt(pi)","timeLimit":240,"tags":["story-problem","gaussian-integral","integration-by-parts","modeling"],"hints":["平均是 ∫ x f(x) dx。","分部：f 的反導數是 −e^(−x²/16)。"],"solutionSteps":["分部後變成 ∫₀^∞ e^(−x²/16) dx（邊界項消失）。","x = 4u：4 · √π/2 = 2√π。"],"solution":"平均壽命就是存活函數的積分。","verify":{"m":"integral","f":"\\frac{x^2}{8}e^{-x^2/16}","a":0,"b":"\\infty"}},
    {"id":"mx-int-007","topic":"integrals","rank":4,"answerKind":"numeric","prompt":"\\text{豪雨雨量的密度 }f(x)=\\frac{3}{x^4}\\text{，}x\\ge1\\text{。已知雨量超過 2，求雨量的條件期望值 }\\frac{\\int_2^\\infty x f(x)\\,dx}{\\int_2^\\infty f(x)\\,dx}","answer":"3","timeLimit":180,"tags":["story-problem","improper-integral","modeling"],"hints":["上下各是一個 p 積分。","3/(2·4) 除以 1/8。"],"solutionSteps":["分子 ∫₂^∞ 3x⁻³ = 3/8。","分母 ∫₂^∞ 3x⁻⁴ = 1/8，比值 3。"],"solution":"肥尾分布：門檻越高，平均超出也等比變大。","verify":{"m":"let","f":"\\frac{a}{b}","with":{"a":{"m":"integral","f":"\\frac{3}{x^3}","a":2,"b":"\\infty"},"b":{"m":"integral","f":"\\frac{3}{x^4}","a":2,"b":"\\infty"}}}},
    {"id":"mx-int-008","topic":"integrals","rank":4,"answerKind":"numeric","prompt":"\\text{兩台機器的完工時間各自在 }[0,6]\\text{ 小時均勻分布、互相獨立。兩台都完工的時間（較大者）期望值是幾小時？}","answer":"4","timeLimit":180,"tags":["story-problem","double-integral","modeling"],"hints":["先求 P(max ≤ x)。","(x/6)² 微分得密度。"],"solutionSteps":["P(max ≤ x) = x²/36，密度 x/18。","∫₀⁶ x · x/18 dx = 4。"],"solution":"n 個的話是 6n/(n + 1)。","verify":{"m":"integral","f":"x\\cdot\\frac{2x}{36}","a":0,"b":6}},
    {"id":"mx-int-009","topic":"integrals","rank":5,"answerKind":"numeric","prompt":"\\text{甲乙約在一小時內見面，各自在這 60 分鐘內均勻隨機到達，先到的只等 20 分鐘。見得到面的機率是多少？}","answer":"5/9","timeLimit":240,"tags":["story-problem","double-integral","modeling"],"hints":["畫正方形，兩軸是到達時間。","見不到的是兩個角的三角形。"],"solutionSteps":["見不到：|x − y| > 20，兩個直角邊 40 的三角形。","1 − 40²/60² = 1 − 4/9 = 5/9。"],"solution":"幾何機率：面積比。","verify":{"m":"let","f":"1-\\frac{2d}{3600}","with":{"d":{"m":"double","f":"1","u":"u","v":"v","a":"0","b":"40","c":"u+20","d":"60"}}}},
    {"id":"mx-int-010","topic":"integrals","rank":4,"answerKind":"numeric","prompt":"\\text{潛艇側面有半徑 0.5 公尺的圓窗，圓心在水下 4 公尺、窗面直立。求水壓力（牛頓，}\\rho g=9800\\text{，水深 }4+y\\text{，帶寬 }2\\sqrt{0.25-y^2}\\text{）}","answer":"9800*pi","timeLimit":180,"tags":["story-problem","fluid-force","modeling"],"hints":["拆成 4 的部分和 y 的部分。","y 的部分是奇函數。"],"solutionSteps":["F = 9800 ∫ (4 + y) 2√(0.25 − y²) dy。","奇函數積掉，剩 9800 · 4 · π/4 = 9800π。"],"solution":"壓力 = 形心處的壓強 × 面積。","verify":{"m":"integral","f":"9800(4+x)2\\sqrt{0.25-x^2}","a":-0.5,"b":0.5}},
    {"id":"mx-int-011","topic":"integrals","rank":4,"answerKind":"numeric","prompt":"\\text{拋物線形閘門 }y=x^2\\text{，}0\\le y\\le4\\text{（公尺），直立且水面在 }y=4\\text{。求水壓力（牛頓，}\\rho g=9800\\text{）}","answer":"501760/3","timeLimit":200,"tags":["story-problem","fluid-force","modeling"],"hints":["高度 y 的水深是 4 − y，寬 2√y。","展成 √y 與 y√y。"],"solutionSteps":["F = 9800 ∫₀⁴ (4 − y) 2√y dy。","積分是 2(64/3 − 64/5) = 256/15。","9800 · 256/15 = 501760/3。"],"solution":"深度從水面往下量，不是從底往上。","verify":{"m":"integral","f":"9800(4-x)2\\sqrt{x}","a":0,"b":4}},
    {"id":"mx-int-012","topic":"integrals","rank":3,"answerKind":"numeric","prompt":"\\text{裝 10 公斤水的桶子往上吊 20 公尺，每升 1 公尺漏掉 0.2 公斤（不計桶重）。作功幾焦耳？（}g=9.8\\text{）}","answer":"1568","timeLimit":110,"tags":["story-problem","work","modeling"],"hints":["高度 x 時還剩多少水？","力乘距離要積分。"],"solutionSteps":["W = ∫₀²⁰ 9.8(10 − 0.2x) dx。","9.8(200 − 40) = 1568。"],"solution":"線性漏水，用平均重量 8 公斤也行。","verify":{"m":"integral","f":"9.8(10-0.2x)","a":0,"b":20}},
    {"id":"mx-int-013","topic":"integrals","rank":4,"answerKind":"numeric","prompt":"\\text{圓錐形水塔尖端朝上，底半徑 2 公尺、高 4 公尺，裝滿水。把水全部抽到尖端的高度要作多少焦耳的功？（}\\rho g=9800\\text{）}","answer":"156800*pi","timeLimit":200,"tags":["story-problem","work","modeling"],"hints":["從尖端往下量深度 x。","深度 x 的半徑是 x/2。"],"solutionSteps":["薄片體積 π(x/2)² dx，要升高 x。","W = 9800 (π/4) ∫₀⁴ x³ dx = 9800 · 16π = 156800π。"],"solution":"大部分的水在底下，所以比尖端朝下費力得多。","verify":{"m":"integral","f":"9800\\pi\\frac{x^2}{4}x","a":0,"b":4}},
    {"id":"mx-int-014","topic":"integrals","rank":3,"answerKind":"numeric","prompt":"\\text{氣體絕熱膨脹滿足 }P\\,V^{1.5}=32\\text{，體積從 1 變到 4。求氣體作的功 }\\int_1^4P\\,dV","answer":"32","timeLimit":100,"tags":["story-problem","work","modeling"],"hints":["P = 32V^(−1.5)。","冪次律：指數 −0.5。"],"solutionSteps":["∫ 32V^(−1.5) dV = −64V^(−1/2)。","−64(1/2 − 1) = 32。"],"solution":"膨脹到無窮大也只作 64 的功。","verify":{"m":"integral","f":"32x^{-1.5}","a":1,"b":4}},
    {"id":"mx-int-015","topic":"integrals","rank":3,"answerKind":"numeric","prompt":"\\text{半徑 0.2 公分的血管，離中心 }r\\text{ 的流速 }v(r)=5\\left(1-\\frac{r^2}{0.04}\\right)\\text{ 公分／秒。求流量 }\\int_0^{0.2}2\\pi r\\,v(r)\\,dr","answer":"pi/10","timeLimit":120,"tags":["story-problem","shell-method","modeling"],"hints":["圓環面積 2πr dr。","r 與 r³ 各積一次。"],"solutionSteps":["10π ∫₀^0.2 (r − 25r³) dr = 10π(0.02 − 0.01)。","= π/10 立方公分／秒。"],"solution":"平均流速剛好是中心流速的一半。","verify":{"m":"integral","f":"2\\pi x\\cdot 5(1-\\frac{x^2}{0.04})","a":0,"b":0.2}},
    {"id":"mx-int-016","topic":"integrals","rank":4,"answerKind":"numeric","prompt":"\\text{心輸出量＝染劑量除以濃度曲線下的面積。注入 8 毫克，濃度 }c(t)=4te^{-t/2}\\text{（毫克／公升，}t\\text{ 秒）。求 }\\frac{8}{\\int_0^\\infty c(t)\\,dt}","answer":"1/2","timeLimit":180,"tags":["story-problem","improper-integral","integration-by-parts","modeling"],"hints":["∫₀^∞ t e^(−at) dt = 1/a²。","這裡的 a 是指數前面的係數。"],"solutionSteps":["∫₀^∞ 4t e^(−t/2) dt = 4 · 4 = 16。","8/16 = 1/2 公升／秒。"],"solution":"質量守恆：流量 × 面積 = 染劑量。","verify":{"m":"let","f":"\\frac{8}{a}","with":{"a":{"m":"integral","f":"4xe^{-x/2}","a":0,"b":"\\infty"}}}},
    {"id":"mx-int-017","topic":"integrals","rank":3,"answerKind":"numeric","prompt":"\\text{口服藥濃度 }C(t)=12\\left(e^{-0.2t}-e^{-1.2t}\\right)\\text{。求曲線下總面積 }\\int_0^\\infty C(t)\\,dt","answer":"50","timeLimit":120,"tags":["story-problem","improper-integral","modeling"],"hints":["∫₀^∞ e^(−at) dt = 1/a。","1/0.2 − 1/1.2。"],"solutionSteps":["12(5 − 5/6) = 12 · 25/6。","= 50。"],"solution":"這個面積決定身體總共「看到」多少藥。","verify":{"m":"integral","f":"12(e^{-0.2x}-e^{-1.2x})","a":0,"b":"\\infty"}},
    {"id":"mx-int-018","topic":"integrals","rank":4,"answerKind":"numeric","prompt":"\\text{離市中心 }r\\text{ 公里處的人口密度是 }12e^{-r/3}\\text{ 千人／平方公里。3 公里內共幾千人？}","answer":"216*pi*(1-2/e)","timeLimit":200,"tags":["story-problem","integration-by-parts","shell-method","modeling"],"hints":["圓環：2πr dr 乘上密度。","r e^(−r/3) 用分部積分。"],"solutionSteps":["24π ∫₀³ r e^(−r/3) dr。","∫ = [−3(r + 3)e^(−r/3)]₀³ = 9 − 18/e。","24π · 9(1 − 2/e) = 216π(1 − 2/e)。"],"solution":"密度在中心最高，但人數最多的環在 r = 3。","verify":{"m":"integral","f":"2\\pi x\\cdot 12e^{-x/3}","a":0,"b":3}},
    {"id":"mx-int-019","topic":"integrals","rank":5,"answerKind":"numeric","prompt":"\\text{水箱有 100 公升水含 50 克鹽。每公升 2 克的鹽水以每分鐘 5 公升流入，混勻後以每分鐘 3 公升流出，}S'=10-\\frac{3S}{100+2t}\\text{。}t=22\\text{ 分鐘時有幾克鹽？}","answer":"288-3125/36","timeLimit":360,"tags":["story-problem","ode","mixing","linear-first-order","modeling"],"hints":["體積 V = 100 + 2t，積分因子 V^(3/2)。","特解是 2V（濃度等於流入的）。"],"solutionSteps":["S = 2V + C V^(−3/2)，V = 100 + 2t。","S(0) = 50：200 + C/1000 = 50，C = −150000。","V = 144：288 − 150000/1728 = 288 − 3125/36。"],"solution":"流入流出不等時，濃度差用 V 的次方衰減，不是指數。","verify":{"m":"odeValue","f":"10-\\frac{3y}{100+2x}","y0":[0,50],"at":22}},
    {"id":"mx-int-020","topic":"integrals","rank":3,"answerKind":"set","prompt":"\\text{魚池的魚量 }y'=0.5y\\left(1-\\frac{y}{100}\\right)-8\\text{（每年固定捕撈 8 噸）。求所有平衡量（寫成集合）}","answer":"{20, 80}","timeLimit":100,"tags":["story-problem","ode","logistic","modeling"],"hints":["平衡就是 y′ = 0。","乘 200 去分母。"],"solutionSteps":["0.5y − 0.005y² − 8 = 0。","y² − 100y + 1600 = (y − 20)(y − 80) = 0。"],"solution":"20 不穩定：低於它魚會被撈光；80 穩定。","verify":{"m":"zeros","f":"0.5x(1-\\frac{x}{100})-8","range":[0,100]}},
    {"id":"mx-int-021","topic":"integrals","rank":5,"answerKind":"numeric","prompt":"\\text{魚量 }y'=0.005(y-20)(80-y)\\text{（噸／年）。從 50 噸長到 70 噸要幾年？}","answer":"10*ln(5)/3","timeLimit":300,"tags":["story-problem","ode","separable","partial-fraction","modeling"],"hints":["分離變數，t = ∫ dy/(…)。","1/((y − 20)(80 − y)) 拆成兩項，係數 1/60。"],"solutionSteps":["t = 200 ∫₅₀⁷⁰ dy/((y − 20)(80 − y))。","= (200/60)[ln((y − 20)/(80 − y))]。","(10/3)(ln 5 − ln 1) = (10/3)ln 5 ≈ 5.4。"],"solution":"50 是成長最快的點，越靠近 80 越慢。","verify":{"m":"integral","f":"\\frac{1}{0.005(x-20)(80-x)}","a":50,"b":70}},
    {"id":"mx-int-022","topic":"integrals","rank":6,"answerKind":"numeric","prompt":"\\text{雪從中午前某時開始等速落下。中午出發的鏟雪車，第一小時走 2 公里、第二小時走 1 公里，速率與積雪深度成反比。雪在中午前幾小時開始下？}","answer":"(sqrt(5)-1)/2","timeLimit":480,"tags":["story-problem","ode","separable","modeling"],"hints":["下了 t 小時深度正比 t，速率是 k/t。","路程是 k ln 的差，兩小時相比消掉 k。"],"solutionSteps":["設中午前 a 小時開始：k ln((a + 1)/a) = 2，k ln((a + 2)/(a + 1)) = 1。","(a + 1)/a = ((a + 2)/(a + 1))²。","(a + 1)³ = a(a + 2)²，化簡 a² + a − 1 = 0。","a = (√5 − 1)/2 ≈ 0.618 小時，約 11:23 開始。"],"solution":"黃金比例藏在鏟雪車裡。","verify":{"m":"root","f":"\\ln\\frac{x+1}{x}-2\\ln\\frac{x+2}{x+1}","x0":0.5}},
    {"id":"mx-int-023","topic":"integrals","rank":5,"answerKind":"numeric","prompt":"\\text{跳傘員受平方阻力，}v'=10-0.1v^2\\text{，從靜止開始，解是 }v=10\\tanh t\\text{。前 2 秒落下幾公尺？}","answer":"10*ln(cosh(2))","timeLimit":240,"tags":["story-problem","ode","hyperbolic","modeling"],"hints":["位移是 v 的積分。","tanh = sinh/cosh，分子是分母的導數。"],"solutionSteps":["∫₀² 10 tanh t dt = 10[ln cosh t]₀²。","= 10 ln cosh 2 ≈ 13.25。"],"solution":"沒有阻力會落 20 公尺。","verify":{"m":"integral","f":"10\\tanh(x)","a":0,"b":2}},
    {"id":"mx-int-024","topic":"integrals","rank":4,"answerKind":"numeric","prompt":"\\text{一塊四分之一圓環的鐵片 }1\\le r\\le2,\\ 0\\le\\theta\\le\\frac\\pi2\\text{，密度均勻。求質心的 }x\\text{ 座標}","answer":"28/(9*pi)","timeLimit":200,"tags":["story-problem","centroid","polar-coordinates","modeling"],"hints":["面積用圓環公式。","∬ x dA = ∫∫ r² cos θ dr dθ。"],"solutionSteps":["∬ x dA = (8 − 1)/3 · 1 = 7/3。","面積 3π/4，x̄ = (7/3)/(3π/4) = 28/(9π)。"],"solution":"質心到原點的距離是 √2 x̄ ≈ 1.40，還在鐵片上。","verify":{"m":"let","f":"\\frac{a}{b}","with":{"a":{"m":"double","f":"v^2\\cos u","u":"u","v":"v","a":"0","b":"\\pi/2","c":"1","d":"2"},"b":{"m":"double","f":"v","u":"u","v":"v","a":"0","b":"\\pi/2","c":"1","d":"2"}}}},
    {"id":"mx-int-025","topic":"integrals","rank":4,"answerKind":"numeric","prompt":"\\text{碟形天線是 }y=\\frac{x^2}{4}\\text{（}0\\le x\\le2\\sqrt3\\text{，公尺）繞 }y\\text{ 軸轉一圈。求曲面面積（平方公尺）}","answer":"56*pi/3","timeLimit":200,"tags":["story-problem","surface-area","modeling"],"hints":["S = ∫ 2πx √(1 + y′²) dx。","令 u = 1 + x²/4。"],"solutionSteps":["y′ = x/2，S = 2π ∫ x√(1 + x²/4) dx。","u 從 1 到 4：4π ∫ √u du = (8π/3)(8 − 1) = 56π/3。"],"solution":"開口平面的面積是 12π，碟面多了一半以上。","verify":{"m":"integral","f":"2\\pi x\\sqrt{1+x^2/4}","a":0,"b":"2\\sqrt{3}"}},
    {"id":"mx-int-026","topic":"integrals","rank":4,"answerKind":"numeric","prompt":"\\text{電線掛成 }y=20\\cosh\\frac{x}{20}\\text{，}-20\\le x\\le20\\text{（公尺）。求電線長（公尺）}","answer":"40*sinh(1)","timeLimit":150,"tags":["story-problem","arc-length","hyperbolic","modeling"],"hints":["1 + sinh² = cosh²。","偶函數，積一半再加倍。"],"solutionSteps":["y′ = sinh(x/20)，√(1 + y′²) = cosh(x/20)。","2[20 sinh(x/20)]₀²⁰ = 40 sinh 1 ≈ 47.0。"],"solution":"跨距 40 公尺，線多了約 7 公尺。","verify":{"m":"integral","f":"\\sqrt{1+\\sinh^2(x/20)}","a":-20,"b":20}},
    {"id":"mx-int-027","topic":"integrals","rank":3,"answerKind":"numeric","prompt":"\\text{交流電壓 }V(t)=170\\sin(120\\pi t)\\text{ 伏特。求一個週期 }\\frac1{60}\\text{ 秒內的方均根值 }\\sqrt{60\\int_0^{1/60}V^2\\,dt}","answer":"170/sqrt(2)","timeLimit":110,"tags":["story-problem","average-value","trig-power","modeling"],"hints":["sin² 在整週期的平均是多少？","平均是 1/2。"],"solutionSteps":["sin² 的平均是 1/2，V² 的平均是 170²/2。","開根號 170/√2 ≈ 120。"],"solution":"「120 伏特」的插座，峰值其實是 170。","verify":{"m":"let","f":"\\sqrt{a}","with":{"a":{"m":"integral","f":"60\\cdot 170^2\\sin^2(120\\pi x)","a":0,"b":"1/60"}}}},
    {"id":"mx-int-028","topic":"integrals","rank":3,"answerKind":"numeric","prompt":"\\text{河寬 30 公尺，每隔 5 公尺測深（公尺）：0, 3, 5, 6, 4, 2, 0。用 Simpson 法估計截面積（平方公尺）}","answer":"310/3","timeLimit":120,"tags":["story-problem","numerical-method","integral-estimate","modeling"],"hints":["係數 1, 4, 2, 4, 2, 4, 1。","前面乘 h/3。"],"solutionSteps":["0 + 12 + 10 + 24 + 8 + 8 + 0 = 62。","(5/3) · 62 = 310/3 ≈ 103。"],"solution":"六格是偶數，Simpson 才能用。","verify":{"m":"value","f":"\\frac{5}{3}(0+4\\cdot 3+2\\cdot 5+4\\cdot 6+2\\cdot 4+4\\cdot 2+0)"}},
    {"id":"mx-int-029","topic":"integrals","rank":3,"answerKind":"numeric","prompt":"\\text{水塔原有 30 噸水，淨流量（噸／小時）是過 }(0,4),(4,-4),(8,-4),(10,2)\\text{ 的折線（如圖）。10 小時後有幾噸？}","answer":"12","timeLimit":90,"tags":["graph-reading","story-problem","accumulation","modeling"],"graph":{"window":[-1,11,-5,5],"polylines":[[[0,4],[4,-4],[8,-4],[10,2]]]},"hints":["算帶號面積。","別忘了原本的 30。"],"solutionSteps":["[0, 4] 正負抵消；[4, 8] 是 −16。","[8, 10] 的梯形是 (−4 + 2)/2 · 2 = −2。","30 + 0 − 16 − 2 = 12。"],"solution":"末值 = 初值 + 變化率的積分。","verify":{"m":"graphArea","pts":[[0,4],[4,-4],[8,-4],[10,2]],"from":0,"to":10,"base":30}},
    {"id":"mx-int-030","topic":"integrals","rank":3,"answerKind":"graphtap","prompt":"\\text{圖是電池的充電功率 }P(t)\\text{（負的是放電），過 }(0,-3),(3,0),(5,4),(8,-2)\\text{ 的折線。點出電量在 }(0,8)\\text{ 內的極小時刻}","answer":"3","timeLimit":80,"tags":["graph-reading","accumulation","story-problem","modeling"],"graph":{"window":[-1,9,-4,5],"polylines":[[[0,-3],[3,0],[5,4],[8,-2]]],"labels":[{"x":5.2,"y":4.4,"text":"P"}]},"tapKind":"fmin","hints":["電量的導數是 P。","極小：P 由負轉正。"],"solutionSteps":["P 在 t = 3 由負轉正，電量由降轉升。","t = 3。"],"solution":"P 最低的 t = 0 是掉最快，不是最少。"},
    {"id":"mx-int-031","topic":"integrals","rank":5,"answerKind":"antiderivative","prompt":"\\int\\sqrt{1+e^{x}}\\,dx","answer":"2*sqrt(1+e^x)+ln((sqrt(1+e^x)-1)/(sqrt(1+e^x)+1))","timeLimit":300,"tags":["substitution","partial-fraction","modeling"],"variable":"x","hints":["令 u = √(1 + eˣ)。","dx = 2u/(u² − 1) du。"],"solutionSteps":["u² = 1 + eˣ，dx = 2u du/(u² − 1)。","∫ 2u²/(u² − 1) du = ∫ (2 + 2/(u² − 1)) du。","2u + ln((u − 1)/(u + 1)) + C。"],"solution":"根號整個當 u，就變有理式。"},
    {"id":"mx-int-032","topic":"integrals","rank":4,"answerKind":"antiderivative","prompt":"\\int\\frac{(x+1)e^{x}}{(x+2)^2}\\,dx","answer":"e^x/(x+2)","timeLimit":180,"tags":["integration-by-parts","modeling"],"variable":"x","hints":["x + 1 = (x + 2) − 1。","認出 eˣ(f + f′)。"],"solutionSteps":["拆成 eˣ[1/(x + 2) − 1/(x + 2)²]。","f = 1/(x + 2)，正好是 eˣ(f + f′)，積分 eˣ f。"],"solution":"eˣ(f + f′) 型：答案是 eˣ f + C。"},
    {"id":"mx-int-033","topic":"integrals","rank":4,"answerKind":"antiderivative","prompt":"\\int\\ln\\left(x+\\sqrt{x^2+4}\\right)dx","answer":"x*ln(x+sqrt(x^2+4))-sqrt(x^2+4)","timeLimit":180,"tags":["integration-by-parts","modeling"],"variable":"x","hints":["分部，dv = dx。","(ln(x + √(x² + 4)))′ = 1/√(x² + 4)。"],"solutionSteps":["u = ln(x + √(x² + 4))，u′ = 1/√(x² + 4)。","x u − ∫ x/√(x² + 4) dx = x u − √(x² + 4) + C。"],"solution":"這個對數的導數乾淨得出乎意料，值得記。"},
    {"id":"mx-int-034","topic":"integrals","rank":5,"answerKind":"antiderivative","prompt":"\\int\\frac{x^2}{(x^2+4)^2}\\,dx","answer":"-x/(2*(x^2+4))+atan(x/2)/4","timeLimit":240,"tags":["trig-substitution","integration-by-parts","modeling"],"variable":"x","hints":["分部：u = x，dv = x/(x² + 4)² dx。","v = −1/(2(x² + 4))。"],"solutionSteps":["= −x/(2(x² + 4)) + (1/2)∫ dx/(x² + 4)。","= −x/(2(x² + 4)) + (1/4)arctan(x/2) + C。"],"solution":"分部比三角代換少一半的字。"},
    {"id":"mx-int-035","topic":"integrals","rank":5,"answerKind":"antiderivative","prompt":"\\int\\frac{dx}{\\sqrt{x}+\\sqrt[3]{x}}\\quad(x>0)","answer":"2*sqrt(x)-3*x^(1/3)+6*x^(1/6)-6*ln(1+x^(1/6))","timeLimit":300,"tags":["substitution","rational-integral","modeling"],"variable":"x","hints":["2 與 3 的最小公倍數是 6。","x = u⁶。"],"solutionSteps":["x = u⁶，dx = 6u⁵ du：∫ 6u³/(u + 1) du。","長除：6u² − 6u + 6 − 6/(u + 1)。","2u³ − 3u² + 6u − 6 ln(1 + u) + C。"],"solution":"不同次的根號，用公倍數一次清光。","verify":{"m":"fn","vars":["x"],"kind":"antideriv","f":"\\frac{1}{\\sqrt{x}+x^{1/3}}","pts":[[0.4],[0.9],[1.7],[2.6],[4.1]]}},
    {"id":"mx-int-036","topic":"integrals","rank":4,"answerKind":"antiderivative","prompt":"\\int x\\sec^2x\\tan x\\,dx","answer":"x/(2*cos(x)^2)-tan(x)/2","timeLimit":180,"tags":["integration-by-parts","trig-integral","modeling"],"variable":"x","hints":["sec²x tan x 的反導數？","取 (1/2)sec²x。"],"solutionSteps":["u = x，v = (1/2)sec²x。","(x/2)sec²x − (1/2)∫ sec²x dx = (x/2)sec²x − (1/2)tan x + C。"],"solution":"v 選 sec²x/2 比 tan²x/2 省事。"},
    {"id":"mx-int-037","topic":"integrals","rank":4,"answerKind":"antiderivative","prompt":"\\int\\arctan\\sqrt{x}\\,dx","answer":"(x+1)*atan(sqrt(x))-sqrt(x)","timeLimit":180,"tags":["integration-by-parts","inverse-trig","modeling"],"variable":"x","hints":["分部，v 可以選 x + 1。","arctan√x 的導數是 1/(2√x(1 + x))。"],"solutionSteps":["u = arctan√x，v = x + 1。","(x + 1)arctan√x − ∫ 1/(2√x) dx = (x + 1)arctan√x − √x + C。"],"solution":"v 的常數可以自己挑，挑到能約掉的那個。"},
    {"id":"mx-int-038","topic":"integrals","rank":4,"answerKind":"antiderivative","prompt":"\\int\\frac{dx}{3+2\\sin x+3\\cos x}\\quad(0<x<1)","answer":"ln(3+2*tan(x/2))/2","timeLimit":200,"tags":["universal-substitution","trig-integral","modeling"],"variable":"x","hints":["t = tan(x/2)。","t² 項會抵消。"],"solutionSteps":["sin x = 2t/(1 + t²)，cos x = (1 − t²)/(1 + t²)，dx = 2dt/(1 + t²)。","∫ 2dt/(6 + 4t) = (1/2)ln(3 + 2t) + C。"],"solution":"萬能代換：常數等於 cos 的係數時特別乾淨。","verify":{"m":"fn","vars":["x"],"kind":"antideriv","f":"\\frac{1}{3+2\\sin x+3\\cos x}","pts":[[0.2],[0.5],[0.9],[1.3],[1.8]]}},
    {"id":"mx-int-039","topic":"integrals","rank":3,"answerKind":"text","prompt":"\\text{咖啡降溫的速率 }f(t)=e^{-t/5}\\text{，用 4 段梯形法估計 }\\int_0^{10}f(t)\\,dt\\text{。估計值比真值大還是小？}","timeLimit":90,"tags":["story-problem","numerical-method","integral-estimate","modeling"],"answers":["高估","overestimate"],"canonical":"高估","distractors":["低估","剛好相等"],"hints":["f″ 是正的還是負的？","凹向上時弦在曲線上面。"],"solutionSteps":["f″ = e^(−t/5)/25 > 0，凹向上。","梯形的上邊是弦，在曲線上方，所以是高估。"],"solution":"梯形看凹凸，左右端點和看增減。","verify":{"m":"ruleBias","f":"e^{-x/5}","a":0,"b":10,"n":4,"rule":"trapezoid"}},
    {"id":"mx-int-040","topic":"integrals","rank":4,"answerKind":"numeric","prompt":"\\text{兩個零件的壽命獨立，密度 }2e^{-2x}\\text{ 與 }3e^{-3y}\\text{。第一個先壞的機率 }\\int_0^\\infty2e^{-2x}\\left(\\int_x^\\infty3e^{-3y}\\,dy\\right)dx\\text{ 是多少？}","answer":"2/5","timeLimit":180,"tags":["story-problem","improper-integral","double-integral","modeling"],"hints":["內層積分是 e^(−3x)。","合成 e^(−5x)。"],"solutionSteps":["內層 = e^(−3x)。","∫₀^∞ 2e^(−5x) dx = 2/5。"],"solution":"先壞的機率跟故障率成正比：2 比 3。","verify":{"m":"integral","f":"2e^{-2x}e^{-3x}","a":0,"b":"\\infty"}},
    {"id":"mx-int-041","topic":"integrals","rank":5,"answerKind":"numeric","prompt":"\\text{地板畫滿間距 2 的平行線，丟一根長 1 的針。針與線夾角 }\\theta\\text{ 均勻分布，中點到最近線的距離在 }[0,1]\\text{ 均勻分布，壓線條件是距離 }\\le\\frac12\\sin\\theta\\text{。求壓線的機率}","answer":"1/pi","timeLimit":240,"tags":["story-problem","trig-integral","modeling"],"hints":["給定 θ，壓線機率是 (1/2)sin θ。","對 θ 在 [0, π] 取平均。"],"solutionSteps":["(1/π) ∫₀^π (1/2) sin θ dθ。","= (1/π)(1/2)(2) = 1/π。"],"solution":"丟針可以估計圓周率。","verify":{"m":"integral","f":"\\frac{1}{\\pi}\\cdot\\frac{1}{2}\\sin x","a":0,"b":"\\pi"}},
    {"id":"mx-int-042","topic":"integrals","rank":6,"answerKind":"numeric","prompt":"\\text{邊長 2 的正方形廣場，隨機站在裡面一點，到正中央的平均距離是多少？（取四分之一：}\\int_0^1\\!\\int_0^1\\sqrt{x^2+y^2}\\,dx\\,dy\\text{）}","answer":"(sqrt(2)+ln(1+sqrt(2)))/3","timeLimit":420,"tags":["story-problem","double-integral","polar-coordinates","modeling"],"hints":["極座標，切成兩個三角形。","0 ≤ r ≤ sec θ，0 ≤ θ ≤ π/4。"],"solutionSteps":["2 ∫₀^(π/4) ∫₀^(sec θ) r² dr dθ = (2/3) ∫₀^(π/4) sec³θ dθ。","∫ sec³ = (1/2)(sec θ tan θ + ln(sec θ + tan θ))。","(1/3)(√2 + ln(1 + √2)) ≈ 0.765。"],"solution":"直角座標很痛，極座標只剩 sec³。","verify":{"m":"double","f":"\\sqrt{u^2+v^2}","u":"u","v":"v","a":"0","b":"1","c":"0","d":"1","tol":0.0001}},
    {"id":"mx-int-043","topic":"integrals","rank":4,"answerKind":"numeric","prompt":"\\text{測量誤差 }X\\text{ 是平均 0、標準差 3 的常態分布，密度 }\\frac{1}{3\\sqrt{2\\pi}}e^{-x^2/18}\\text{。求平均絕對誤差 }E|X|","answer":"3*sqrt(2/pi)","timeLimit":180,"tags":["story-problem","gaussian-integral","improper-integral","modeling"],"hints":["偶函數：積一半再加倍。","u = x²/18。"],"solutionSteps":["2/(3√(2π)) · ∫₀^∞ x e^(−x²/18) dx = 2/(3√(2π)) · 9。","= 6/√(2π) = 3√(2/π) ≈ 2.39。"],"solution":"平均絕對誤差約是標準差的 0.8 倍。","verify":{"m":"integral","f":"\\frac{2x}{3\\sqrt{2\\pi}}e^{-x^2/18}","a":0,"b":"\\infty"}},
    {"id":"mx-int-044","topic":"integrals","rank":4,"answerKind":"numeric","prompt":"\\text{化學反應 }x'=0.01(10-x)(20-x)\\text{，}x(0)=0\\text{（}t\\text{ 分鐘）。}x\\text{ 到 5 要幾分鐘？}","answer":"10*ln(3/2)","timeLimit":200,"tags":["story-problem","ode","separable","partial-fraction","modeling"],"hints":["分離變數再部分分式。","差是 10，係數 1/10。"],"solutionSteps":["t = 100 ∫₀⁵ dx/((10 − x)(20 − x))。","= 10[ln((20 − x)/(10 − x))]₀⁵ = 10(ln 3 − ln 2)。"],"solution":"原料較少的 10 是上限，永遠到不了。","verify":{"m":"integral","f":"\\frac{1}{0.01(10-x)(20-x)}","a":0,"b":5}},
    {"id":"mx-int-045","topic":"integrals","rank":5,"answerKind":"numeric","prompt":"\\text{半徑 4 的均勻圓盤，軸上距圓心 3 處的引力（適當單位）是 }\\int_0^4\\frac{2\\pi\\cdot3r}{(r^2+9)^{3/2}}\\,dr\\text{。求它的值}","answer":"4*pi/5","timeLimit":240,"tags":["story-problem","substitution","modeling"],"hints":["u = r² + 9。","u 從 9 到 25。"],"solutionSteps":["3π ∫₉²⁵ u^(−3/2) du = 3π[−2u^(−1/2)]。","6π(1/3 − 1/5) = 4π/5。"],"solution":"半徑趨近無限大時引力是 2π，跟距離無關。","verify":{"m":"integral","f":"\\frac{6\\pi x}{(x^2+9)^{1.5}}","a":0,"b":4}},
    {"id":"mx-int-046","topic":"integrals","rank":4,"answerKind":"numeric","prompt":"\\text{連續收入每年 }20+2t\\text{ 萬元，連續折現率 5\\%。求十年收入的現值 }\\int_0^{10}(20+2t)e^{-0.05t}\\,dt\\text{（萬元）}","answer":"1200-1600*e^(-1/2)","timeLimit":200,"tags":["story-problem","integration-by-parts","modeling"],"hints":["分部一次。","u = 20 + 2t，v = −20e^(−0.05t)。"],"solutionSteps":["邊界項 −20(40e^(−0.5) − 20) = 400 − 800e^(−0.5)。","剩 40 ∫₀¹⁰ e^(−0.05t) dt = 800(1 − e^(−0.5))。","合計 1200 − 1600e^(−0.5) ≈ 229.6。"],"solution":"名目總額 300，折現後約 230。","verify":{"m":"integral","f":"(20+2x)e^{-0.05x}","a":0,"b":10}},
    {"id":"mx-int-047","topic":"integrals","rank":4,"answerKind":"expression","prompt":"\\text{物體放在越來越熱的房間，室溫 }20+2x\\text{ 度，}y'=-\\frac12\\left(y-20-2x\\right)\\text{，}y(0)=80\\text{。求 }y(x)","answer":"16+2x+64e^(-x/2)","timeLimit":240,"tags":["story-problem","ode","linear-first-order","newton-cooling","modeling"],"variable":"x","hints":["特解猜 a + 2x。","齊次解是 e^(−x/2)。"],"solutionSteps":["y = a + 2x：2 = −(a − 20)/2，a = 16。","y = 16 + 2x + Ce^(−x/2)，y(0) = 80 給 C = 64。"],"solution":"長期下來物體永遠落後室溫 4 度。","verify":{"m":"ode1","f":"-\\frac{1}{2}(y-20-2x)","y0":[0,80]}},
    {"id":"mx-int-048","topic":"integrals","rank":3,"answerKind":"expression","prompt":"\\text{點滴以每小時 6 毫克輸入，身體每小時排掉 30\\%（連續），}y'=6-0.3y\\text{，}y(0)=0\\text{。求 }x\\text{ 小時後的藥量 }y(x)","answer":"20-20e^(-0.3x)","timeLimit":150,"tags":["story-problem","ode","linear-first-order","modeling"],"variable":"x","hints":["平衡量是 6/0.3。","到平衡的差距以 e^(−0.3x) 衰減。"],"solutionSteps":["y = 20 + Ce^(−0.3x)。","y(0) = 0 給 C = −20。"],"solution":"輸入率除以排除率就是穩定量。","verify":{"m":"ode1","f":"6-0.3y","y0":[0,0]}},
    {"id":"mx-int-049","topic":"integrals","rank":5,"answerKind":"expression","prompt":"\\text{吊橋的振動 }y''+4y=8\\cos2x\\text{，}y(0)=0,\\ y'(0)=0\\text{（外力頻率等於自然頻率）。求 }y(x)","answer":"2x*sin(2x)","timeLimit":300,"tags":["story-problem","ode","resonance","modeling"],"variable":"x","hints":["特解要多乘 x。","試 Ax sin 2x。"],"solutionSteps":["y = Ax sin 2x：y″ + 4y = 4A cos 2x。","A = 2，初始條件已滿足。"],"solution":"共振：振幅隨時間線性變大。","verify":{"m":"ode2const","a":1,"b":0,"c":4,"g":"8\\cos(2x)","y0":[0,0],"yp0":[0,0]}},
    {"id":"mx-int-050","topic":"integrals","rank":4,"answerKind":"numeric","prompt":"\\text{兩種方案的現金流速率（萬元／年）是 }f(t)=6-t\\text{ 與 }g(t)=t^2-3t+3\\text{，}0\\le t\\le3\\text{。求兩者的總差額面積 }\\int_0^3|f(t)-g(t)|\\,dt","answer":"9","timeLimit":180,"tags":["story-problem","area","modeling"],"hints":["先看差的正負。","f − g = 3 + 2t − t²。"],"solutionSteps":["3 + 2t − t² = (3 − t)(1 + t) ≥ 0，在 [0, 3] 不用拆。","9 + 9 − 9 = 9。"],"solution":"有絕對值先找零點，這題零點剛好在端點。","verify":{"m":"integral","f":"|3+2x-x^2|","a":0,"b":3}}
  ];

  window.BUZZ_PROBLEMS = (window.BUZZ_PROBLEMS || []).concat(problems.map((problem) => {
    const tags = problem.tags.concat(`rank-${problem.rank}`);
    if (problem.rank >= 5) tags.push("boss-rank");
    if (problem.rank === 6) tags.push("boss-plus");
    return { source: SOURCE, difficulty: Math.min(4, problem.rank), ...problem, tags };
  }));
})();
