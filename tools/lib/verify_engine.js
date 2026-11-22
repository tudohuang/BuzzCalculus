// 從題幹推出一條獨立的驗算路徑，再拿它去對答案。
//
// 核心原則：**驗算不能重複解題時的推導**。
// 題目寫 ∫₀^{π/2} ln(sin x)dx，答案寫 -π/2·ln2。如果驗算的方式是「再解一次積分」，
// 那只是把同一個可能出錯的推理再跑一遍。這裡的做法是把題幹的 LaTeX 直接數值積分，
// 得到 -1.0887930451518，再把答案字串 -PI/2*log(2) 求值成 -1.0887930451518，兩邊比對。
// 兩條路徑唯一的共同前提是「我有沒有看懂題幹」，而看不懂的時候解析器會丟例外，
// 不會安靜地算出一個別的東西。
//
// 不定積分和導數的驗算更漂亮，完全不必解題：
//   ∫f dx = F  ⟹  只要檢查 F′(x) = f(x)
//   d/dx f = g ⟹  只要檢查 g(x) = f′(x)
// 這兩類佔題庫一大塊，而且驗算強度是滿的。

"use strict";

const latex = require("./latex.js");
const numeric = require("./numeric.js");
const setInterval = require("./set_interval_verify.js");
const taylor = require("./taylor_rational.js");

/* ── LaTeX 結構切割 ────────────────────────────────────────── */

// 從 index 位置（必須是 "{"）讀到配對的 "}"，回傳內容與結束位置
function readBraced(source, index) {
  if (source[index] !== "{") return null;
  let depth = 0;
  for (let i = index; i < source.length; i += 1) {
    if (source[i] === "\\") { i += 1; continue; }
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return { text: source.slice(index + 1, i), end: i + 1 };
    }
  }
  return null;
}

// 讀一個下標／上標的引數：{…} 或單一 token
function readScript(source, index) {
  if (source[index] === "{") return readBraced(source, index);
  const command = source.slice(index).match(/^\\[A-Za-z]+/);
  if (command) return { text: command[0], end: index + command[0].length };
  if (index < source.length) return { text: source[index], end: index + 1 };
  return null;
}

// 讀 \int / \sum 後面的 _下限^上限（順序可以相反，也可以沒有）
function readBounds(source, index) {
  let i = index;
  let lower = null;
  let upper = null;
  for (let round = 0; round < 2; round += 1) {
    while (source[i] === " ") i += 1;
    if (source[i] === "_" && lower === null) {
      const read = readScript(source, i + 1);
      if (!read) break;
      lower = read.text;
      i = read.end;
    } else if (source[i] === "^" && upper === null) {
      const read = readScript(source, i + 1);
      if (!read) break;
      upper = read.text;
      i = read.end;
    } else break;
  }
  return { lower, upper, end: i };
}

// 積分式尾巴的 dx。三種常見寫法都要吃：
//   \int_0^1 x\,dx        尾綴
//   \int_0^1 \frac{dx}{x} 分子裡
//   \int_0^1 dx\,f(x)     前置（少見但存在）
const TRAILING_D = /(\\,|\\;|\\!|\\ |\s)*(?:\\mathrm\{d\}|\\operatorname\{d\}|\bd)\s*([a-zA-Z])\s*$/;

function stripDifferential(body) {
  const trailing = body.match(TRAILING_D);
  if (trailing) {
    return { integrand: body.slice(0, trailing.index), variable: trailing[2] };
  }
  // \frac{dx}{…} → \frac{1}{…}
  const inFraction = body.match(/\\d?frac\{\s*(?:\\mathrm\{d\}|d)\s*([a-zA-Z])\s*\}/);
  if (inFraction) {
    return {
      integrand: body.replace(inFraction[0], "\\frac{1}"),
      variable: inFraction[1]
    };
  }
  return null;
}

// 題幹尾巴的定義域限制：",\ x>0"、"\quad (x \ge 1)"、", 0<x<1"。
//
// 有些答案只在部分定義域上成立（arccos((1−x²)/(1+x²)) 的導數在 x<0 時要變號）。
// 那個限制必須寫在題幹上 —— 學生看不到限制卻被要求猜到它，是出題的錯不是作答的錯。
// 寫在題幹上之後，驗算器也就跟著只在合法的範圍取樣。
const DOMAIN_TAIL = /[,\s]*(?:\\quad|\\qquad|\\,|\\;|\\ |\s)*\(?\s*([a-zA-Z])\s*(>=|<=|\\ge|\\geq|\\le|\\leq|\\neq|>|<)\s*(-?[0-9.]+)\s*\)?\s*$/;

function stripDomain(source) {
  const match = source.match(DOMAIN_TAIL);
  if (!match) return { body: source, domain: null };
  const operator = { "\\ge": ">=", "\\geq": ">=", "\\le": "<=", "\\leq": "<=", "\\neq": "!=" }[match[2]] || match[2];
  return {
    body: source.slice(0, match.index),
    domain: { variable: match[1], operator, value: Number(match[3]) }
  };
}

function satisfiesDomain(domain, x) {
  if (!domain) return true;
  switch (domain.operator) {
    case ">": return x > domain.value;
    case ">=": return x >= domain.value;
    case "<": return x < domain.value;
    case "<=": return x <= domain.value;
    case "!=": return x !== domain.value;
    default: return true;
  }
}

// 找出題幹最外層的運算子。回傳 null 代表這是一個普通的式子。
// 題幹尾巴的 \text{…} 是給人看的註解，不是數學的一部分：
//   \sum_{n=1}^{\infty}\frac{n+1}{n^3+1}\ \text{ converges?}
//   \lim_{x\to\infty}(\sqrt{x^2+3x}-x)\quad\text{Use which technique?}
// 留著它解析一定失敗；剝掉之後，數學的部分照樣可以獨立驗算。
// 但只剝**尾巴**：\text{Coefficient of }x^6\text{ in }(1+x)^x 這種
// 用文字描述題意的題目，剝掉就整題沒了，那類要走手寫 verify。
const TRAILING_TEXT = /(?:\\quad|\\qquad|\\,|\\ |\s)*\\text\{[^{}]*\}\s*$/;

function stripTrailingText(source) {
  let body = source;
  let note = "";
  for (;;) {
    const match = body.match(TRAILING_TEXT);
    if (!match) break;
    note = body.slice(match.index) + note;
    body = body.slice(0, match.index);
  }
  return { body, note: note.trim() };
}

// 題幹尾巴的「\text{ 在 }x=1」「\text{ at }x=-1」：在某個點求值。
// 微分題把它當 |_{x=1}；級數題把該值代進通項（收斂判定在端點的題型）。
const EVAL_AT_TAIL = /(?:\\quad|\\qquad|\\,|\\;|\\ |\s)*\\text\{\s*(?:在|at)\s*\}\s*([a-zA-Z])\s*=\s*(.+?)\s*$/;

function topLevelOperator(rawPrompt) {
  const withoutText = stripTrailingText(String(rawPrompt || ""));
  let source = withoutText.body;
  let evalAt = null;
  const evalTail = source.match(EVAL_AT_TAIL);
  if (evalTail) {
    evalAt = { variable: evalTail[1], value: evalTail[2] };
    source = source.slice(0, evalTail.index);
  }
  const stripped = stripDomain(source);
  const parsed = parseOperator(stripped.body);
  if (parsed) {
    parsed.domain = stripped.domain;
    parsed.note = withoutText.note;
    if (evalAt) {
      if ((parsed.op === "derivative" || parsed.op === "partial") && parsed.at === null && evalAt.variable === parsed.variable) {
        parsed.at = evalAt.value;
      } else {
        parsed.evalAt = evalAt;
      }
    }
  }
  return parsed;
}

function parseOperator(prompt) {
  // \left.\frac{d^{20}}{dx^{20}}(…)\right|_{x=0} 的開頭 \left. 只是配對用的
  // 空定界符 —— 剝掉它，讓微分算子落在字串開頭
  const source = String(prompt || "").replace(/^\\left\.\s*/, "");

  const limitAt = source.indexOf("\\lim");
  if (limitAt === 0) {
    const bounds = readBounds(source, limitAt + 4);
    if (!bounds.lower) return null;
    const spec = bounds.lower.match(/^([a-zA-Z])\s*(?:\\to|\\rightarrow|→)\s*(.+)$/);
    if (!spec) return null;
    let target = spec[2].trim();
    let side = "both";
    const sided = target.match(/^(.*?)\^\{?([+-])\}?$/);
    if (sided) { target = sided[1]; side = sided[2]; }
    return { op: "limit", variable: spec[1], target, side, body: source.slice(bounds.end) };
  }

  const sumAt = source.search(/\\sum|\\prod/);
  if (sumAt === 0) {
    const isProduct = source.startsWith("\\prod");
    const bounds = readBounds(source, isProduct ? sumAt + 5 : sumAt + 4);
    if (!bounds.lower || !bounds.upper) return null;
    const start = bounds.lower.match(/^([a-zA-Z])\s*=\s*(.+)$/);
    if (!start) return null;
    return {
      op: isProduct ? "product" : "series",
      variable: start[1],
      from: start[2],
      to: bounds.upper,
      body: source.slice(bounds.end)
    };
  }

  if (/^\\i{1,3}nt|^\\oint/.test(source)) {
    if (/^\\i{2,3}nt|^\\oint/.test(source)) return { op: "multiple-integral" };
    const bounds = readBounds(source, 4);
    const rest = source.slice(bounds.end);
    const split = stripDifferential(rest);
    if (!split) return null;
    return {
      op: bounds.lower === null ? "antiderivative" : "definite-integral",
      variable: split.variable,
      from: bounds.lower,
      to: bounds.upper,
      body: split.integrand
    };
  }

  // \frac{d}{dx}(…)  /  \frac{d^2}{dx^2}(…)  /  \frac{\partial}{\partial x}(…)
  const differential = source.match(/^\\d?frac\{(d|\\partial)(?:\^\{?(\d+)\}?)?\}\{(?:d|\\partial)\s*([a-zA-Z])(?:\^\{?\d+\}?)?\}/);
  if (differential) {
    const rest = source.slice(differential[0].length);
    const evaluated = rest.match(/(?:\\left\.)?\s*(?:\\big?g?\||\\right\||\\Big\||\|)_\{?\s*([a-zA-Z])\s*=\s*([^}]+)\}?\s*$/);
    return {
      op: differential[1] === "\\partial" ? "partial" : "derivative",
      variable: differential[3],
      order: Number(differential[2] || 1),
      at: evaluated ? evaluated[2] : null,
      body: evaluated ? rest.slice(0, evaluated.index) : rest
    };
  }

  return null;
}

/* ── 求值輔助 ──────────────────────────────────────────────── */

const NAMED_TARGETS = { "\\infty": Infinity, "-\\infty": -Infinity, "\\pi": Math.PI };

// 把界限／目標值（可能是 0、1、\pi/2、\infty）求成一個數
function evaluateBound(text) {
  if (text === null || text === undefined) return null;
  // \tfrac/\dfrac 是排版差異不是數學差異，一律當 \frac
  const trimmed = String(text).trim().replace(/\\[td]frac/g, "\\frac");
  if (NAMED_TARGETS[trimmed] !== undefined) return NAMED_TARGETS[trimmed];
  if (trimmed === "\\infty" || trimmed === "+\\infty") return Infinity;
  const compiled = latex.compile(trimmed, []);
  return compiled();
}

// 挑一批取樣點：刻意用無理數附近的值，避免 x=1 這種「剛好兩邊都對」的巧合
const SAMPLE_POINTS = [
  0.3137, 0.7211, 1.2345, 1.9871, 2.5313, 0.4523, 1.6180, 3.3013,
  -0.6180, -1.3247, -2.1069, 0.1234, 4.6692, 0.8541
];

// 在能算的取樣點上比較兩個函式。回傳 {ok, checked, worst}
function compareFunctions(left, right, options = {}) {
  const tolerance = options.tolerance || 1e-6;
  const minimumChecks = options.minimumChecks || 4;
  const points = (options.points || SAMPLE_POINTS)
    .filter((x) => satisfiesDomain(options.domain, x));
  let checked = 0;
  let worst = null;
  for (const x of points) {
    const a = left(x);
    const measured = right(x);
    // 右側可以回傳 {value, error} 來表達「我自己也不確定」。
    // d/dx ∫_{x²}^{x³}cos(t²)dt 在 x=4.67 時，積分上限是 101，
    // 而 cos(t²) 在那裡每 0.03 就振盪一次 —— 數值積分根本解析不了，
    // 微分出來的值毫無意義。這種點要跳過，不能拿來說答案錯。
    const b = typeof measured === "object" ? measured.value : measured;
    const uncertainty = typeof measured === "object" ? measured.error : 0;
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    // 兩邊都巨大時多半是靠近奇異點，數值微分不可信，跳過
    if (Math.abs(a) > 1e8 || Math.abs(b) > 1e8) continue;
    if (Number.isFinite(uncertainty) && uncertainty > 1e-4 * Math.max(1, Math.abs(b))) continue;

    // 兩邊都已經退化到接近 0 的點，比不出對錯。
    //
    // 上面那道關卡擋的是「誤差相對於 b 太大」，但 b 本身是 1e-9 的時候
    // Math.max(1, |b|) 等於 1，於是它形同虛設，接著相對容差就會把
    // 3.176966798e-9 跟 3.177110476e-9 判成不符 —— 那兩個數在任何意義下都是同一個。
    //
    // 實際踩到的三題：cosh²(3x)−sinh²(3x) 的導數恆為 0，但兩個大數相減的
    // 抵消誤差讓數值微分在 x=2.53 回報 −1.97e-6（而它自己回報的誤差也是 1.97e-6，
    // 也就是引擎知道這是噪音）；arcsin(tanh(x²)) 在 x=4.67 的真值是 6e-9，
    // 數值微分直接下溢成 0。三題的答案在合理取樣點都對到 12 位有效數字。
    //
    // 誤判成本不對稱：假警報會逼作者去改**正確**的內容，比漏抓更糟。
    // 兩邊都小到連導數都稱不上（含數值下溢成 0 的情況）——
    // 這個點證明不了任何事，所以不算進 checked，也不判錯。
    if (Math.max(Math.abs(a), Math.abs(b)) < 1e-7) continue;

    checked += 1;

    // 引擎自己回報的不確定度蓋得住這個差距 → 這個點**通過**。
    //
    // 第一版把這條寫成 continue-before-checked，等於把「答案對得上」的點
    // 全部丟掉、只留下對不上的 —— 58 題裡 50 題變成「取樣點不足，驗不了」。
    // 那比原本那 3 個假警報糟得多：假警報至少會叫，驗不了是安靜地沒把關。
    if (Number.isFinite(uncertainty) && uncertainty > 0 && Math.abs(a - b) <= 4 * uncertainty) continue;
    if (!numeric.close(a, b, tolerance)) {
      worst = { x, expected: b, actual: a };
      break;
    }
  }
  if (worst) return { ok: false, checked, worst };
  if (checked < minimumChecks) {
    return { ok: false, checked, insufficient: true };
  }
  return { ok: true, checked };
}

// 比對容差不能是一個固定數字。
//
// 數值方法自己知道它有多準：極限外插會回報幾個窗格之間的離散程度，
// 積分會回報最後兩層的差。ln(1+x) 展開到 x⁵ 的那種極限，浮點抵消之後
// 只剩五位有效數字 —— 拿 1e-6 去比就會把正確答案判成錯的，
// 而那正是最傷的一種誤判：作者會開始不信任驗證器。
//
// 所以容差取「基準」和「這次計算自己回報的不確定度」兩者的大者。
function toleranceFor(computed, base) {
  const scale = Math.max(1, Math.abs(computed.value));
  const reported = Number.isFinite(computed.error) ? (20 * computed.error) / scale : 0;
  return Math.max(base, Math.min(reported, 1e-3));
}

// 文字型答案不見得是在講收斂或存在性。「Use which technique?」的答案是
// "rationalize"、"root test" —— 那是在問解題手法，數值上無從驗起。
// 沒有這道關卡的話，驗算器會拿「這個級數收斂嗎」去對「root test」，
// 然後回報一個看起來很嚴重、其實是自己問錯問題的不符。
const NUMERIC_CLAIM = /收斂|發散|converg|diverg|conditional|absolut|不存在|DNE|存在/i;

function isNumericClaim(text) {
  return NUMERIC_CLAIM.test(String(text || ""));
}

/* ── 主流程：為一題產生驗算計畫並執行 ─────────────────────── */

// normalizeAnswer 由呼叫端注入（app.js 的 normalizeExpression），
// 這樣驗算用的是**上線判分器認得的那個答案**，而不是另一套解讀。
/* ── 文字句型的自動驗算 ─────────────────────────────────────── */

// 「Radius of convergence of Σ…」：不解析係數，直接掃收斂邊緣。
//
// 冪級數在 |x−c|<R 收斂、>R 發散 —— 所以對一排 x 值做「項有沒有幾何衰減」
// 的檢定，找出上緣 u 與下緣 l，R = (u−l)/2。這條路對中心不在 0 的
// (x−2)^n 一樣成立，而且完全不用把 aₙ 從項裡拆出來。
function seriesTermGrowth(term, x) {
  // 幾何比估計，三點版 (t(4N)·t(N)/t(2N)²)^(1/2N)：n^k 型因子精確相消。
  //
  // N 不能寫死。兩種浮點災難都實際踩過：
  //   (x-2)^n/5^n 的分子在 4.9^480 溢位 → Infinity/Infinity = NaN，
  //   半徑內的點被誤判成發散；
  //   n!x^n 在 x=0.002 時 x^120 下溢成 0，term 直接回 0，
  //   「下溢=快收斂」的捷徑把一個終究發散的級數判成收斂。
  // 所以先用倍增掃出「還算得出非零有限值」的最大 n，再取 N = nmax/4，
  // 讓三個取樣點全部落在可算範圍內。
  let nmax = 15;
  for (let n = 30; n <= 960; n *= 2) {
    const t = Math.abs(term(n, x));
    if (!Number.isFinite(t) || t === 0) break;
    nmax = n;
  }
  const N = Math.max(8, Math.floor(nmax / 4));
  const a = Math.abs(term(N, x));
  const b = Math.abs(term(2 * N, x));
  const c = Math.abs(term(4 * N, x));
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c)) return Infinity;
  if (c === 0 && b === 0) return 0;
  if (a === 0 || b === 0) return Infinity;
  // 階乘型的判準：冪級數的每步比值趨於常數，階乘型的比值 ~ n·x 無上界。
  // 後段比值明顯大於前段 → 不管現在多小，終究發散。
  const g1 = Math.pow(b / a, 1 / N);
  const g2 = Math.pow(c / b, 1 / (2 * N));
  // 門檻隨視窗縮放：小視窗的 (1+c/n) 暫態本身就有幾個百分點，
  // 固定 1.02 會把 (3n)!/(n!)³ 的暫態誤判成階乘發散（實測 N=8 時差 3.6%）。
  // 真正的階乘型（比值 ~ n·x）在任何視窗都是倍數級的加速，抓得到。
  const accelThreshold = 1 + Math.max(0.02, 2 / N);
  if (Number.isFinite(g1) && Number.isFinite(g2) && g1 > 0 && g2 > g1 * accelThreshold) return Infinity;
  // 對稱的另一面：比值明顯**遞減**是 xⁿ/n! 型的指紋 —— 終究收斂。
  // 沒有這條的話，x 大到溢位把取樣視窗壓到項的峰值之前，
  // 視窗裡只看得到「還在變大」的段落，整條實軸收斂的級數會被判成
  // 在 x≈176 發散（Σxⁿ/n! 實測）。冪級數在半徑外的比值趨於常數，
  // 多項式因子的暫態只有 2^(k/2N)，同一個門檻擋得住。
  if (Number.isFinite(g1) && Number.isFinite(g2) && g2 > 0 && g2 < g1 * (2 - accelThreshold)) return 0;
  const product = c * a;
  if (product === 0) return 0;
  return Math.pow(product / (b * b), 1 / (2 * N));
}

function scanConvergenceEdge(term, from, direction) {
  // 由 from 往 direction 走，回傳最後一個收斂點與第一個發散點的中點。
  // 先指數步進找到發散，再對分 40 次收斂到 1e-9 相對精度。
  let good = from;
  let bad = null;
  let step = 0.25;
  for (let i = 0; i < 80; i += 1) {
    const probe = good + direction * step;
    if (seriesTermGrowth(term, probe) > 1.0005) { bad = probe; break; }
    good = probe;
    step *= 1.6;
    if (Math.abs(good - from) > 1e6) return direction * Infinity;
  }
  if (bad === null) return direction * Infinity;
  // 對分的門檻是 1.0 不是 1.0005：三點估計量在邊緣上是無偏的，
  // 拿 1.0005 當門檻等於把半徑硬放大 0.05%（實測 1.001、3.003 就是這樣來的）。
  for (let i = 0; i < 60; i += 1) {
    const mid = (good + bad) / 2;
    if (seriesTermGrowth(term, mid) > 1) bad = mid;
    else good = mid;
  }
  return (good + bad) / 2;
}

function verifyRadiusOfConvergence(problem, body, variable, compileAnswer) {
  const term = latex.compile(body, [variable, "x"]);
  const wrapped = (n, x) => term(n, x);
  // text 答案的半徑題只有兩種可比的主張：「無窮大」與「0」
  const textClaim = problem.answerKind === "text"
    ? String(problem.canonical || (problem.answers || [])[0] || "")
    : null;
  const claimsInfinite = textClaim !== null && /infinit|無窮|infty|∞/i.test(textClaim);

  // 起點必須真的落在收斂區內 —— (x-2)^n/n 這種中心在 2 的級數，
  // x=0 是發散點，從那裡起掃整片都發散、半徑會變 0（實測踩到）。
  // 從 0 往外找第一個 growth ≤ 1 的點當起點；都找不到就真的是 R=0。
  let start = null;
  const candidates = [0];
  for (let c = 0.5; c <= 10; c += 0.5) candidates.push(c, -c);
  for (const candidate of candidates) {
    if (seriesTermGrowth(wrapped, candidate) <= 1) { start = candidate; break; }
  }
  if (start === null) {
    if (textClaim !== null) {
      if (/^0|零/.test(textClaim.trim())) return { status: "ok", method: "radius", detail: "整條實軸都發散 → R=0，與答案一致" };
      if (claimsInfinite) return { status: "mismatch", method: "radius", detail: `答案說 R=∞，但數值上處處發散（R=0）` };
      return { status: "unsupported", reason: `text 答案「${textClaim}」不是可比對的半徑` };
    }
    return compareNumbers("radius", compileAnswer([])(), 0, 1e-3);
  }
  const upper = scanConvergenceEdge(wrapped, start, +1);
  const lower = scanConvergenceEdge(wrapped, start, -1);
  if (!Number.isFinite(upper) || !Number.isFinite(lower)) {
    // 兩邊都掃不到發散：半徑無限大
    if (textClaim !== null) {
      if (claimsInfinite) return { status: "ok", method: "radius", detail: "掃不到發散邊緣 → R=∞，與答案一致" };
      return { status: "mismatch", method: "radius", detail: `數值上半徑是 ∞，答案卻說「${textClaim}」` };
    }
    const actualInf = compileAnswer([])();
    if (!Number.isFinite(actualInf)) return { status: "ok", method: "radius", detail: "∞ ≈ ∞" };
    return { status: "unverified", reason: "掃不到發散邊緣（半徑可能是 ∞），答案卻是有限值 " + actualInf };
  }
  const radius = (upper - lower) / 2;
  if (textClaim !== null) {
    if (claimsInfinite) return { status: "mismatch", method: "radius", detail: `答案說 R=∞，但數值上在 ${format(radius)} 就發散` };
    return { status: "unsupported", reason: `text 答案「${textClaim}」不是可比對的半徑` };
  }
  const actual = compileAnswer([])();
  // 容差 1e-3：階乘比級數溢位得早、取樣視窗小，量測誤差就是 1e-4 這一級。
  // 錯的半徑跟對的差的是倍數，1e-3 擋得住。
  return compareNumbers("radius", actual, radius, 1e-3);
}

// 「Coefficient of x^k in f」：Chebyshev 插值 → 轉單項式係數。
//
// 有限差分在 k≥4 會被捨入誤差吃掉；Chebyshev 節點上的插值是數值穩定的，
// 低階（k≤8）轉回單項式基底的條件數也還好。取樣半徑 0.25 —— 要求 f 在
// 這個範圍解析（(1+x)^x、e^{2arcsin x} 都成立）。
function taylorCoefficientOf(f, k) {
  const r = 0.25;
  const N = 48; // Chebyshev 點數（degree N-1 插值）
  const values = [];
  for (let j = 0; j < N; j += 1) {
    const theta = (Math.PI * (j + 0.5)) / N;
    values.push(f(r * Math.cos(theta)));
  }
  if (values.some((v) => !Number.isFinite(v))) return Number.NaN;
  // Chebyshev 係數（DCT-II 形式）
  const degree = Math.min(N - 1, k + 14);
  const cheb = [];
  for (let m = 0; m <= degree; m += 1) {
    let sum = 0;
    for (let j = 0; j < N; j += 1) {
      sum += values[j] * Math.cos((m * Math.PI * (j + 0.5)) / N);
    }
    cheb.push((2 / N) * sum);
  }
  cheb[0] /= 2;
  // Chebyshev → 單項式：T_{m+1} = 2t·T_m − T_{m−1}（t = x/r）
  let prev = [1];            // T_0
  let curr = [0, 1];         // T_1
  const mono = new Array(degree + 1).fill(0);
  const addPoly = (poly, coeff) => poly.forEach((value, i) => { mono[i] += coeff * value; });
  addPoly(prev, cheb[0]);
  if (degree >= 1) addPoly(curr, cheb[1]);
  for (let m = 2; m <= degree; m += 1) {
    const next = new Array(curr.length + 1).fill(0);
    curr.forEach((value, i) => { next[i + 1] += 2 * value; });
    prev.forEach((value, i) => { next[i] -= value; });
    addPoly(next, cheb[m]);
    prev = curr;
    curr = next;
  }
  // t = x/r → x 的係數要除 r^k
  return (mono[k] || 0) / Math.pow(r, k);
}

function verifyTaylorCoefficient(problem, exprTex, k, compileAnswer) {
  // 先試有理級數（精確、階數不限），展不開再退回 Chebyshev 萃取（k ≤ 8）
  let js = null;
  try { js = latex.toJs(exprTex.replace(/\\left|\\right/g, "")); } catch (_error) { js = null; }
  if (js && latex.freeVariables(js).every((name) => name === "x")) {
    const coefficients = taylor.taylorCoefficients(js, k);
    if (coefficients) {
      const exact = taylor.parseExactAnswer(problem.answer);
      if (exact) {
        if (taylor.fEq(exact, coefficients[k])) {
          return { status: "ok", method: "taylor-coefficient", detail: `${problem.answer} = a_${k}（有理級數，精確比對）` };
        }
        return {
          status: "mismatch",
          method: "taylor-coefficient",
          detail: `答案 ${problem.answer}，有理級數精確算出 ${coefficients[k].n}${coefficients[k].d === 1n ? "" : "/" + coefficients[k].d}`,
          actual: taylor.fToNumber(exact),
          expected: taylor.fToNumber(coefficients[k])
        };
      }
      return compareNumbers("taylor-coefficient", compileAnswer([])(), taylor.fToNumber(coefficients[k]), 1e-9);
    }
  }
  if (k > 8) return { status: "unsupported", reason: "x^" + k + " 的係數超出數值萃取的穩定範圍（k ≤ 8）" };
  const f = latex.compile(exprTex, ["x"]);
  const coefficient = taylorCoefficientOf(f, k);
  if (!Number.isFinite(coefficient)) return { status: "unverified", reason: "函數在取樣半徑內算不出值" };
  return compareNumbers("taylor-coefficient", compileAnswer([])(), coefficient, 1e-5);
}

// 「Hessian determinant of f (at (a,b))」：數值二階偏導。
function verifyHessianDet(problem, fTex, point, compileAnswer) {
  const f = latex.compile(fTex, ["x", "y"]);
  const h = 1e-3;
  const detAt = (x, y) => {
    const fxx = (f(x + h, y) - 2 * f(x, y) + f(x - h, y)) / (h * h);
    const fyy = (f(x, y + h) - 2 * f(x, y) + f(x, y - h)) / (h * h);
    const fxy = (f(x + h, y + h) - f(x + h, y - h) - f(x - h, y + h) + f(x - h, y - h)) / (4 * h * h);
    return fxx * fyy - fxy * fxy;
  };
  if (point) {
    let det = detAt(point[0], point[1]);
    // 二階中央差分的截斷殘差是 O(h²)：x⁴ 在原點的 fxx 數值上是 2h²=2e-6，
    // 真值是 0。小到殘差等級就是 0，不然「答案 0」永遠比不過。
    if (Math.abs(det) < 1e-4) det = 0;
    return compareNumbers("hessian", compileAnswer([])(), det, 1e-3);
  }
  // 沒給點：只有 Hessian 是常數時這題才良定義。取三個點驗證一致。
  const samples = [detAt(0.3, -0.2), detAt(1.1, 0.7), detAt(-0.6, 0.9)];
  const spread = Math.max(...samples) - Math.min(...samples);
  if (spread > 1e-2 * Math.max(1, Math.abs(samples[0]))) {
    return { status: "unverified", reason: "Hessian 不是常數但題目沒給點" };
  }
  return compareNumbers("hessian", compileAnswer([])(), samples[0], 1e-3);
}

function recognizeTextForm(rawPrompt) {
  const prompt = String(rawPrompt || "");

  // Radius of convergence / 收斂半徑
  const radius = prompt.match(/^\\text\{(?:Radius of convergence of ?|radius of convergence of ?|收斂半徑[：: ]*)\}(.+)$/) ||
    prompt.match(/^\\text\{收斂半徑[：: ]*\}(.+)$/);
  if (radius) {
    const series = topLevelOperator(radius[1].trim());
    if (series && series.op === "series") {
      return (problem, compileAnswer) => verifyRadiusOfConvergence(problem, series.body, series.variable, compileAnswer);
    }
  }

  // 「Σ… 的收斂半徑」：中文後綴形
  // 選擇題的題幹會多一個「為」（「…的收斂半徑為」後面接選項）
  const radiusSuffix = prompt.match(/^(.+?)(?:\\ |\s)*\\text\{\s*的收斂半徑為?\s*\}$/);
  if (radiusSuffix) {
    const series = topLevelOperator(radiusSuffix[1].trim());
    if (series && series.op === "series") {
      return (problem, compileAnswer) => verifyRadiusOfConvergence(problem, series.body, series.variable, compileAnswer);
    }
  }

  // Coefficient of x^k in f（大寫／小寫／中文「求 x^k 在 f 的係數」三種寫法）
  const coefficient = prompt.match(/^\\text\{[Cc]oefficient of \}x(?:\^\{?(\d+)\}?)?\\text\{ in \}(.+?)(?:=[^=]*\\cdots)?$/) ||
    prompt.match(/^\\text\{求 \}x(?:\^\{?(\d+)\}?)?\\text\{ 在 \}(.+?)\\text\{ 的係數\}$/);
  if (coefficient) {
    const k = Number(coefficient[1] || 1);
    const expr = coefficient[2].trim();
    // Bessel 函數：latex 編不動 J_n。係數用定義級數精確算 ——
    // J_n(x)=Σ(−1)^m/(m!(m+n)!)(x/2)^{n+2m}，這是定義不是解題步驟。
    // （Chebyshev 萃取在 k=8 時 a₈·r⁸ ≈ 1e-10，已經在積分噪音層，量不到。）
    const besselIn = expr.match(/^J_\{?(\d)\}?\(x\)$/);
    if (besselIn) {
      const n = Number(besselIn[1]);
      return (problem, compileAnswer) => {
        if (k < n || (k - n) % 2 !== 0) {
          return compareNumbers("taylor-coefficient", compileAnswer([])(), 0, 1e-9);
        }
        const m = (k - n) / 2;
        const fact = (v) => { let r = 1n; for (let i = 2n; i <= BigInt(v); i += 1n) r *= i; return r; };
        const exact = taylor.frac((m % 2 === 0 ? 1n : -1n), fact(m) * fact(m + n) * (2n ** BigInt(k)));
        return compareNumbers("taylor-coefficient", compileAnswer([])(), taylor.fToNumber(exact), 1e-9);
      };
    }
    return (problem, compileAnswer) => verifyTaylorCoefficient(problem, expr, k, compileAnswer);
  }

  // Hessian determinant of f=… ( at (a,b) )
  const hessian = prompt.match(/^\\text\{Hessian determinant of \}f=([^\\]+?)(?:\\text\{ at \}\((-?[\d.]+),(-?[\d.]+)\))?$/);
  if (hessian) {
    const fTex = hessian[1].trim();
    const point = hessian[2] !== undefined ? [Number(hessian[2]), Number(hessian[3])] : null;
    return (problem, compileAnswer) => verifyHessianDet(problem, fTex, point, compileAnswer);
  }

  return null;
}

// 多變數極限：沿多條路徑逼近，全部一致才算數；兩條路徑持續不合 → dne。
function verifyMultivarLimit(problem, bodyTex, compileAnswer) {
  const f = latex.compile(bodyTex, ["x", "y"]);
  const paths = [
    (t) => [t, 0], (t) => [0, t], (t) => [t, t], (t) => [t, -t],
    (t) => [t, 2 * t], (t) => [2 * t, t], (t) => [t, t * t], (t) => [t * t, t]
  ];
  const valuesAt = (t) => paths.map(([, ] = [], index) => {
    const [x, y] = paths[index](t);
    return f(x, y);
  });
  // 每條路徑沿深度 t=1e-2…1e-7 取樣，然後找「連續深度彼此一致」的平台。
  // 只拿最深的值會踩兩種浮點災難：
  //   √(1+r²)−1 在 r²~1e-14 時整個被捨入吃掉（值變成雜訊），
  //   1−cos(xy) 在 xy<1e-8 時 cos 回傳恰好 1（值變成精確的 0）。
  // 兩種的指紋都一樣：淺處先穩定在一個非零平台，深處才崩掉。
  // 所以：取最深的平台；但「深處的 0 平台前面有非零平台」= 相消，取非零那個。
  const settleAlongPath = (values) => {
    const plateaus = [];
    let current = null;
    values.forEach((value) => {
      if (!Number.isFinite(value)) {
        if (current) { plateaus.push(current); current = null; }
        return;
      }
      const anchor = current ? current.members[current.members.length - 1] : null;
      // 容差是相對的＋一個極小的絕對 epsilon。絕對地板一旦放大（試過 1e-3），
      // 平滑趨零的路徑（5e-5 → 5e-6 → 5e-7…）會整段黏成假平台，
      // 中位數把 1e-6 級的殘值端出來指控「答案 0」是錯的。
      if (current && Math.abs(value - anchor) <= 5e-2 * Math.max(Math.abs(anchor), Math.abs(value)) + 1e-9) {
        current.members.push(value);
      } else {
        if (current) plateaus.push(current);
        current = { members: [value] };
      }
    });
    if (current) plateaus.push(current);
    // 平台的代表值取中位數：平台尾端往往已經開始被捨入啃
    //（√(1+1e-14)−1 的相對表示誤差有 2%），取最深成員會把髒值帶出來。
    const representative = (plateau) => {
      const sorted = [...plateau.members].sort((a, b) => a - b);
      return sorted[Math.floor(sorted.length / 2)];
    };
    const stable = plateaus.filter((plateau) => plateau.members.length >= 2);
    const deepUsable = stable.length ? representative(stable[stable.length - 1]) : null;
    // 災難性相消的指紋：前一層還是 O(1)，下一層直接掉到精確的 0
    //（1−cos(xy) 沿 (t,t²) 走，只有最淺的一層來得及給出 0.5，其餘全是 0）。
    // 平滑趨零的路徑（5e-3 → 5e-4 → …）不會有這種斷崖，不能誤傷。
    // 崩壞成立時優先用最深的**穩定非零平台**（斷崖正前方那一層可能已經
    // 半壞 —— cos 捨到 1−1ulp 會給出 0.55 這種歪值），沒有平台才用斷崖前值。
    for (let i = 1; i < values.length; i += 1) {
      const previous = values[i - 1];
      if (Number.isFinite(previous) && Number.isFinite(values[i]) &&
          Math.abs(values[i]) < 1e-12 && Math.abs(previous) > 1e-4) {
        const nonzeroStable = [...stable].reverse().find((plateau) => Math.abs(representative(plateau)) > 1e-4);
        return nonzeroStable ? representative(nonzeroStable) : previous;
      }
    }
    if (deepUsable !== null) return deepUsable;
    // 沒有任何平台（值一路縮小之類）：最深的非零有限值；一路全零算 0
    for (let i = values.length - 1; i >= 0; i -= 1) {
      if (Number.isFinite(values[i]) && values[i] !== 0) return values[i];
    }
    return values.some(Number.isFinite) ? 0 : null;
  };
  const settled = paths
    .map((path) => settleAlongPath([2, 3, 4, 5, 6, 7].map((k) => {
      const [x, y] = path(Math.pow(10, -k));
      return f(x, y);
    })))
    .filter((value) => value !== null);
  if (settled.length < 4) return { status: "unverified", reason: "有限值的路徑不足四條" };
  const spread = Math.max(...settled) - Math.min(...settled);
  const spreadShrinks = true;
  const last = { values: settled, spread };
  let mean = last.values.reduce((a, b) => a + b, 0) / last.values.length;
  // t=1e-7 時 x²y/(x²+y²) 這類的取樣值是 O(t)：mean 小到雜訊等級就是 0。
  if (Math.abs(mean) < 1e-6 && last.spread < 1e-6) mean = 0;
  // text 題的主張在 answers[]/canonical 裡，problem.answer 是 undefined ——
  // 讀錯欄位會讓「does not exist」永遠對不上 dne 檢查（rel-hard-lim-006 實測）
  const answerText = problem.answerKind === "text"
    ? String(problem.canonical || (problem.answers || [])[0] || "").trim()
    : String(problem.answer || "").trim();

  if (/^dne$/i.test(answerText) || /不存在|does not exist|no limit/i.test(answerText)) {
    // 「不存在」要正面證據：路徑間的差距不縮
    if (last.spread > 1e-4 * Math.max(1, Math.abs(mean))) {
      return { status: "ok", method: "multivar-dne", detail: "路徑極限不一致（差 " + last.spread.toExponential(2) + "）" };
    }
    return { status: "unverified", reason: "答案說 dne，但取樣的路徑都收到同一個值 " + mean };
  }

  if (last.spread > 1e-3 * Math.max(1, Math.abs(mean)) || !spreadShrinks) {
    return { status: "unverified", reason: "路徑極限不一致（差 " + last.spread.toExponential(2) + "），答案卻不是 dne" };
  }
  return compareNumbers("multivar-limit", compileAnswer([])(), mean, 1e-3);
}

/* ── 第二輪句型：留數、疊積分、參數式、卷積、多變數 ─────────── */

// 留數 Res_{z=c} f(z)：不碰複數運算。
// 極點階數 m 的留數 = (z−c)^m·f(z) 在 c 的第 (m−1) 階泰勒係數，
// 而題庫的 f 都是實係數函數 —— 在實軸上取樣就足夠。
// m 用試的：找最小的 m 讓 (z−c)^m f(z) 在 c 有非零有限極限。
function verifyResidue(problem, center, bodyTex, compileAnswer) {
  const f = latex.compile(bodyTex, ["z"]);
  const c = latex.compile(String(center), [])();
  const shifted = (m) => (t) => Math.pow(t, m) * f(c + t);
  let order = -1;
  for (let m = 0; m <= 6; m += 1) {
    const g = shifted(m);
    const probes = [1e-3, 5e-4, 2.5e-4].map(g);
    if (probes.every((v) => Number.isFinite(v))) {
      const spread = Math.max(...probes) - Math.min(...probes);
      const scale = Math.max(1e-9, Math.abs(probes[2]));
      if (spread / scale < 0.05 && Math.abs(probes[2]) > 1e-9) { order = m; break; }
      // 全部趨近 0 的話極點階數還要更小 —— 但 m=0 就趨近 0 代表函數在 c 是 0，留數 0
      if (m === 0 && probes.every((v) => Math.abs(v) < 1e-9)) { order = 0; break; }
    }
  }
  if (order < 0) return { status: "unverified", reason: "找不出極點階數" };
  if (order === 0) {
    // 沒有極點：留數是 0
    return compareNumbers("residue", compileAnswer([])(), 0, 1e-5);
  }
  // 留數 = g(t) = t^m f(c+t) 的第 (m−1) 階泰勒係數
  const g = shifted(order);
  const coeff = taylorCoefficientOf(g, order - 1);
  if (!Number.isFinite(coeff)) return { status: "unverified", reason: "係數萃取失敗" };
  return compareNumbers("residue", compileAnswer([])(), coeff, 1e-4);
}

// 疊積分（顯式界限）：\int_a^b \int_c^d body dInner dOuter。
// 只接界限是常數的形（∬_D 區域描述型仍走手寫 verify）。
function verifyIteratedIntegral(problem, spec, compileAnswer) {
  const inner = (outerValue) => {
    const g = latex.compile(spec.body, [spec.innerVar, spec.outerVar]);
    return numeric.integrate((t) => g(t, outerValue), spec.innerFrom, spec.innerTo).value;
  };
  const total = numeric.integrate(inner, spec.outerFrom, spec.outerTo).value;
  if (!Number.isFinite(total)) return { status: "unverified", reason: "疊積分數值不收斂" };
  return compareNumbers("iterated-integral", compileAnswer([])(), total, 1e-4);
}

// 參數式 x=f(t), y=g(t)：dy/dx = g'/f'，d²y/dx² = (dy/dx)'/f'。
// 答案是 t 的函數（expression）或在某個 t 的值（numeric）。
function verifyParametric(problem, xTex, yTex, order, atT, compileAnswer) {
  const fx = latex.compile(xTex, ["t"]);
  const fy = latex.compile(yTex, ["t"]);
  const slope = (t) => {
    const dx = numeric.derivative(fx, t).value;
    const dy = numeric.derivative(fy, t).value;
    return dy / dx;
  };
  const target = order === 2
    ? (t) => numeric.derivative(slope, t).value / numeric.derivative(fx, t).value
    : slope;
  if (atT !== null) {
    const tValue = latex.compile(String(atT), [])();
    return compareNumbers("parametric", compileAnswer([])(), target(tValue), 1e-3);
  }
  const answerFn = compileAnswer(["t"]);
  // 誤差回報要壓在 compareFunctions 的「不可信就跳過」門檻（1e-4·|b|）之下，
  // 不然 |斜率|≥1 的取樣點全部被當成不可信丟掉（實測只剩 2 點）。
  return report("parametric", compareFunctions(answerFn, (t) => ({ value: target(t), error: Math.abs(target(t)) * 2e-5 + 1e-7 }), {
    tolerance: 1e-3,
    points: [0.4, 0.7, 1.1, 1.6, 2.2, -0.6, -1.3]
  }), "答案應該等於參數式的導數");
}

// 卷積型 F(x) = ∫₀^x body(x,t) dt：答案是 x 的函數。
// 對幾個 x 值做數值積分，跟答案函數比。
function verifyConvolution(problem, bodyTex, compileAnswer) {
  const g = latex.compile(bodyTex, ["x", "t"]);
  const F = (x) => numeric.integrate((t) => g(x, t), 0, x).value;
  const answerFn = compileAnswer(["x"]);
  return report("convolution", compareFunctions(answerFn, (x) => ({ value: F(x), error: Math.abs(F(x)) * 1e-5 + 1e-8 }), {
    tolerance: 1e-4,
    points: [0.3, 0.7, 1.1, 1.6, 2.1]
  }), "答案應該等於 ∫₀ˣ 的卷積值");
}

// 多變數句型的數值工具
function numericPartial(f, x, y, which, h = 1e-4) {
  if (which === "x") return (f(x + h, y) - f(x - h, y)) / (2 * h);
  return (f(x, y + h) - f(x, y - h)) / (2 * h);
}

function verifyMultivarSentence(problem, kind, payload, compileAnswer) {
  const SAMPLES = [[0.4, 0.7], [1.1, -0.5], [-0.8, 1.3], [1.7, 0.9]];
  if (kind === "laplacian") {
    const f = latex.compile(payload.f, ["x", "y"]);
    const h = 1e-3;
    const lap = (x, y) => (f(x + h, y) - 2 * f(x, y) + f(x - h, y)) / (h * h)
      + (f(x, y + h) - 2 * f(x, y) + f(x, y - h)) / (h * h);
    if (problem.answerKind === "numeric") {
      const values = SAMPLES.map(([x, y]) => lap(x, y));
      const spread = Math.max(...values) - Math.min(...values);
      if (spread > 1e-2 * Math.max(1, Math.abs(values[0]))) {
        return { status: "unverified", reason: "Laplacian 不是常數但答案是單一數值" };
      }
      return compareNumbers("laplacian", compileAnswer([])(), values[0], 1e-3);
    }
    const answerFn = compileAnswer(["x", "y"]);
    for (const [x, y] of SAMPLES) {
      if (Math.abs(answerFn(x, y) - lap(x, y)) > 1e-2 * Math.max(1, Math.abs(lap(x, y)))) {
        return { status: "mismatch", method: "laplacian", detail: "(" + x + "," + y + ") 處不合" };
      }
    }
    return { status: "ok", method: "laplacian", detail: SAMPLES.length + " 點一致" };
  }
  if (kind === "jacobian") {
    const u = latex.compile(payload.u, ["x", "y"]);
    const v = latex.compile(payload.v, ["x", "y"]);
    const det = (x, y) =>
      numericPartial(u, x, y, "x") * numericPartial(v, x, y, "y") -
      numericPartial(u, x, y, "y") * numericPartial(v, x, y, "x");
    if (problem.answerKind === "numeric") {
      return compareNumbers("jacobian", compileAnswer([])(), det(0.7, 0.4), 1e-3);
    }
    const answerFn = compileAnswer(["x", "y"]);
    for (const [x, y] of SAMPLES) {
      if (Math.abs(answerFn(x, y) - det(x, y)) > 1e-3 * Math.max(1, Math.abs(det(x, y)))) {
        return { status: "mismatch", method: "jacobian", detail: "(" + x + "," + y + ") 處不合" };
      }
    }
    return { status: "ok", method: "jacobian", detail: SAMPLES.length + " 點一致" };
  }
  if (kind === "directional") {
    const f = latex.compile(payload.f, ["x", "y"]);
    const [px, py] = payload.point;
    const [dx, dy] = payload.direction;
    const norm = Math.hypot(dx, dy);
    const value = numericPartial(f, px, py, "x") * (dx / norm) + numericPartial(f, px, py, "y") * (dy / norm);
    return compareNumbers("directional", compileAnswer([])(), value, 1e-3);
  }
  if (kind === "mixed-partial") {
    const f = latex.compile(payload.f, ["x", "y"]);
    const h = 1e-3;
    const mixed = (x, y) => (f(x + h, y + h) - f(x + h, y - h) - f(x - h, y + h) + f(x - h, y - h)) / (4 * h * h);
    const answerFn = compileAnswer(["x", "y"]);
    for (const [x, y] of SAMPLES) {
      const want = mixed(x, y);
      if (!Number.isFinite(want)) continue;
      if (Math.abs(answerFn(x, y) - want) > 5e-3 * Math.max(1, Math.abs(want))) {
        return { status: "mismatch", method: "mixed-partial", detail: "(" + x + "," + y + ") 處不合" };
      }
    }
    return { status: "ok", method: "mixed-partial", detail: "取樣點一致" };
  }
  if (kind === "min2d") {
    const f = latex.compile(payload.f, ["x", "y"]);
    // 粗網格找起點，再座標下降收斂 —— 題庫的二次型一定抓得到
    let best = { v: Infinity, x: 0, y: 0 };
    for (let x = -6; x <= 6; x += 0.5) {
      for (let y = -6; y <= 6; y += 0.5) {
        const v = f(x, y);
        if (Number.isFinite(v) && v < best.v) best = { v, x, y };
      }
    }
    let step = 0.25;
    for (let iter = 0; iter < 200 && step > 1e-7; iter += 1) {
      let moved = false;
      for (const [ddx, ddy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const v = f(best.x + ddx, best.y + ddy);
        if (v < best.v) { best = { v, x: best.x + ddx, y: best.y + ddy }; moved = true; }
      }
      if (!moved) step /= 2;
    }
    return compareNumbers("min2d", compileAnswer([])(), best.v, 1e-4);
  }
  return { status: "unsupported", reason: "未知的多變數句型" };
}

// Wronskian W(f, g) = f·g' − f'·g
function verifyWronskian(problem, fTex, gTex, compileAnswer) {
  const f = latex.compile(fTex, ["x"]);
  const g = latex.compile(gTex, ["x"]);
  const w = (x) => f(x) * numeric.derivative(g, x).value - numeric.derivative(f, x).value * g(x);
  if (problem.answerKind === "numeric") {
    return compareNumbers("wronskian", compileAnswer([])(), w(0.7), 1e-3);
  }
  const answerFn = compileAnswer(["x"]);
  // 2e-5：要低於 compareFunctions 的 1e-4·|b| 跳點門檻（同 parametric 的教訓）
  return report("wronskian", compareFunctions(answerFn, (x) => ({ value: w(x), error: Math.abs(w(x)) * 2e-5 + 1e-7 }), { tolerance: 1e-3 }), "答案應該等於 Wronskian");
}

// 三函數的 Wronskian：3×3 行列式，二階導用中央差分。
function verifyWronskian3(problem, fTexes, compileAnswer) {
  const fns = fTexes.map((tex) => latex.compile(tex, ["x"]));
  const rowFor = (f, x) => {
    const h = 1e-3;
    return [f(x), numeric.derivative(f, x).value, (f(x + h) - 2 * f(x) + f(x - h)) / (h * h)];
  };
  const w = (x) => {
    const m = fns.map((f) => rowFor(f, x));
    return (
      m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
      m[1][0] * (m[0][1] * m[2][2] - m[0][2] * m[2][1]) +
      m[2][0] * (m[0][1] * m[1][2] - m[0][2] * m[1][1])
    );
  };
  if (problem.answerKind === "numeric") {
    return compareNumbers("wronskian", compileAnswer([])(), w(0.7), 1e-2);
  }
  const answerFn = compileAnswer(["x"]);
  return report("wronskian", compareFunctions(answerFn, (x) => ({ value: w(x), error: Math.abs(w(x)) * 2e-5 + 1e-6 }), { tolerance: 1e-2 }), "答案應該等於三函數的 Wronskian");
}

function recognizeRound2(problem) {
  const prompt = String(problem.prompt || "");

  const res = prompt.match(/^\\operatorname\{Res\}_\{z=([^}]+)\}(.+)$/);
  if (res) return (compileAnswer) => verifyResidue(problem, res[1], res[2], compileAnswer);

  // 疊積分：\int_a^b\int_c^d body \,dX\,dY（界限全是常數式）。
  // 變數可以是希臘字母指令（dθ）—— 先換成佔位名再編譯。
  const iter = prompt.match(/^\\int_(\{[^{}]+\}|\S)\^(\{[^{}]+\}|\S)\s*\\int_(\{[^{}]+\}|\S)\^(\{[^{}]+\}|\S)(.+?)\\,d(\\[a-zA-Z]+|[a-zA-Z])(?:\\,| )*d(\\[a-zA-Z]+|[a-zA-Z])$/);
  if (iter) {
    const strip = (t) => t.replace(/^\{|\}$/g, "");
    try {
      let body = iter[5];
      const varName = (tex, fallback) => {
        if (!tex.startsWith("\\")) return tex;
        body = body.split(tex).join(fallback);
        return fallback;
      };
      const spec = {
        outerFrom: latex.compile(strip(iter[1]), [])(),
        outerTo: latex.compile(strip(iter[2]), [])(),
        innerFrom: latex.compile(strip(iter[3]), [])(),
        innerTo: latex.compile(strip(iter[4]), [])(),
        innerVar: varName(iter[6], "u"),
        outerVar: varName(iter[7], "v")
      };
      spec.body = body;
      if ([spec.outerFrom, spec.outerTo, spec.innerFrom, spec.innerTo].every(Number.isFinite)) {
        return (compileAnswer) => verifyIteratedIntegral(problem, spec, compileAnswer);
      }
    } catch (_error) { /* 界限不是常數 → 不接 */ }
  }

  // 參數式：x=…, y=…（逗號分隔）＋ dy/dx 或 d²y/dx²，可帶 |_{t=…}
  const par = prompt.match(/^x=([^,]+),\\? ?y=([^.]+)\.\\? ?(?:\\left\.)?\\frac\{d(\^2)?y\}\{dx(?:\^2)?\}(?:\\right\|_\{t=([^}]+)\})?(?:=\?)?$/);
  if (par) {
    return (compileAnswer) => verifyParametric(problem, par[1].trim(), par[2].trim(), par[3] ? 2 : 1, par[4] || null, compileAnswer);
  }

  // 卷積：\text{Find }F(x)=\int_0^x body \,dt
  const conv = prompt.match(/^\\text\{Find \}F\(x\)=\\int_0\^x ?(.+?)\\,dt$/);
  if (conv) return (compileAnswer) => verifyConvolution(problem, conv[1], compileAnswer);

  // 多變數句型
  const lap = prompt.match(/^\\text\{Laplacian of \}f=(.+)$/);
  if (lap) return (compileAnswer) => verifyMultivarSentence(problem, "laplacian", { f: lap[1] }, compileAnswer);

  const jac = prompt.match(/^\\text\{Jacobian determinant of \}u=([^,]+),\\? ?v=(.+)$/);
  if (jac) return (compileAnswer) => verifyMultivarSentence(problem, "jacobian", { u: jac[1], v: jac[2] }, compileAnswer);

  const dir = prompt.match(/^\\text\{Directional derivative of \}f=(.+?)\\text\{ at \}\((-?[\d.]+),(-?[\d.]+)\)\\text\{ in direction \}\\?(?:langle|left)?\(?(-?[\d.]+),(-?[\d.]+)/);
  if (dir) {
    return (compileAnswer) => verifyMultivarSentence(problem, "directional", {
      f: dir[1], point: [Number(dir[2]), Number(dir[3])], direction: [Number(dir[4]), Number(dir[5])]
    }, compileAnswer);
  }

  const mixed = prompt.match(/^\\frac\{\\partial\^2\}\{\\partial x\\partial y\}(.+)$/);
  if (mixed) return (compileAnswer) => verifyMultivarSentence(problem, "mixed-partial", { f: mixed[1] }, compileAnswer);

  const min2 = prompt.match(/^\\min_\{x,y\}\\left\((.+)\\right\)$/);
  if (min2) return (compileAnswer) => verifyMultivarSentence(problem, "min2d", { f: min2[1] }, compileAnswer);

  // 逗號後常寫 "\ "（LaTeX 的硬空白）。舊版用 \\? 去吃它，
  // 結果把 \cos 的反斜線吃掉、剩下 cos 被拆成 c·o·s 三個變數 —— 只剝 "\ "。
  const wron = prompt.match(/^\\text\{Wronskian \}W\((.+)\)$/);
  if (wron) {
    const args = wron[1].split(",").map((s) => s.replace(/^\\ /, "").trim()).filter(Boolean);
    if (args.length === 2) return (compileAnswer) => verifyWronskian(problem, args[0], args[1], compileAnswer);
    if (args.length === 3) return (compileAnswer) => verifyWronskian3(problem, args, compileAnswer);
  }

  // f(x)=…, f'(a)：定義式＋在某點的導數值（' 的個數 = 階數）
  const fdef = prompt.match(/^f\(x\)=(.+?),(?:\\quad|\\qquad|\\ |\s)*f('{1,3})\((.+?)\)$/);
  if (fdef && problem.answerKind === "numeric") {
    return (compileAnswer) => {
      const f = latex.compile(fdef[1], ["x"]);
      const at = evaluateBound(fdef[3]);
      const order = fdef[2].length;
      const expected = numeric.derivative(f, at, { order });
      return compareNumbers("derivative-at-point", compileAnswer([])(), expected.value, order > 1 ? 1e-4 : 1e-6);
    };
  }

  // 區域積分：∬/∭ 帶區域下標，或 \iint_D … ,\quad D=\{…\}
  let region = prompt.match(/^\\iint_\{(.+?)\}\s*(.*?)\\,dA$/);
  if (region) {
    const spec = region;
    return (compileAnswer) => verifyRegionIntegral(problem, 2, spec[2] || "1", spec[1], compileAnswer);
  }
  region = prompt.match(/^\\iiint_\{(.+?)\}\s*(.*?)\\,dV$/);
  if (region) {
    const spec = region;
    return (compileAnswer) => verifyRegionIntegral(problem, 3, spec[2] || "1", spec[1], compileAnswer);
  }
  region = prompt.match(/^\\iint_([A-Z])\s*(.*?)\\,dA\s*,?(?:\\quad|\\qquad|\\ |\s)*\1=\\\{(.+?)\\\}$/);
  if (region) {
    const spec = region;
    return (compileAnswer) => verifyRegionIntegral(problem, 2, spec[2] || "1", spec[3], compileAnswer);
  }

  // 「Area of REGION」：f=1 的二維區域積分（橢圓、二次型都吃）
  const areaOf = prompt.match(/^\\text\{Area of \}(.+)$/);
  if (areaOf) return (compileAnswer) => verifyRegionIntegral(problem, 2, "1", areaOf[1], compileAnswer);

  // 「Volume of the ball/cylinder/… }REGION」：f=1 的三維區域積分。
  // 敘述詞（ball、cylinder）只是給人看的 —— 區域的數學描述在後面。
  const volOf = prompt.match(/^\\text\{Volume of (?:the )?[^{}]*\}(.+)$/);
  if (volOf) return (compileAnswer) => verifyRegionIntegral(problem, 3, "1", volOf[1], compileAnswer);

  // 極座標面積：Area enclosed by r=f(θ) for/from a≤θ≤b → ½∫r²dθ
  const polar = prompt.match(/^\\text\{Area enclosed by \}r=(.+?)\\text\{ (?:for|from) \}(.+)$/);
  if (polar) {
    return (compileAnswer) => {
      const chain = polar[2].split(/(\\le(?:q)?|\\ge(?:q)?|<|>)/).map((s) => s.trim());
      if (chain.length !== 5 || !/\\theta/.test(chain[2])) {
        return { status: "unsupported", reason: "θ 的範圍解析不了：" + polar[2] };
      }
      const from = evaluateBound(chain[0]);
      const to = evaluateBound(chain[4]);
      // 換成 "(t)" 而不是 "t"：\sin\theta 直接接 "t" 會黏成 \sint
      const r = latex.compile(polar[1].split("\\theta").join("(t)"), ["t"]);
      const area = numeric.integrate((t) => 0.5 * r(t) * r(t), from, to);
      return compareNumbers("polar-area", compileAnswer([])(), area.value, toleranceFor(area, 1e-5));
    };
  }

  return null;
}

/* ── 區域積分：從不等式描述建指示函數，數值積出面積／體積／∬f ── */

// 區域描述 → 指示函數。吃得下：x\ge0、x+y\le2、x^2+y^2\le4、
// 1\le x^2+y^2\le4、x,y>0（孤兒變數套下一個比較）、0\le z\le3。
function compileRegion(regionTex, vars) {
  const cleaned = String(regionTex)
    .replace(/\\left|\\right/g, "")
    .replace(/\\[,;!]|\\quad|\\qquad/g, " ")
    .replace(/\\\{|\\\}/g, "")
    .replace(/\\ /g, " ");
  const parts = cleaned.split(",").map((s) => s.trim()).filter(Boolean);
  const predicates = [];
  const pendingVars = [];
  const OP = /(\\le(?:q)?|\\ge(?:q)?|<|>)/;
  for (const piece of parts) {
    if (/^[a-zA-Z]$/.test(piece)) { pendingVars.push(piece); continue; }
    const segments = piece.split(OP).map((s) => s.trim());
    if (segments.length !== 3 && segments.length !== 5) return null;
    const rel = (leftTex, opTex, rightTex) => {
      const g = latex.compile(`(${leftTex})-(${rightTex})`, vars);
      const sign = /\\ge|>/.test(opTex) ? -1 : 1;
      predicates.push((pt) => sign * g(...pt) <= 1e-12);
    };
    rel(segments[0], segments[1], segments[2]);
    if (segments.length === 5) rel(segments[2], segments[3], segments[4]);
    if (pendingVars.length) {
      pendingVars.splice(0).forEach((v) => rel(v, segments[1], segments[2]));
    }
  }
  if (pendingVars.length || !predicates.length) return null;
  return (pt) => predicates.every((p) => p(pt));
}

// 沿一條線掃出「在區域內」的一段段區間，端點用對分收斂到 ~1e-12。
function regionRuns(at, lo, hi, steps) {
  const refine = (outside, insidePoint) => {
    let a = outside;
    let b = insidePoint;
    for (let i = 0; i < 40; i += 1) {
      const mid = (a + b) / 2;
      if (at(mid)) b = mid; else a = mid;
    }
    return (a + b) / 2;
  };
  const runs = [];
  let prev = lo;
  let prevInside = at(lo);
  if (prevInside) runs.push([lo, null]);
  for (let i = 1; i <= steps; i += 1) {
    const t = lo + ((hi - lo) * i) / steps;
    const now = at(t);
    if (now && !prevInside) runs.push([refine(prev, t), null]);
    if (!now && prevInside) runs[runs.length - 1][1] = refine(t, prev);
    prevInside = now;
    prev = t;
  }
  if (prevInside && runs.length && runs[runs.length - 1][1] === null) runs[runs.length - 1][1] = hi;
  return runs.filter((run) => run[1] !== null && run[1] > run[0]);
}

// 粗網格掃出區域的包圍盒（[-8,8]^dim 內），找不到就回 null。
function regionBox(inside, dim) {
  const R = 8;
  const N = dim === 2 ? 200 : 48;
  const bounds = Array.from({ length: dim }, () => [Infinity, -Infinity]);
  let found = false;
  const probe = (pt) => {
    if (!inside(pt)) return;
    found = true;
    pt.forEach((value, i) => {
      if (value < bounds[i][0]) bounds[i][0] = value;
      if (value > bounds[i][1]) bounds[i][1] = value;
    });
  };
  const h = (2 * R) / N;
  if (dim === 2) {
    for (let i = 0; i <= N; i += 1) for (let j = 0; j <= N; j += 1) probe([-R + i * h, -R + j * h]);
  } else {
    for (let i = 0; i <= N; i += 1) for (let j = 0; j <= N; j += 1) for (let k = 0; k <= N; k += 1) probe([-R + i * h, -R + j * h, -R + k * h]);
  }
  if (!found) return null;
  // 邊界格可能剛好沒踩到區域邊緣，各方向放一格當緩衝
  return bounds.map(([lo, hi]) => [lo - 1.5 * h, hi + 1.5 * h]);
}

function verifyRegionIntegral(problem, dim, bodyTex, regionTex, compileAnswer) {
  const vars = dim === 2 ? ["x", "y"] : ["x", "y", "z"];
  const inside = compileRegion(regionTex, vars);
  if (!inside) return { status: "unsupported", reason: "區域描述解析不了：" + regionTex };
  const box = regionBox(inside, dim);
  if (!box) return { status: "unverified", reason: "在 [-8,8] 內掃不到區域" };
  const isOne = bodyTex.trim() === "" || bodyTex.trim() === "1";
  const f = isOne ? null : latex.compile(bodyTex, vars);

  if (dim === 2) {
    // 外層對 x 自適應積分；每個 x 用掃描＋對分找出 y 的合法區間再積內層。
    const column = (x) => regionRuns((y) => inside([x, y]), box[1][0], box[1][1], 240)
      .reduce((sum, [a, b]) => sum + (f ? numeric.integrate((y) => f(x, y), a, b).value : b - a), 0);
    const total = numeric.integrate(column, box[0][0], box[0][1]);
    if (!Number.isFinite(total.value)) return { status: "unverified", reason: "區域積分數值不收斂" };
    return compareNumbers("region-integral", compileAnswer([])(), total.value, toleranceFor(total, 1e-4));
  }

  // 三維：x-y 中點網格 × z 的區間量測，兩個解析度做 Richardson 外插。
  const sheet = (N) => {
    const hx = (box[0][1] - box[0][0]) / N;
    const hy = (box[1][1] - box[1][0]) / N;
    let sum = 0;
    for (let i = 0; i < N; i += 1) {
      const x = box[0][0] + (i + 0.5) * hx;
      for (let j = 0; j < N; j += 1) {
        const y = box[1][0] + (j + 0.5) * hy;
        const runs = regionRuns((z) => inside([x, y, z]), box[2][0], box[2][1], 60);
        for (const [a, b] of runs) {
          sum += hx * hy * (f ? numeric.integrate((z) => f(x, y, z), a, b).value : b - a);
        }
      }
    }
    return sum;
  };
  const coarse = sheet(60);
  const fine = sheet(120);
  const value = fine + (fine - coarse) / 3;
  const error = Math.abs(fine - coarse) / 3;
  if (!Number.isFinite(value)) return { status: "unverified", reason: "區域積分數值不收斂" };
  return compareNumbers("region-integral", compileAnswer([])(), value, toleranceFor({ value, error }, 1e-3));
}

/* ── 第三輪句型：特殊函數值、∇ 家族、ODE、概念判定 ─────────── */

// 深度感知的頂層逗號切割（跳過 {} 與 () 內的逗號）
function splitTopLevel(text, separator) {
  const parts = [];
  let depth = 0;
  let current = "";
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === "{" || ch === "(") depth += 1;
    if (ch === "}" || ch === ")") depth -= 1;
    if (ch === separator && depth === 0) { parts.push(current); current = ""; continue; }
    current += ch;
  }
  parts.push(current);
  return parts;
}

// ⟨P,Q,R⟩ → 各分量的 LaTeX。找不到就回 null。
function parseAngleVector(tex) {
  const match = String(tex).match(/\\langle(.+?)\\rangle/);
  if (!match) return null;
  const parts = splitTopLevel(match[1], ",").map((s) => s.replace(/^\\ /, "").trim());
  return { parts, full: match[0] };
}

// 數值偏導工具（3 變數）
function partial3(f, pt, index, h = 1e-4) {
  const shift = (d) => pt.map((v, i) => (i === index ? v + d : v));
  return (f(...shift(h)) - f(...shift(-h))) / (2 * h);
}

function compileField3(componentTexes) {
  const fns = componentTexes.map((tex) => latex.compile(tex, ["x", "y", "z"]));
  return {
    at: (pt) => fns.map((f) => f(...pt)),
    div: (pt) => fns.reduce((sum, f, i) => sum + partial3(f, pt, i), 0),
    curl: (pt) => [
      partial3(fns[2], pt, 1) - partial3(fns[1], pt, 2),
      partial3(fns[0], pt, 2) - partial3(fns[2], pt, 0),
      partial3(fns[1], pt, 0) - partial3(fns[0], pt, 1)
    ]
  };
}

function laplacianOf(f, pt, h = 1e-3) {
  let sum = 0;
  for (let i = 0; i < pt.length; i += 1) {
    const up = pt.map((v, j) => (j === i ? v + h : v));
    const dn = pt.map((v, j) => (j === i ? v - h : v));
    sum += (f(...up) - 2 * f(...pt) + f(...dn)) / (h * h);
  }
  return sum;
}

// 「在多個取樣點都等於同一個常數」→ 回傳那個常數；否則 NaN
function constantOver(fn, points, tolerance = 1e-3) {
  const values = points.map(fn).filter(Number.isFinite);
  if (values.length < 3) return Number.NaN;
  const spread = Math.max(...values) - Math.min(...values);
  if (spread > tolerance * Math.max(1, Math.abs(values[0]))) return Number.NaN;
  return values[0];
}

const FIELD_SAMPLES = [[0.7, 0.4, 1.1], [1.3, -0.6, 0.5], [-0.8, 1.2, -0.4], [0.5, 0.9, 1.7]];

function parsePoint(tex) {
  return splitTopLevel(tex, ",").map((s) => evaluateBound(s));
}

function recognizeRound3(problem) {
  const prompt = String(problem.prompt || "");
  const numericAnswer = problem.answerKind === "numeric";

  // ── 特殊函數的值：全部用積分表示驗，跟「背值」這條解題路徑無關 ──
  const beta = prompt.match(/^B\((.+?),(.+?)\)$/);
  if (beta && numericAnswer) {
    return (compileAnswer) => {
      const a = evaluateBound(beta[1]);
      const b = evaluateBound(beta[2]);
      const value = numeric.integrate((t) => Math.pow(t, a - 1) * Math.pow(1 - t, b - 1), 0, 1);
      return compareNumbers("beta-integral", compileAnswer([])(), value.value, toleranceFor(value, 1e-5));
    };
  }
  const gamma = prompt.match(/^\\Gamma\((.+?)\)$/);
  if (gamma && numericAnswer) {
    return (compileAnswer) => {
      const s = evaluateBound(gamma[1]);
      const value = numeric.integrate((t) => Math.pow(t, s - 1) * Math.exp(-t), 0, Infinity);
      return compareNumbers("gamma-integral", compileAnswer([])(), value.value, toleranceFor(value, 1e-5));
    };
  }
  const bessel = prompt.match(/^J_\{?(-?\d)\}?\((.+?)\)$/);
  if (bessel && numericAnswer) {
    return (compileAnswer) => {
      const n = Number(bessel[1]);
      const x = evaluateBound(bessel[2]);
      const m = Math.abs(n);
      const value = numeric.integrate((t) => Math.cos(m * t - x * Math.sin(t)), 0, Math.PI);
      const jn = (value.value / Math.PI) * (n < 0 && m % 2 === 1 ? -1 : 1);
      return compareNumbers("bessel-integral", compileAnswer([])(), jn, 1e-6);
    };
  }

  // ── ∇ 家族 ──
  // \nabla\cdot⟨…⟩、\nabla\cdot(向量式)，可帶 \text{ at }(…)
  const divForm = prompt.match(/^\\nabla\\cdot\s*(?:\\left)?\(?(.+?)\)?(?:\\right\)?)?(?:\\text\{ at \}\((.+?)\))?$/);
  if (divForm && numericAnswer && /\\langle/.test(divForm[1]) && !/\\nabla|\\times/.test(divForm[1])) {
    const vec = parseAngleVector(divForm[1]);
    if (vec) {
      // ⟨A,B,C⟩ 外面可能包了係數（f·F、除以 √…）：把 ⟨…⟩ 換成各分量原地展開
      const componentTexes = vec.parts.map((part) => divForm[1].split(vec.full).join(`(${part})`));
      const at = divForm[2] ? parsePoint(divForm[2]) : null;
      return (compileAnswer) => {
        const field = compileField3(componentTexes.length === 3 ? componentTexes : [...componentTexes, "0"]);
        const value = at ? field.div(at) : constantOver((pt) => field.div(pt), FIELD_SAMPLES);
        if (!Number.isFinite(value)) return { status: "unverified", reason: "散度不是常數但題目沒給點" };
        return compareNumbers("field-div", compileAnswer([])(), value, 1e-3);
      };
    }
  }

  // \text{z-component of }\nabla\times⟨…⟩
  const curlZ = prompt.match(/^\\text\{z-component of \}\\nabla\\times(.+)$/);
  if (curlZ && numericAnswer) {
    const vec = parseAngleVector(curlZ[1]);
    if (vec) {
      return (compileAnswer) => {
        const field = compileField3(vec.parts.length === 3 ? vec.parts : [...vec.parts, "0"]);
        const value = constantOver((pt) => field.curl(pt)[2], FIELD_SAMPLES);
        if (!Number.isFinite(value)) return { status: "unverified", reason: "旋度 z 分量不是常數" };
        // 數值微分的噪音地板：渦旋場的 curl z 恆為 0，但取樣會回 2e-8 —— 那是 0
        const cleaned = Math.abs(value) < 5e-3 ? 0 : value;
        return compareNumbers("field-curl", compileAnswer([])(), cleaned, 1e-3);
      };
    }
  }

  // \nabla^2(…) / \Delta(…)，可帶 \text{ at }(…)
  const lapForm = prompt.match(/^(?:\\nabla\^2|\\Delta)\s*(?:\\left)?\((.+?)\)?(?:\\right\))?(?:\\text\{ at \}\((.+?)\))?$/);
  if (lapForm && numericAnswer) {
    return (compileAnswer) => {
      const bodyJs = latex.toJs(lapForm[1]);
      const vars = ["x", "y", "z"].filter((v) => latex.freeVariables(bodyJs).includes(v));
      const f = latex.compile(lapForm[1], vars);
      const at = lapForm[2] ? parsePoint(lapForm[2]).slice(0, vars.length) : null;
      const sample = (pt) => laplacianOf(f, pt.slice(0, vars.length));
      const value = at ? sample(at) : constantOver(sample, FIELD_SAMPLES);
      if (!Number.isFinite(value)) return { status: "unverified", reason: "Laplacian 不是常數但題目沒給點" };
      const cleaned = Math.abs(value) < 5e-3 ? 0 : value;
      return compareNumbers("field-laplacian", compileAnswer([])(), cleaned, 1e-2);
    };
  }

  // 恆等式：\nabla\times(\nabla f)、\nabla\cdot(\nabla\times F)。
  // f/F 沒給的話用固定的多項式測試場 —— 恆等式對所有場成立，這樣驗是合法的。
  const curlGrad = prompt.match(/^(?:\\left\|)?\\nabla\\times\(\\nabla f\)(?:\\right\|)?(?:,\\quad f=(.+))?$/);
  if (curlGrad && numericAnswer) {
    return (compileAnswer) => {
      const f = latex.compile(curlGrad[1] || "x^2y+y z^2+3x z", ["x", "y", "z"]);
      const grad = ["x", "y", "z"].map((_, i) => (x, y, z) => partial3(f, [x, y, z], i));
      const curl = (pt) => [
        partial3((...a) => grad[2](...a), pt, 1) - partial3((...a) => grad[1](...a), pt, 2),
        partial3((...a) => grad[0](...a), pt, 2) - partial3((...a) => grad[2](...a), pt, 0),
        partial3((...a) => grad[1](...a), pt, 0) - partial3((...a) => grad[0](...a), pt, 1)
      ];
      const magnitude = Math.max(...FIELD_SAMPLES.map((pt) => Math.hypot(...curl(pt))));
      const cleaned = magnitude < 5e-2 ? 0 : magnitude;
      return compareNumbers("identity-curl-grad", compileAnswer([])(), cleaned, 1e-3);
    };
  }
  const divCurl = prompt.match(/^\\nabla\\cdot\(\\nabla\\times\\mathbf\{?F\}?\)(?:,\\quad \\mathbf\{?F\}?=(.+))?$/);
  if (divCurl && numericAnswer) {
    return (compileAnswer) => {
      const vec = divCurl[1] ? parseAngleVector(divCurl[1]) : { parts: ["x^2y", "y z^2", "x z + y^2"] };
      const field = compileField3(vec.parts);
      const divOfCurl = (pt) => {
        let sum = 0;
        for (let i = 0; i < 3; i += 1) {
          const h = 1e-3;
          const up = pt.map((v, j) => (j === i ? v + h : v));
          const dn = pt.map((v, j) => (j === i ? v - h : v));
          sum += (field.curl(up)[i] - field.curl(dn)[i]) / (2 * h);
        }
        return sum;
      };
      const magnitude = Math.max(...FIELD_SAMPLES.map((pt) => Math.abs(divOfCurl(pt))));
      const cleaned = magnitude < 5e-2 ? 0 : magnitude;
      return compareNumbers("identity-div-curl", compileAnswer([])(), cleaned, 1e-3);
    };
  }

  // |\nabla\times F|，可帶 at，F=⟨…⟩ 在後面
  const curlMag = prompt.match(/^\\left\|\\nabla\\times\\mathbf\{?F\}?\\right\|(?:\\text\{ at \}\((.+?)\))?,\\quad \\mathbf\{?F\}?=(.+)$/);
  if (curlMag && numericAnswer) {
    const vec = parseAngleVector(curlMag[2]);
    if (vec) {
      return (compileAnswer) => {
        const field = compileField3(vec.parts);
        const sample = (pt) => Math.hypot(...field.curl(pt));
        const value = curlMag[1] ? sample(parsePoint(curlMag[1])) : constantOver(sample, FIELD_SAMPLES, 5e-2);
        if (!Number.isFinite(value)) return { status: "unverified", reason: "|curl| 不是常數但題目沒給點" };
        const cleaned = Math.abs(value) < 5e-3 ? 0 : value;
        return compareNumbers("field-curl", compileAnswer([])(), cleaned, 1e-2);
      };
    }
  }

  // D_{(a,b)/\sqrt2}(f)\text{ at }(…)：方向導數（方向已含正規化）
  const dirOp = prompt.match(/^D_\{\((.+?)\)\/\\sqrt\{?(\d+)\}?\}\((.+?)\)\\text\{ at \}\((.+?)\)$/);
  if (dirOp && numericAnswer) {
    return (compileAnswer) => {
      const direction = parsePoint(dirOp[1]);
      const norm = Math.sqrt(Number(dirOp[2]));
      const f = latex.compile(dirOp[3], ["x", "y"]);
      const at = parsePoint(dirOp[4]);
      const value = (partial3((x, y) => f(x, y), at, 0) * direction[0] + partial3((x, y) => f(x, y), at, 1) * direction[1]) / norm;
      return compareNumbers("directional", compileAnswer([])(), value, 1e-4);
    };
  }

  // f=… 在 (…) 的最大方向導數 → |∇f|
  const maxDir = prompt.match(/^f=(.+?)\\text\{ 在 \}\((.+?)\)\\text\{ 的最大方向導數\}$/);
  if (maxDir && numericAnswer) {
    return (compileAnswer) => {
      const bodyJs = latex.toJs(maxDir[1]);
      const vars = ["x", "y", "z"].filter((v) => latex.freeVariables(bodyJs).includes(v));
      const f = latex.compile(maxDir[1], vars);
      const at = parsePoint(maxDir[2]).slice(0, vars.length);
      const grad = vars.map((_, i) => partial3((...a) => f(...a), at, i));
      return compareNumbers("gradient-magnitude", compileAnswer([])(), Math.hypot(...grad), 1e-4);
    };
  }

  // f=… 在 (…) 沿指向 (…) 方向的方向導數
  const towardDir = prompt.match(/^f=(.+?)\\text\{ 在 \}\((.+?)\)\\text\{ 沿指向 \}\((.+?)\)\\text\{ 方向的方向導數\}$/);
  if (towardDir && numericAnswer) {
    return (compileAnswer) => {
      const f = latex.compile(towardDir[1], ["x", "y"]);
      const at = parsePoint(towardDir[2]);
      const target = parsePoint(towardDir[3]);
      const direction = [target[0] - at[0], target[1] - at[1]];
      const norm = Math.hypot(...direction);
      const value = (partial3((x, y) => f(x, y), at, 0) * direction[0] + partial3((x, y) => f(x, y), at, 1) * direction[1]) / norm;
      return compareNumbers("directional", compileAnswer([])(), value, 1e-4);
    };
  }

  // ∫_C ∇(f)·dr from (a,b) to (c,d)：沿直線段直接積 ∇f·r′
  const gradLine = prompt.match(/^\\int_C \\nabla\((.+?)\)\\cdot d\\mathbf r\\text\{ from \}\((.+?)\)\\text\{ to \}\((.+?)\)$/);
  if (gradLine && numericAnswer) {
    return (compileAnswer) => {
      const f = latex.compile(gradLine[1], ["x", "y"]);
      const from = parsePoint(gradLine[2]);
      const to = parsePoint(gradLine[3]);
      const value = numeric.integrate((t) => {
        const pt = [from[0] + t * (to[0] - from[0]), from[1] + t * (to[1] - from[1])];
        return partial3((x, y) => f(x, y), pt, 0) * (to[0] - from[0]) + partial3((x, y) => f(x, y), pt, 1) * (to[1] - from[1]);
      }, 0, 1);
      return compareNumbers("gradient-line-integral", compileAnswer([])(), value.value, toleranceFor(value, 1e-4));
    };
  }

  // ── ODE 句型：y'…=…,\ y(0)=…(,\ y'(0)=…)\.\ y=? ──
  // 驗算跟解法無關：把答案代回方程看殘差＋核對初始條件。
  const odeForm = prompt.match(/^(y'{1,2}.*?)((?:,\\? ?y'?\(0\)=[^,.]+)+)\.\\? ?y=\?$/);
  if (odeForm && (problem.answerKind === "expression" || problem.answerKind === "antiderivative")) {
    return (compileAnswer) => verifyOdePrompt(problem, odeForm[1], odeForm[2], compileAnswer);
  }

  // ── 概念判定（text 答案，但主張可以數值檢驗）──
  // Classify the critical point (a,b) of f=…
  const classify = prompt.match(/^\\text\{Classify the critical point \}\((.+?)\)\\text\{ of \}f=(.+)$/);
  if (classify && problem.answerKind === "text") {
    return (compileAnswer) => {
      void compileAnswer;
      const at = parsePoint(classify[1]);
      const f = latex.compile(classify[2], ["x", "y"]);
      const h = 1e-3;
      const fxx = (f(at[0] + h, at[1]) - 2 * f(...at) + f(at[0] - h, at[1])) / (h * h);
      const fyy = (f(at[0], at[1] + h) - 2 * f(...at) + f(at[0], at[1] - h)) / (h * h);
      const fxy = (f(at[0] + h, at[1] + h) - f(at[0] + h, at[1] - h) - f(at[0] - h, at[1] + h) + f(at[0] - h, at[1] - h)) / (4 * h * h);
      const det = fxx * fyy - fxy * fxy;
      const truth = det < -1e-4 ? "saddle" : det > 1e-4 ? (fxx > 0 ? "min" : "max") : null;
      if (!truth) return { status: "unverified", reason: "Hessian 退化，二階判別無法下結論" };
      const says = String(problem.canonical || (problem.answers || [])[0] || "");
      const claim = /saddle|鞍/i.test(says) ? "saddle" : /min|極小/i.test(says) ? "min" : /max|極大/i.test(says) ? "max" : null;
      if (!claim) return { status: "unsupported", reason: `答案「${says}」讀不出分類` };
      if (claim === truth) return { status: "ok", method: "critical-classify", detail: `Hessian 判別 det=${format(det)} → ${truth}` };
      return { status: "mismatch", method: "critical-classify", detail: `答案說 ${claim}，Hessian 判別是 ${truth}（det=${format(det)}, fxx=${format(fxx)}）` };
    };
  }

  // Is u=… harmonic? / Is u=…, v=… holomorphic …?
  const harmonic = prompt.match(/^\\text\{Is \}u=(.+?)\\text\{ harmonic\??\}$/);
  if (harmonic && problem.answerKind === "text") {
    return (compileAnswer) => {
      void compileAnswer;
      const f = latex.compile(harmonic[1], ["x", "y"]);
      const worst = Math.max(...FIELD_SAMPLES.map((pt) => Math.abs(laplacianOf(f, [pt[0], pt[1]]))));
      const truth = worst < 5e-2;
      const says = String(problem.canonical || (problem.answers || [])[0] || "");
      const claim = /^(yes|harmonic|是|調和)/i.test(says.trim());
      if (claim === truth) return { status: "ok", method: "harmonic-check", detail: `Δu 最大 ${format(worst)} → ${truth ? "調和" : "不調和"}` };
      return { status: "mismatch", method: "harmonic-check", detail: `答案說${claim ? "調和" : "不調和"}，數值上 Δu 最大 ${format(worst)}` };
    };
  }
  const cauchyRiemann = prompt.match(/^\\text\{Is \}u=(.+?),\\? ?v=(.+?)\\text\{ holomorphic[^}]*\}$/);
  if (cauchyRiemann && problem.answerKind === "text") {
    return (compileAnswer) => {
      void compileAnswer;
      const u = latex.compile(cauchyRiemann[1], ["x", "y"]);
      const v = latex.compile(cauchyRiemann[2], ["x", "y"]);
      const worst = Math.max(...FIELD_SAMPLES.map((pt) => {
        const p2 = [pt[0], pt[1]];
        return Math.max(
          Math.abs(partial3((x, y) => u(x, y), p2, 0) - partial3((x, y) => v(x, y), p2, 1)),
          Math.abs(partial3((x, y) => u(x, y), p2, 1) + partial3((x, y) => v(x, y), p2, 0))
        );
      }));
      const truth = worst < 1e-4;
      const says = String(problem.canonical || (problem.answers || [])[0] || "");
      const claim = /^(yes|holomorphic|analytic|是|全純|解析)/i.test(says.trim());
      if (claim === truth) return { status: "ok", method: "cauchy-riemann", detail: `CR 殘差最大 ${format(worst)}` };
      return { status: "mismatch", method: "cauchy-riemann", detail: `答案說${claim ? "全純" : "不全純"}，CR 殘差最大 ${format(worst)}` };
    };
  }

  // \lim_{n→∞} n^k \sup_{0≤x≤1} body：sup 用網格＋黃金分割逼，再走數列梯子
  const supLim = prompt.match(/^\\lim_\{n\\to\\infty\}n(?:\^\{?(\d)\}?)?\\sup_\{0\\le x\\le1\}(.+)$/);
  if (supLim && numericAnswer) {
    return (compileAnswer) => {
      const k = Number(supLim[1] || 1);
      const f = latex.compile(supLim[2], ["x", "n"]);
      const supAt = (n) => {
        let bestX = 0;
        let best = -Infinity;
        for (let i = 0; i <= 400; i += 1) {
          const x = i / 400;
          const value = f(x, n);
          if (value > best) { best = value; bestX = x; }
        }
        let lo = Math.max(0, bestX - 1 / 400);
        let hi = Math.min(1, bestX + 1 / 400);
        for (let i = 0; i < 60; i += 1) {
          const m1 = lo + (hi - lo) * 0.382;
          const m2 = lo + (hi - lo) * 0.618;
          if (f(m1, n) < f(m2, n)) lo = m1; else hi = m2;
        }
        return f((lo + hi) / 2, n);
      };
      const g = (n) => Math.pow(n, k) * supAt(n);
      const values = [64, 128, 256, 512, 1024].map(g);
      // Richardson：g(n) = L + c/n → 2·g(2n) − g(n) 收斂快一階
      const extrapolated = [];
      for (let i = 0; i + 1 < values.length; i += 1) extrapolated.push(2 * values[i + 1] - values[i]);
      const last = extrapolated[extrapolated.length - 1];
      const spread = Math.abs(extrapolated[extrapolated.length - 1] - extrapolated[extrapolated.length - 2]);
      return compareNumbers("sup-limit", compileAnswer([])(), last, Math.max(1e-4, (30 * spread) / Math.max(1, Math.abs(last))));
    };
  }

  return null;
}

/* ── 第四輪句型：隱函數、約束極值、旋轉體、曲線形狀、參數積分 ── */

// 隱函數 F(x,y)=0 在 (x0,y0) 的 dy/dx：Newton 解 y(x) 再數值微分
// （跟 EXPLICIT_METHODS.implicit 同一條獨立路徑）
function implicitSlopeAt(F, x0, y0) {
  if (Math.abs(F(x0, y0)) > 1e-6) throw new Error(`(${x0}, ${y0}) 不在曲線上，F = ${format(F(x0, y0))}`);
  const solveY = (x) => {
    let y = y0;
    for (let i = 0; i < 200; i += 1) {
      const slope = numeric.derivative((t) => F(x, t), y).value;
      if (!Number.isFinite(slope) || slope === 0) break;
      y -= F(x, y) / slope;
      if (Math.abs(F(x, y)) < 1e-13) break;
    }
    return y;
  };
  return numeric.derivative(solveY, x0).value;
}

// f'' 的零點（帶符號變換）：掃描＋對分。回傳 x 陣列。
function inflectionPoints(f, lo = -8, hi = 8) {
  const second = (x) => {
    const h = 1e-4;
    return (f(x + h) - 2 * f(x) + f(x - h)) / (h * h);
  };
  const zeros = [];
  const push = (x) => {
    if (!zeros.some((z) => Math.abs(z - x) < 1e-4)) zeros.push(x);
  };
  // 格點不能踩在整數上：x⁴−6x² 的反曲點在 ±1，如果 ±1 正好是取樣點，
  // f″ 在那裡是精確的 0，「前後異號」永遠不成立（0 乘什麼都不是負的）。
  // 掃描起點加一個無理偏移，零點就一定落在兩個取樣點之間。
  const OFFSET = 0.0137;
  const STEPS = 800;
  let prev = null;
  for (let i = 0; i <= STEPS; i += 1) {
    const x = lo + OFFSET + ((hi - lo) * i) / STEPS;
    const value = second(x);
    if (!Number.isFinite(value)) { prev = null; continue; }
    if (prev && prev.value * value < 0) {
      let a = prev.x;
      let b = x;
      for (let j = 0; j < 60; j += 1) {
        const mid = (a + b) / 2;
        if (second(a) * second(mid) <= 0) b = mid; else a = mid;
      }
      push((a + b) / 2);
    }
    prev = { x, value };
  }
  return zeros;
}

// 約束極值：在 g(vars)=c 的流形上網格＋Newton 消去最後一個變數，取極值。
function constrainedExtremum(objective, constraint, dim, wantMax, positiveOnly) {
  const solveLast = (fixed, seed) => {
    let z = seed;
    for (let i = 0; i < 80; i += 1) {
      const g = constraint(...fixed, z);
      const dg = numeric.derivative((t) => constraint(...fixed, t), z).value;
      if (!Number.isFinite(dg) || dg === 0) return null;
      const next = z - g / dg;
      if (!Number.isFinite(next)) return null;
      if (Math.abs(next - z) < 1e-13) return next;
      z = next;
    }
    return Math.abs(constraint(...fixed, z)) < 1e-9 ? z : null;
  };
  const lo = positiveOnly ? 1e-3 : -12;
  const hi = 12;
  let best = null;
  const consider = (vars) => {
    if (positiveOnly && vars.some((v) => v <= 0)) return;
    const value = objective(...vars);
    if (!Number.isFinite(value)) return;
    if (!best || (wantMax ? value > best.value : value < best.value)) best = { value, vars };
  };
  const seeds = [1, -1, 3, -3, 0.3];
  const N = dim === 2 ? 600 : 60;
  if (dim === 2) {
    for (let i = 0; i <= N; i += 1) {
      const x = lo + ((hi - lo) * i) / N;
      for (const seed of seeds) {
        const y = solveLast([x], seed);
        if (y !== null) consider([x, y]);
      }
    }
  } else {
    for (let i = 0; i <= N; i += 1) {
      for (let j = 0; j <= N; j += 1) {
        const x = lo + ((hi - lo) * i) / N;
        const y = lo + ((hi - lo) * j) / N;
        for (const seed of seeds) {
          const z = solveLast([x, y], seed);
          if (z !== null) consider([x, y, z]);
        }
      }
    }
  }
  if (!best) return null;
  // 局部收斂：對前 dim−1 個變數做縮步長的座標搜尋
  let step = dim === 2 ? (hi - lo) / N : (hi - lo) / N;
  for (let round = 0; round < 60 && step > 1e-9; round += 1) {
    let moved = false;
    for (let axis = 0; axis < dim - 1; axis += 1) {
      for (const delta of [step, -step]) {
        const trial = best.vars.slice(0, dim - 1);
        trial[axis] += delta;
        const last = solveLast(trial, best.vars[dim - 1]);
        if (last === null) continue;
        const vars = [...trial, last];
        if (positiveOnly && vars.some((v) => v <= 0)) continue;
        const value = objective(...vars);
        if (Number.isFinite(value) && (wantMax ? value > best.value : value < best.value)) {
          best = { value, vars };
          moved = true;
        }
      }
    }
    if (!moved) step /= 2;
  }
  return best.value;
}

// 曲率 κ = |y''| / (1+y'²)^{3/2}（數值導數）
function curvatureAt(f, x) {
  const d1 = numeric.derivative(f, x).value;
  const h = 1e-4;
  const d2 = (f(x + h) - 2 * f(x) + f(x - h)) / (h * h);
  return Math.abs(d2) / Math.pow(1 + d1 * d1, 1.5);
}

function recognizeRound4(problem) {
  const prompt = String(problem.prompt || "");
  const numericAnswer = problem.answerKind === "numeric";

  // 隱函數在點的 dy/dx：EQ,\quad \frac{dy}{dx}\text{ 在 }(a,b)
  //                或 EQ,\ \left.\frac{dy}{dx}\right|_{(a,b)}
  const implicitAt = prompt.match(/^(.+?)=(.+?),\\?\s*(?:\\quad)?\s*\\frac\{dy\}\{dx\}\\text\{ 在 \}\((.+?)\)$/) ||
    prompt.match(/^(.+?)=(.+?),\\?\s*\\left\.\\frac\{dy\}\{dx\}\\right\|_\{\((.+?)\)\}$/);
  if (implicitAt && numericAnswer && /y/.test(implicitAt[1] + implicitAt[2])) {
    return (compileAnswer) => {
      const F = latex.compile(`(${implicitAt[1]})-(${implicitAt[2]})`, ["x", "y"]);
      const point = parsePoint(implicitAt[3]);
      return compareNumbers("implicit-at-point", compileAnswer([])(), implicitSlopeAt(F, point[0], point[1]), 1e-4);
    };
  }

  // Find y' from EQ：答案是 x,y 的式子 —— 在曲線上取樣比對
  const implicitExpr = prompt.match(/^\\text\{Find \}y'\\text\{ from \}(.+?)=(.+)$/);
  if (implicitExpr && problem.answerKind === "expression") {
    return (compileAnswer) => {
      const F = latex.compile(`(${implicitExpr[1]})-(${implicitExpr[2]})`, ["x", "y"]);
      const answerFn = compileAnswer(["x", "y"]);
      let checked = 0;
      for (const x0 of [0.6, 1.1, 1.7, -0.8, 2.3]) {
        for (const seed of [1, -1, 2, -2]) {
          let y = seed;
          for (let i = 0; i < 120; i += 1) {
            const dFy = numeric.derivative((t) => F(x0, t), y).value;
            if (!Number.isFinite(dFy) || dFy === 0) { y = Number.NaN; break; }
            y -= F(x0, y) / dFy;
            if (Math.abs(F(x0, y)) < 1e-12) break;
          }
          if (!Number.isFinite(y) || Math.abs(F(x0, y)) > 1e-9) continue;
          const slope = implicitSlopeAt(F, x0, y);
          const claimed = answerFn(x0, y);
          if (!Number.isFinite(slope) || !Number.isFinite(claimed)) continue;
          if (Math.abs(slope) > 1e6) continue;
          checked += 1;
          if (!numeric.close(claimed, slope, 1e-4)) {
            return { status: "mismatch", method: "implicit-expression", detail: `在曲線上的點 (${x0}, ${format(y)})：答案給 ${format(claimed)}，數值斜率 ${format(slope)}` };
          }
          break;
        }
        if (checked >= 4) break;
      }
      if (checked < 3) return { status: "unverified", reason: `曲線上可用的取樣點只有 ${checked} 個` };
      return { status: "ok", method: "implicit-expression", detail: `${checked} 個曲線上的點斜率一致` };
    };
  }

  // W(f,g)\text{ at }x=a
  const wronAt = prompt.match(/^W\((.+)\)\\text\{ at \}x=(.+)$/);
  if (wronAt && numericAnswer) {
    const args = wronAt[1].split(",").map((s) => s.replace(/^\\ /, "").trim());
    if (args.length === 2) {
      return (compileAnswer) => {
        const f = latex.compile(args[0], ["x"]);
        const g = latex.compile(args[1], ["x"]);
        const at = evaluateBound(wronAt[2]);
        const value = f(at) * numeric.derivative(g, at).value - numeric.derivative(f, at).value * g(at);
        return compareNumbers("wronskian", compileAnswer([])(), value, 1e-4);
      };
    }
  }

  // Hessian 行列式的三種寫法
  const hessianForm = prompt.match(/^\\det H_f\((.+?)\),\\quad f=(.+)$/) ||
    prompt.match(/^\\text\{Hessian determinant of \}f\(x,y\)=(.+?)\\text\{ at \}\((.+?)\)$/) ||
    prompt.match(/^\\text\{求 \}f\(x,y\)=(.+?)\\text\{ 在 \}\((.+?)\)\\text\{ 的 Hessian determinant\}$/);
  if (hessianForm && numericAnswer) {
    // \det H_f 的參數順序是 (點, f)，其他兩種是 (f, 點)
    const isDetForm = prompt.startsWith("\\det");
    const fTex = isDetForm ? hessianForm[2] : hessianForm[1];
    const point = parsePoint(isDetForm ? hessianForm[1] : hessianForm[2]);
    return (compileAnswer) => verifyHessianDet(problem, fTex, point, compileAnswer);
  }

  // |∇f(a,b)|²：\text{若 }f(x,y)=…,\ \text{求 }|\nabla f(a,b)|^2
  const gradSq = prompt.match(/^\\text\{若 \}f\(x,y\)=(.+?),\\?\s*\\text\{求 \}\|\\nabla f\((.+?)\)\|\^2$/);
  if (gradSq && numericAnswer) {
    return (compileAnswer) => {
      const f = latex.compile(gradSq[1], ["x", "y"]);
      const at = parsePoint(gradSq[2]);
      const gx = partial3((x, y) => f(x, y), at, 0);
      const gy = partial3((x, y) => f(x, y), at, 1);
      return compareNumbers("gradient-magnitude", compileAnswer([])(), gx * gx + gy * gy, 1e-4);
    };
  }

  // \text{求 }f(x,y)=…\text{ 在 }(a,b)\text{ 沿 }(u,v)\text{ 的方向導數}
  const dirZh = prompt.match(/^\\text\{求 \}f\(x,y\)=(.+?)\\text\{ 在 \}\((.+?)\)\\text\{ 沿 \}\((.+?)\)\\text\{ 的方向導數\}$/);
  if (dirZh && numericAnswer) {
    return (compileAnswer) => {
      const f = latex.compile(dirZh[1], ["x", "y"]);
      const at = parsePoint(dirZh[2]);
      const direction = parsePoint(dirZh[3]);
      const norm = Math.hypot(...direction);
      const value = (partial3((x, y) => f(x, y), at, 0) * direction[0] + partial3((x, y) => f(x, y), at, 1) * direction[1]) / norm;
      return compareNumbers("directional", compileAnswer([])(), value, 1e-4);
    };
  }

  // 約束極值：\max/\min OBJ \text{ subject to }G=C（可帶 (x,y>0)）
  const lagrange = prompt.match(/^\\(max|min)(?:_\{[^}]*\})? ?\\?\(?(.+?)\\?\)?\\? ?\\text\{ subject to \}(.+?)=([^\\(]+?)(?:\\ \(.*\))?$/);
  if (lagrange && numericAnswer) {
    return (compileAnswer) => {
      const wantMax = lagrange[1] === "max";
      const positiveOnly = /\(.*>0\)/.test(prompt);
      const objJs = latex.toJs(lagrange[2]);
      const vars = ["x", "y", "z"].filter((v) => latex.freeVariables(objJs).includes(v) || latex.freeVariables(latex.toJs(lagrange[3])).includes(v));
      if (vars.length < 2 || vars.length > 3) return { status: "unsupported", reason: "約束極值只支援 2–3 變數" };
      const objective = latex.compile(lagrange[2], vars);
      const constraintValue = latex.compile(lagrange[4].trim(), [])();
      const g = latex.compile(lagrange[3], vars);
      const constraint = (...args) => g(...args) - constraintValue;
      const value = constrainedExtremum(objective, constraint, vars.length, wantMax, positiveOnly);
      if (value === null) return { status: "unverified", reason: "約束流形上掃不到可行點" };
      return compareNumbers("constrained-extremum", compileAnswer([])(), value, 1e-3);
    };
  }

  // 一維極值：\min_{x>0}(…) / \max_{x>0}(…)
  const oneDim = prompt.match(/^\\(max|min)_\{x(>0)?\}\\left\((.+)\\right\)$/);
  if (oneDim && numericAnswer) {
    return (compileAnswer) => {
      const f = latex.compile(oneDim[3], ["x"]);
      const wantMax = oneDim[1] === "max";
      const lo = oneDim[2] ? 1e-4 : -12;
      let best = wantMax ? -Infinity : Infinity;
      for (let i = 0; i <= 4000; i += 1) {
        const x = lo + ((12 - lo) * i) / 4000;
        const value = f(x);
        if (Number.isFinite(value) && (wantMax ? value > best : value < best)) best = value;
      }
      return compareNumbers("extremum-1d", compileAnswer([])(), best, 1e-3);
    };
  }

  // 旋轉體：y=f(x), a≤x≤b 繞 x 軸 → π∫f²
  const revolveX = prompt.match(/^y=(.+?),\\ (.+?)\\le x\\le (.+?)\\text\{ 繞 \}x\\text\{ 軸的體積.*\}$/);
  if (revolveX && numericAnswer) {
    return (compileAnswer) => {
      const f = latex.compile(revolveX[1], ["x"]);
      const from = evaluateBound(revolveX[2]);
      const to = evaluateBound(revolveX[3]);
      const volume = numeric.integrate((x) => Math.PI * f(x) * f(x), from, to);
      return compareNumbers("solid-of-revolution", compileAnswer([])(), volume.value, toleranceFor(volume, 1e-5));
    };
  }
  // y=f(x) 繞 x 軸（沒給範圍：取 f 有定義且非負的一段 —— 半圓那種）
  const revolveXFull = prompt.match(/^y=(.+?)\\text\{ 繞 \}x\\text\{ 軸的體積.*\}$/);
  if (revolveXFull && numericAnswer) {
    return (compileAnswer) => {
      const f = latex.compile(revolveXFull[1], ["x"]);
      // 掃出 f 有限的區間
      let lo = null;
      let hi = null;
      for (let x = -12; x <= 12; x += 0.01) {
        if (Number.isFinite(f(x))) {
          if (lo === null) lo = x;
          hi = x;
        }
      }
      if (lo === null) return { status: "unverified", reason: "函數在掃描範圍內沒有定義" };
      const volume = numeric.integrate((x) => Math.PI * f(x) * f(x), lo, hi);
      return compareNumbers("solid-of-revolution", compileAnswer([])(), volume.value, toleranceFor(volume, 1e-4));
    };
  }
  // y=f 與 y=g 所圍區域繞 x 軸 → π∫|f²−g²|（交點自己找）
  const revolveBetween = prompt.match(/^y=(.+?)\\text\{ 與 \}y=(.+?)\\text\{ 所圍區域繞 \}x\\text\{ 軸的體積\}$/);
  if (revolveBetween && numericAnswer) {
    return (compileAnswer) => {
      const f = latex.compile(revolveBetween[1], ["x"]);
      const g = latex.compile(revolveBetween[2], ["x"]);
      const difference = (x) => f(x) - g(x);
      const crossings = [];
      let prev = null;
      for (let i = 0; i <= 2400; i += 1) {
        // 交點常在整數（0、1）—— 加無理偏移讓它落在取樣點之間
        const x = -12 + 0.00137 + (24 * i) / 2400;
        const value = difference(x);
        if (!Number.isFinite(value)) { prev = null; continue; }
        if (prev && prev.value * value < 0) {
          let a = prev.x;
          let b = x;
          for (let j = 0; j < 60; j += 1) {
            const mid = (a + b) / 2;
            if (difference(a) * difference(mid) <= 0) b = mid; else a = mid;
          }
          crossings.push((a + b) / 2);
        }
        prev = { x, value };
      }
      if (crossings.length < 2) return { status: "unverified", reason: "找不到兩條曲線的交點" };
      const volume = numeric.integrate((x) => Math.PI * Math.abs(f(x) * f(x) - g(x) * g(x)), crossings[0], crossings[crossings.length - 1]);
      return compareNumbers("solid-of-revolution", compileAnswer([])(), volume.value, toleranceFor(volume, 1e-4));
    };
  }
  // y=f 與 x 軸所圍區域繞 y 軸 → 殼層法 2π∫x·|f|
  const revolveShell = prompt.match(/^y=(.+?)\\text\{ 與 \}x\\text\{ 軸所圍區域繞 \}y\\text\{ 軸的體積\}$/);
  if (revolveShell && numericAnswer) {
    return (compileAnswer) => {
      const f = latex.compile(revolveShell[1], ["x"]);
      const crossings = [];
      let prev = null;
      for (let i = 0; i <= 2400; i += 1) {
        const x = -12 + 0.00137 + (24 * i) / 2400;
        const value = f(x);
        if (!Number.isFinite(value)) { prev = null; continue; }
        if (prev && prev.value * value < 0) crossings.push(x);
        else if (value === 0) crossings.push(x);
        prev = { x, value };
      }
      if (crossings.length < 2) return { status: "unverified", reason: "曲線與 x 軸的交點不足" };
      const volume = numeric.integrate((x) => 2 * Math.PI * Math.abs(x * f(x)), crossings[0], crossings[crossings.length - 1]);
      return compareNumbers("solid-of-revolution", compileAnswer([])(), volume.value, toleranceFor(volume, 1e-4));
    };
  }

  // 反曲點：f(x)=… 的反曲點 x 座標 / 反曲點個數
  const inflection = prompt.match(/^(?:f\(x\)|y)=(.+?)\\text\{ 的反曲點 \}x\\text\{ 座標\}$/);
  if (inflection && numericAnswer) {
    return (compileAnswer) => {
      const zeros = inflectionPoints(latex.compile(inflection[1], ["x"]));
      if (zeros.length !== 1) return { status: "unverified", reason: `找到 ${zeros.length} 個反曲點，題目卻只要一個座標` };
      return compareNumbers("inflection", compileAnswer([])(), zeros[0], 1e-3);
    };
  }
  const inflectionCount = prompt.match(/^(?:f\(x\)|y)=(.+?)\\text\{ 的反曲點個數\}$/);
  if (inflectionCount && numericAnswer) {
    return (compileAnswer) => {
      const zeros = inflectionPoints(latex.compile(inflectionCount[1], ["x"]));
      return compareNumbers("inflection", compileAnswer([])(), zeros.length, 1e-9);
    };
  }
  // 水平漸近線 y 值：x→±∞ 的極限（兩側一致才算）
  const horizontal = prompt.match(/^y=(.+?)\\text\{ 的水平漸近線 \}y\\text\{ 值\}$/);
  if (horizontal && numericAnswer) {
    return (compileAnswer) => {
      const f = latex.compile(horizontal[1], ["x"]);
      const right = f(1e7);
      const left = f(-1e7);
      if (!Number.isFinite(right) || Math.abs(right - f(1e8)) > 1e-4 * Math.max(1, Math.abs(right))) {
        return { status: "unverified", reason: "x→∞ 的取樣不收斂" };
      }
      if (Number.isFinite(left) && Math.abs(left - right) > 1e-3 * Math.max(1, Math.abs(right))) {
        return { status: "unverified", reason: "兩側的水平漸近線不同，題目卻只要一個值" };
      }
      return compareNumbers("asymptote", compileAnswer([])(), right, 1e-4);
    };
  }
  // 斜漸近線 y=x+k 的 k：k = lim (f(x)−x)
  const oblique = prompt.match(/^y=(.+?)\\text\{ 的斜漸近線 \}y=x\+k\\text\{ 的 \}k$/);
  if (oblique && numericAnswer) {
    return (compileAnswer) => {
      const f = latex.compile(oblique[1], ["x"]);
      const k = f(1e7) - 1e7;
      if (Math.abs(k - (f(1e8) - 1e8)) > 1e-3 * Math.max(1, Math.abs(k))) {
        return { status: "unverified", reason: "f(x)−x 在大 x 不收斂" };
      }
      return compareNumbers("asymptote", compileAnswer([])(), k, 1e-3);
    };
  }
  // 垂直漸近線條數：分母趨近時 |f|→∞ 的點數
  const vertical = prompt.match(/^y=(.+?)\\text\{ 的垂直漸近線條數\}$/);
  if (vertical && numericAnswer) {
    return (compileAnswer) => {
      const f = latex.compile(vertical[1], ["x"]);
      // 兩個坑：固定高閾值會漏掉殘差小的極點（1/((x+1)(x²−4)) 在格點上
      // 最多只衝到 ~2e4）；NaN 會把可去奇點（(x−1)/(x−1)…）算成漸近線。
      // 做法：門檻取「中位數的 200 倍」抓候選區，再對每個候選收斂進去 ——
      // 真極點會一路衝破 1e9，可去奇點在細看之下是平的。
      const STEPS = 24000;
      const step = 24 / STEPS;
      const values = [];
      for (let i = 0; i <= STEPS; i += 1) {
        const x = -12 + 0.0000137 + i * step;
        values.push({ x, v: Math.abs(f(x)) });
      }
      const finite = values.map((e) => e.v).filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
      const median = finite[Math.floor(finite.length / 2)] || 1;
      const threshold = Math.max(50, 200 * median);
      const regions = [];
      let current = null;
      values.forEach((entry) => {
        const seed = !Number.isFinite(entry.v) || entry.v > threshold;
        if (seed) {
          if (current && entry.x - current.end < 3 * step) {
            current.end = entry.x;
            if (Number.isFinite(entry.v) && entry.v > current.peak) { current.peak = entry.v; current.at = entry.x; }
          } else {
            if (current) regions.push(current);
            current = { start: entry.x, end: entry.x, peak: Number.isFinite(entry.v) ? entry.v : 0, at: entry.x };
          }
        }
      });
      if (current) regions.push(current);
      let count = 0;
      for (const region of regions) {
        let lo = region.at - 2 * step;
        let hi = region.at + 2 * step;
        let diverges = false;
        for (let round = 0; round < 14; round += 1) {
          let peak = 0;
          let argPeak = (lo + hi) / 2;
          for (let i = 0; i <= 40; i += 1) {
            const x = lo + ((hi - lo) * i) / 40;
            const v = Math.abs(f(x));
            if (Number.isFinite(v) && v > peak) { peak = v; argPeak = x; }
          }
          if (peak > 1e9) { diverges = true; break; }
          const width = (hi - lo) / 20;
          lo = argPeak - width;
          hi = argPeak + width;
        }
        if (diverges) count += 1;
      }
      return compareNumbers("asymptote", compileAnswer([])(), count, 1e-9);
    };
  }

  // 曲率與曲率半徑
  const kappaAt = prompt.match(/^\\kappa\\text\{ for \}y=(.+?)\\text\{ at \}x=(.+)$/);
  if (kappaAt && numericAnswer) {
    return (compileAnswer) => compareNumbers("curvature", compileAnswer([])(),
      curvatureAt(latex.compile(kappaAt[1], ["x"]), evaluateBound(kappaAt[2])), 1e-4);
  }
  const radiusAt = prompt.match(/^\\text\{曲線 \}y=(.+?)\\text\{ (?:在原點|在 \}x=(.+?)\\text\{ )的曲率半徑\}$/);
  if (radiusAt && numericAnswer) {
    return (compileAnswer) => {
      const at = radiusAt[2] === undefined ? 0 : evaluateBound(radiusAt[2]);
      const kappa = curvatureAt(latex.compile(radiusAt[1], ["x"]), at);
      return compareNumbers("curvature", compileAnswer([])(), 1 / kappa, 1e-4);
    };
  }
  const maxKappa = prompt.match(/^\\text\{曲線 \}y=(.+?)\\text\{ 的最大曲率\}$/);
  if (maxKappa && numericAnswer) {
    return (compileAnswer) => {
      const f = latex.compile(maxKappa[1], ["x"]);
      let best = 0;
      for (let i = 0; i <= 8000; i += 1) {
        const x = 0.001 + (12 * i) / 8000;
        for (const sign of [1, -1]) {
          const kappa = curvatureAt(f, sign * x);
          if (Number.isFinite(kappa) && kappa > best) best = kappa;
        }
      }
      return compareNumbers("curvature", compileAnswer([])(), best, 1e-3);
    };
  }

  // 極座標所圍面積（沒給範圍）：½∫r² 只積 r≥0 的 θ
  const polarArea = prompt.match(/^\\text\{求 \}r=(.+?)\\text\{ 所圍面積\}$/);
  if (polarArea && numericAnswer) {
    return (compileAnswer) => {
      const r = latex.compile(polarArea[1].split("\\theta").join("(t)"), ["t"]);
      const area = numeric.integrate((t) => {
        const value = r(t);
        return value > 0 ? 0.5 * value * value : 0;
      }, 0, 2 * Math.PI);
      return compareNumbers("polar-area", compileAnswer([])(), area.value, toleranceFor(area, 1e-4));
    };
  }

  // 鏈鎖律 dz/dt：\text{If }z=…, x=…, y=…, find dz/dt（答案是 t 的式子）
  const chainRule = prompt.match(/^\\text\{If \}z=([^,]+),\\? ?x=([^,]+),\\? ?y=([^,]+),\\?\s*\\text\{ find \}dz\/dt$/);
  if (chainRule && problem.answerKind === "expression") {
    return (compileAnswer) => {
      const z = latex.compile(chainRule[1], ["x", "y"]);
      const xt = latex.compile(chainRule[2], ["t"]);
      const yt = latex.compile(chainRule[3], ["t"]);
      const h = (t) => z(xt(t), yt(t));
      const answerFn = compileAnswer(["t"]);
      return report("chain-rule", compareFunctions(answerFn, (t) => numeric.derivative(h, t), {
        tolerance: 1e-4,
        points: [0.4, 0.8, 1.2, 1.7, -0.5, -1.1]
      }), "答案應該等於 dz/dt");
    };
  }

  // 全微分估計 Δf：…f=EXPR\text{ at }(a,b),\ dx=…,\ dy=…
  const totalDiff = prompt.match(/^\\text\{(?:Use total differential (?:to estimate \}\\Delta f\\text\{ )?for |Estimate \}\\Delta z\\text\{ for )\}?[fz]?=?(.*?)\\text\{ at \}\((.+?)\),\\ dx=([^,]+),\\ dy=(.+)$/) ||
    prompt.match(/^\\text\{[^}]*\}(?:f|z)=(.+?)\\text\{ at \}\((.+?)\),\\ dx=([^,]+),\\ dy=(.+)$/);
  if (totalDiff && numericAnswer) {
    return (compileAnswer) => {
      const f = latex.compile(totalDiff[1], ["x", "y"]);
      const at = parsePoint(totalDiff[2]);
      const dx = evaluateBound(totalDiff[3]);
      const dy = evaluateBound(totalDiff[4]);
      const value = partial3((x, y) => f(x, y), at, 0) * dx + partial3((x, y) => f(x, y), at, 1) * dy;
      const cleaned = Math.abs(value) < 1e-9 ? 0 : value;
      return compareNumbers("total-differential", compileAnswer([])(), cleaned, 1e-4);
    };
  }

  // Linear part df of f=…：答案是 x,y,dx,dy 的式子
  const linearPart = prompt.match(/^\\text\{Linear part \}df\\text\{ of \}f=(.+)$/);
  if (linearPart && problem.answerKind === "expression") {
    return (compileAnswer) => {
      void compileAnswer;
      const f = latex.compile(linearPart[1], ["x", "y"]);
      // 答案裡的 dx/dy 會被斷詞器拆成 d·x —— 先換成單一字母再編；
      // ^ 在 JS 是 XOR，不轉成 ** 會安靜地算出垃圾（實測 0.3 vs 0.2927）
      const answerJs = String(problem.answer).replace(/\bdx\b/g, "u").replace(/\bdy\b/g, "v").replace(/\^/g, "**");
      const answerFn = (x, y, dx, dy) => latex.compileJs(answerJs, ["x", "y", "u", "v"])(x, y, dx, dy);
      let checked = 0;
      for (const [x, y] of [[0.7, 0.4], [1.3, -0.6], [-0.8, 1.2], [1.9, 0.9]]) {
        const fx = partial3((a, b) => f(a, b), [x, y], 0);
        const fy = partial3((a, b) => f(a, b), [x, y], 1);
        for (const [dx, dy] of [[1, 0], [0, 1], [0.5, -0.7]]) {
          const want = fx * dx + fy * dy;
          const got = answerFn(x, y, dx, dy);
          if (!Number.isFinite(want) || !Number.isFinite(got)) continue;
          checked += 1;
          if (!numeric.close(got, want, 1e-4)) {
            return { status: "mismatch", method: "total-differential", detail: `(${x},${y})、(dx,dy)=(${dx},${dy})：答案給 ${format(got)}，數值上是 ${format(want)}` };
          }
        }
      }
      if (checked < 6) return { status: "unverified", reason: "取樣點不足" };
      return { status: "ok", method: "total-differential", detail: `${checked} 組取樣一致` };
    };
  }

  // Linear estimate of EXPR at (p) using base (b)：f(b)+∇f·(p−b)
  const linearEstimate = prompt.match(/^\\text\{Linear estimate of \}(.+?)\\text\{ at \}\((.+?)\)\\text\{ using base \}\((.+?)\)$/);
  if (linearEstimate && numericAnswer) {
    return (compileAnswer) => {
      const f = latex.compile(linearEstimate[1], ["x", "y"]);
      const point = parsePoint(linearEstimate[2]);
      const base = parsePoint(linearEstimate[3]);
      const value = f(...base)
        + partial3((x, y) => f(x, y), base, 0) * (point[0] - base[0])
        + partial3((x, y) => f(x, y), base, 1) * (point[1] - base[1]);
      return compareNumbers("linear-estimate", compileAnswer([])(), value, 1e-6);
    };
  }

  // x-coordinate of the minimum of f(x,y)
  const minCoord = prompt.match(/^\\text\{x-coordinate of the minimum of \}(.+)$/);
  if (minCoord && numericAnswer) {
    return (compileAnswer) => {
      const f = latex.compile(minCoord[1], ["x", "y"]);
      let best = { value: Infinity, x: 0 };
      for (let i = 0; i <= 400; i += 1) {
        for (let j = 0; j <= 400; j += 1) {
          const x = -10 + (20 * i) / 400;
          const y = -10 + (20 * j) / 400;
          const value = f(x, y);
          if (Number.isFinite(value) && value < best.value) best = { value, x, y };
        }
      }
      let step = 0.05;
      for (let round = 0; round < 200 && step > 1e-9; round += 1) {
        let moved = false;
        for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
          const value = f(best.x + dx, (best.y ?? 0) + dy);
          if (value < best.value) { best = { value, x: best.x + dx, y: (best.y ?? 0) + dy }; moved = true; }
        }
        if (!moved) step /= 2;
      }
      return compareNumbers("extremum-coordinate", compileAnswer([])(), best.x, 1e-3);
    };
  }

  // 參數積分族：NAME(params)=∫…dx.\ \text{Find }NAME…
  const paramIntegral = recognizeParamIntegral(problem);
  if (paramIntegral) return paramIntegral;

  return null;
}

// I_n=\int_a^b body\,dx.\ \text{Find }I_n（或 I_n/I_{n-2}、F(a,b)、F''(a)）。
// 驗算：對幾組參數值做數值積分，跟答案式子逐點比。
function recognizeParamIntegral(problem) {
  const prompt = String(problem.prompt || "");
  if (problem.answerKind !== "expression") return null;
  const match = prompt.match(/^([A-Z])(?:_n|\(([a-z](?:,\s*[a-z])*)\))=(.+?)\.\\? ?\\text\{Find \}(.+)$/);
  if (!match) return null;
  const name = match[1];
  const params = match[2] ? match[2].split(",").map((s) => s.trim()) : ["n"];
  let definition = match[3];
  const target = match[4].trim();

  // 定義域尾註 "\ \text{for }-1<n<1"
  let sampleSets = null;
  const domainNote = definition.match(/\\ ?\\text\{for \}(.+)$/);
  if (domainNote) {
    definition = definition.slice(0, domainNote.index);
    if (/-1<n<1/.test(domainNote[1])) sampleSets = [[-0.5], [-0.2], [0.3], [0.6]];
  }

  // 定義自帶的微分（Q(a)=\frac{d^3}{da^3}\int…）
  let definitionDerivative = 0;
  const derivativePrefix = definition.match(/^\\frac\{d\^?(\d*)\}\{d([a-z])\^?\d*\}/);
  if (derivativePrefix) {
    definitionDerivative = Number(derivativePrefix[1] || 1);
    definition = definition.slice(derivativePrefix[0].length);
  }

  if (!definition.startsWith("\\int")) return null;
  const bounds = readBounds(definition, 4);
  const rest = definition.slice(bounds.end);
  const split = stripDifferential(rest);
  if (!split || bounds.lower === null || bounds.upper === null) return null;

  // Find 的形狀：NAME_n、NAME_n/NAME_{n-1 或 n-2}、NAME(…)、NAME''(…)
  const primes = (target.match(new RegExp(`^${name}('{1,3})`)) || [, ""])[1].length;
  const ratioMatch = target.match(new RegExp(`^${name}_n\\s*/\\s*${name}_\\{n-([12])\\}$`));
  const ratioOffset = ratioMatch ? Number(ratioMatch[1]) : 0;
  const isRatio = ratioOffset > 0;
  const totalDerivative = definitionDerivative + primes;

  return (compileAnswer) => {
    const integrand = latex.compile(split.integrand, [split.variable, ...params]);
    const from = evaluateBound(bounds.lower);
    const to = evaluateBound(bounds.upper);
    const valueAt = (...values) => numeric.integrate((x) => integrand(x, ...values), from, to).value;
    const withDerivative = (fn) => {
      if (totalDerivative === 0) return fn;
      let current = fn;
      for (let i = 0; i < totalDerivative; i += 1) {
        const inner = current;
        current = (a) => (inner(a + 5e-3) - inner(a - 5e-3)) / 1e-2;
      }
      return current;
    };
    const answerFn = compileAnswer(params);
    const samples = sampleSets || (params.length === 2
      ? [[0.8, 1.3], [1.4, 0.7], [2.1, 1.8]]
      : isRatio ? [[3], [4], [5], [6]] : params[0] === "n" && /_n/.test(prompt) ? [[1], [2], [3], [4]] : [[0.7], [1.3], [2.1], [3.2]]);
    let checked = 0;
    for (const values of samples) {
      let want;
      if (isRatio) {
        want = valueAt(values[0]) / valueAt(values[0] - ratioOffset);
      } else if (params.length === 1) {
        want = withDerivative((a) => valueAt(a))(values[0]);
      } else {
        want = valueAt(...values);
      }
      const got = answerFn(...values);
      if (!Number.isFinite(want) || !Number.isFinite(got)) continue;
      checked += 1;
      const tolerance = totalDerivative > 0 ? 1e-2 : 1e-4;
      if (!numeric.close(got, want, tolerance)) {
        return { status: "mismatch", method: "parameter-integral", detail: `${params.join(",")}=${values.join(",")}：答案給 ${format(got)}，數值積分是 ${format(want)}` };
      }
    }
    if (checked < 3) return { status: "unverified", reason: `可用的參數取樣只有 ${checked} 組` };
    return { status: "ok", method: "parameter-integral", detail: `${checked} 組參數值一致${totalDerivative ? `（含 ${totalDerivative} 階參數微分）` : ""}` };
  };
}

/* ── 第五輪句型：MVT、數列極限、相關變率、牛頓法、線性近似 ── */

function recognizeRound5(problem) {
  const prompt = String(problem.prompt || "");
  const numericAnswer = problem.answerKind === "numeric";
  if (!numericAnswer) return null;

  // f(x)=… 在 [a,b] 上滿足 MVT / Rolle 的 c：解 f'(c)=割線斜率（Rolle 是 0）
  const mvt = prompt.match(/^f\(x\)=(.+?)\\text\{ 在 \}\[(.+?),(.+?)\]\\text\{ 上滿足 (MVT|Rolle 定理) ?的 \}c$/);
  if (mvt) {
    return (compileAnswer) => {
      const f = latex.compile(mvt[1], ["x"]);
      const a = evaluateBound(mvt[2]);
      const b = evaluateBound(mvt[3]);
      const slope = mvt[4] === "MVT" ? (f(b) - f(a)) / (b - a) : 0;
      const g = (c) => numeric.derivative(f, c).value - slope;
      const roots = [];
      let prev = null;
      for (let i = 1; i < 800; i += 1) {
        const x = a + ((b - a) * i) / 800;
        const value = g(x);
        if (!Number.isFinite(value)) { prev = null; continue; }
        if (prev && prev.value * value < 0) {
          let lo = prev.x;
          let hi = x;
          for (let j = 0; j < 60; j += 1) {
            const mid = (lo + hi) / 2;
            if (g(lo) * g(mid) <= 0) hi = mid; else lo = mid;
          }
          roots.push((lo + hi) / 2);
        }
        prev = { x, value };
      }
      if (!roots.length) return { status: "unverified", reason: "區間內找不到滿足的 c" };
      const actual = compileAnswer([])();
      if (roots.some((root) => numeric.close(actual, root, 1e-4))) {
        return { status: "ok", method: "mean-value", detail: `${format(actual)} 是 f′(c)=${format(slope)} 的解` };
      }
      return { status: "mismatch", method: "mean-value", detail: `答案 ${format(actual)}，數值解是 ${roots.map(format).join(", ")}` };
    };
  }

  // 數列極限：a_n=EXPR,\quad \lim a_n（顯式通項 → 數列梯子）
  const seqExplicit = prompt.match(/^a_n=(.+?),\\quad ?\\lim_\{n\\to\\infty\}a_n$/);
  if (seqExplicit) {
    return (compileAnswer) => {
      const term = latex.compile(seqExplicit[1], ["n"]);
      const values = [512, 1024, 2048, 4096, 8192].map(term);
      if (!values.every(Number.isFinite)) return { status: "unverified", reason: "通項在大 n 算不出值" };
      const extrapolated = [];
      for (let i = 0; i + 1 < values.length; i += 1) extrapolated.push(2 * values[i + 1] - values[i]);
      const last = extrapolated[extrapolated.length - 1];
      const spread = Math.abs(last - extrapolated[extrapolated.length - 2]);
      // sin(n)/n 這類震盪但收斂的：外插不穩就直接看幅度是否壓到 0
      if (spread > 1e-4 * Math.max(1, Math.abs(last))) {
        const bound = Math.max(...values.slice(-2).map(Math.abs));
        const actual0 = compileAnswer([])();
        if (actual0 === 0 && bound < 1e-2) {
          return { status: "ok", method: "sequence-limit", detail: `|a_n| 壓到 ${format(bound)} → 0` };
        }
        return { status: "unverified", reason: "數列外插不穩定" };
      }
      // sin(n)/n 型：幅度已壓到噪音層卻沒被外插攔到 —— 小到 1e-3 以下就是 0
      const cleaned = Math.abs(last) < 1e-3 ? 0 : last;
      return compareNumbers("sequence-limit", compileAnswer([])(), cleaned, Math.max(1e-5, (30 * spread) / Math.max(1, Math.abs(cleaned))));
    };
  }

  // 遞迴數列：a_1=INIT,\ a_{n+1}=EXPR(a_n),\quad \lim a_n → 迭代到不動點
  const seqRecursive = prompt.match(/^a_1=(.+?),\\ a_\{n\+1\}=(.+?),\\quad ?\\lim_\{n\\to\\infty\}a_n$/);
  if (seqRecursive) {
    return (compileAnswer) => {
      const step = latex.compile(seqRecursive[2].split("a_n").join("(w)"), ["w"]);
      let value = evaluateBound(seqRecursive[1]);
      let previous = Infinity;
      for (let i = 0; i < 4000; i += 1) {
        previous = value;
        value = step(value);
        if (!Number.isFinite(value)) return { status: "unverified", reason: "迭代發散" };
        if (Math.abs(value - previous) < 1e-14) break;
      }
      if (Math.abs(value - previous) > 1e-8 * Math.max(1, Math.abs(value))) {
        return { status: "unverified", reason: "迭代沒有收斂" };
      }
      return compareNumbers("sequence-limit", compileAnswer([])(), value, 1e-6);
    };
  }

  // 相關變率四式（gap-der-app）：形狀公式是題幹的一部分，導數走數值
  const sphereRate = prompt.match(/^\\text\{A sphere has \}r=(.+?),\\ dr\/dt=(.+?)\.\\? ?\\frac\{dV\}\{dt\}=\?$/);
  if (sphereRate) {
    return (compileAnswer) => {
      const r = evaluateBound(sphereRate[1]);
      const rate = evaluateBound(sphereRate[2]);
      const volume = (t) => (4 / 3) * Math.PI * t * t * t;
      return compareNumbers("related-rates", compileAnswer([])(), numeric.derivative(volume, r).value * rate, 1e-6);
    };
  }
  const circleRate = prompt.match(/^\\text\{A circle has \}r=(.+?),\\ dr\/dt=(.+?)\.\\? ?\\frac\{dA\}\{dt\}=\?$/);
  if (circleRate) {
    return (compileAnswer) => {
      const r = evaluateBound(circleRate[1]);
      const rate = evaluateBound(circleRate[2]);
      const area = (t) => Math.PI * t * t;
      return compareNumbers("related-rates", compileAnswer([])(), numeric.derivative(area, r).value * rate, 1e-6);
    };
  }
  const ladderRate = prompt.match(/^\\text\{Ladder length \}(.+?),\\ x=(.+?),\\ dx\/dt=(.+?)\.\\? ?dy\/dt=\?$/);
  if (ladderRate) {
    return (compileAnswer) => {
      const length = evaluateBound(ladderRate[1]);
      const x = evaluateBound(ladderRate[2]);
      const rate = evaluateBound(ladderRate[3]);
      const height = (t) => Math.sqrt(length * length - t * t);
      return compareNumbers("related-rates", compileAnswer([])(), numeric.derivative(height, x).value * rate, 1e-6);
    };
  }
  const normalSlope = prompt.match(/^\\text\{Normal slope to \}y=(.+?)\\text\{ at \}x=(.+)$/);
  if (normalSlope) {
    return (compileAnswer) => {
      const f = latex.compile(normalSlope[1], ["x"]);
      const at = evaluateBound(normalSlope[2]);
      return compareNumbers("related-rates", compileAnswer([])(), -1 / numeric.derivative(f, at).value, 1e-6);
    };
  }

  // 牛頓法一步：One Newton step for f(x)=… from x_0=A ／ 對 √N 用牛頓法
  const newtonEn = prompt.match(/^\\text\{One Newton step for \}f\(x\)=(.+?)\\text\{ from \}x_0=(.+)$/);
  const newtonZh = prompt.match(/^\\text\{對 \}\\sqrt\{?(\d+)\}?\\text\{ 用牛頓法，\}x_0=(.+?)\\text\{ 的一次迭代 \}x_1$/);
  if (newtonEn || newtonZh) {
    return (compileAnswer) => {
      const f = newtonEn
        ? latex.compile(newtonEn[1], ["x"])
        : ((n) => (x) => x * x - n)(Number(newtonZh[1]));
      const x0 = evaluateBound(newtonEn ? newtonEn[2] : newtonZh[2]);
      const x1 = x0 - f(x0) / numeric.derivative(f, x0).value;
      return compareNumbers("newton-step", compileAnswer([])(), x1, 1e-8);
    };
  }

  // 線性近似 √V：基準點取最近的完全平方
  const linearSqrt = prompt.match(/^\\text\{(?:Linear approximation of |用線性近似估 )\}\\sqrt\{?([\d.]+)\}?$/);
  if (linearSqrt) {
    return (compileAnswer) => {
      const target = Number(linearSqrt[1]);
      const base = Math.round(Math.sqrt(target)) ** 2;
      const f = Math.sqrt;
      const value = f(base) + numeric.derivative(f, base).value * (target - base);
      return compareNumbers("linear-estimate", compileAnswer([])(), value, 1e-8);
    };
  }

  // 原點到直線 ax+by=c 的最短距離：在直線上做約束最小化
  const pointLine = prompt.match(/^\\text\{原點到直線 \}(.+?)=(.+?)\\text\{ 的最短距離\}$/);
  if (pointLine) {
    return (compileAnswer) => {
      const g = latex.compile(pointLine[1], ["x", "y"]);
      const c = latex.compile(pointLine[2], [])();
      const value = constrainedExtremum(
        (x, y) => Math.hypot(x, y),
        (x, y) => g(x, y) - c,
        2, false, false
      );
      if (value === null) return { status: "unverified", reason: "直線上掃不到點" };
      return compareNumbers("constrained-extremum", compileAnswer([])(), value, 1e-4);
    };
  }

  // Curvature of y=… at x=A（英文版曲率）
  const curvatureEn = prompt.match(/^\\text\{Curvature of \}y=(.+?)\\text\{ at \}x=(.+)$/);
  if (curvatureEn) {
    return (compileAnswer) => compareNumbers("curvature", compileAnswer([])(),
      curvatureAt(latex.compile(curvatureEn[1], ["x"]), evaluateBound(curvatureEn[2])), 1e-4);
  }

  return null;
}

/* ── 看圖題：從題目物件裡的折線座標重算答案 ─────────────────── */
//
// gp- 包的圖形資料（graph.polylines / dashed / curves）就存在題目物件裡 ——
// 學生看到的圖和這份座標是同一份。從座標重算面積、斜率、變號點，
// 跟「看圖讀出答案」是兩條獨立的路徑。折線的積分用精確梯形和，
// |f| 先在零交叉處切段，沒有任何數值誤差。

function polylineAt(points, x) {
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    if (x >= x0 - 1e-12 && x <= x1 + 1e-12) {
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return Number.NaN;
}

function polylineIntegral(points, from, to, absolute) {
  let total = 0;
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    if (x1 <= from || x0 >= to) continue;
    const slope = (y1 - y0) / (x1 - x0);
    const a = Math.max(x0, from);
    const b = Math.min(x1, to);
    const ya = y0 + slope * (a - x0);
    const yb = y0 + slope * (b - x0);
    if (!absolute || ya * yb >= 0) {
      const piece = ((ya + yb) / 2) * (b - a);
      total += absolute ? Math.abs(piece) : piece;
    } else {
      // 跨零的線段切成兩個三角形，各取絕對值
      const root = a - ya / slope;
      total += Math.abs((ya / 2) * (root - a)) + Math.abs((yb / 2) * (b - root));
    }
  }
  return total;
}

// 折線的零交叉（帶方向）與頂點斜率變化
function polylineCrossings(points) {
  const crossings = [];
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    if (y0 === 0 && y1 !== 0) crossings.push({ x: x0, direction: Math.sign(y1) });
    else if (y0 * y1 < 0) {
      crossings.push({ x: x0 - y0 * ((x1 - x0) / (y1 - y0)), direction: Math.sign(y1) });
    }
  }
  return crossings;
}

// 互動圖形題的曲線式子是 JS 方言（x**3-3*x、sin(x)、exp(-x)…），
// 跟 app 端 graphCurveFn 同一套 —— 這裡獨立編譯，不借判分器的路。
function compileCurveExpr(expr) {
  const body = String(expr || "").trim();
  if (!body || !/^[0-9x+\-*/().,\s a-z]*$/i.test(body)) return null;
  try {
    // eslint-disable-next-line no-new-func
    const fn = new Function("x", `"use strict"; const {sin,cos,tan,exp,log,sqrt,abs,atan,asin,acos,sinh,cosh,tanh,PI,E} = Math; const pi = PI, e = E; return (${body});`);
    if (!Number.isFinite(fn(1.137)) && !Number.isFinite(fn(0.29))) return null;
    return fn;
  } catch (_error) {
    return null;
  }
}

// 掃描 + 二分找 g 的變號零點。極值找 f′ 的零點、反曲點找 f″ 的零點，
// 都是同一支。邊緣留 2% 的 margin —— 窗邊的數值導數不可靠。
function scanSignRoots(g, a, b) {
  const roots = [];
  const margin = (b - a) * 0.02;
  const lo0 = a + margin;
  const hi0 = b - margin;
  const steps = 2400;
  const step = (hi0 - lo0) / steps;
  let prevX = lo0;
  let prev = g(prevX);
  for (let i = 1; i <= steps; i += 1) {
    const x = lo0 + ((hi0 - lo0) * i) / steps;
    const value = g(x);
    // 零點正好落在格點上（對稱函數在 x=0 的數值導數恰為 0）時，
    // 「相鄰兩點異號」的規則會整個跳過它 —— x^4-2x^2 的 x=0 就是這樣
    // 漏掉的。格點值為 0 時改看它左右兩側是不是真的變號。
    if (value === 0) {
      const left = g(x - step);
      const right = g(x + step);
      if (Number.isFinite(left) && Number.isFinite(right) && left !== 0 && right !== 0 && (left < 0) !== (right < 0)) {
        roots.push(x);
      }
      prevX = x;
      prev = value;
      continue;
    }
    if (Number.isFinite(prev) && Number.isFinite(value) && prev !== 0 && (prev < 0) !== (value < 0)) {
      let lo = prevX;
      let hi = x;
      let flo = prev;
      for (let k = 0; k < 64; k += 1) {
        const mid = (lo + hi) / 2;
        const fm = g(mid);
        if ((flo < 0) === (fm < 0)) { lo = mid; flo = fm; } else { hi = mid; }
      }
      roots.push((lo + hi) / 2);
    }
    prevX = x;
    prev = value;
  }
  return roots;
}

function verifyInteractiveGraph(problem) {
  if (problem.answerKind !== "graphtap" && problem.answerKind !== "graphslope") return null;
  const graph = problem.graph || {};
  const curve = (graph.curves || [])[0];
  const polyline = (graph.polylines || [])[0];
  // 2026-09：折線也可以當曲線（f = 折線；角點、零點、極值都從頂點算）
  const f = curve ? compileCurveExpr(curve.expr) : (Array.isArray(polyline) && polyline.length >= 2 ? (x) => polylineAt(polyline, x) : null);
  if (!f) return { status: "unverified", reason: "互動圖形題沒有可重算的曲線式子" };
  const h = 1e-5;
  const d1 = (x) => (f(x + h) - f(x - h)) / (2 * h);
  const d2 = (x) => (f(x + h) - 2 * f(x) + f(x - h)) / (h * h);
  // 折線題：目標點由頂點與線段直接算，不用數值微分（折線在頂點不可微）
  if (!curve && problem.answerKind === "graphtap") {
    const claimed = String(problem.answer || "").split(",").map(Number).sort((a, b) => a - b);
    let found = [];
    const slopes = [];
    for (let i = 0; i + 1 < polyline.length; i += 1) slopes.push((polyline[i + 1][1] - polyline[i][1]) / (polyline[i + 1][0] - polyline[i][0]));
    if (problem.tapKind === "corner") {
      for (let i = 1; i + 1 < polyline.length; i += 1) if (Math.abs(slopes[i] - slopes[i - 1]) > 1e-9) found.push(polyline[i][0]);
    } else if (problem.tapKind === "zero") {
      found = polylineCrossings(polyline).map((c) => c.x);
      polyline.forEach((pt, i) => { if (pt[1] === 0 && (i === 0 || polyline[i - 1][1] !== 0) && !found.some((x) => Math.abs(x - pt[0]) < 1e-9)) found.push(pt[0]); });
    } else if (problem.tapKind === "extremum" || problem.tapKind === "critical") {
      for (let i = 1; i + 1 < polyline.length; i += 1) if (slopes[i] * slopes[i - 1] < 0) found.push(polyline[i][0]);
    } else if (problem.tapKind === "fmax" || problem.tapKind === "fmin") {
      // 圖是 f′：f 的極大在 f′ 由正轉負的零點，極小在由負轉正
      found = polylineCrossings(polyline).filter((c) => c.direction === (problem.tapKind === "fmin" ? 1 : -1)).map((c) => c.x);
    } else if (problem.tapKind === "finflection") {
      // 圖是 f′：f 的反曲點在 f′ 的極值（折線的斜率變號頂點）
      for (let i = 1; i + 1 < polyline.length; i += 1) if (slopes[i] * slopes[i - 1] < 0) found.push(polyline[i][0]);
    } else {
      return { status: "unverified", reason: "折線的 graphtap 只支援 corner / zero / extremum / fmax / fmin / finflection" };
    }
    found.sort((a, b) => a - b);
    if (found.length !== claimed.length || found.some((x, i) => Math.abs(x - claimed[i]) > 5e-3)) {
      return { status: "mismatch", method: "graph-tap", detail: "題目宣稱 [" + claimed.join(", ") + "]，折線獨立算出 [" + found.map((x) => x.toFixed(3)).join(", ") + "]" };
    }
    return { status: "ok", method: "graph-tap", detail: claimed.length + " 個位置全部與折線的 " + problem.tapKind + " 重合" };
  }

  if (problem.answerKind === "graphslope") {
    const x0 = Number(problem.pivot && problem.pivot.x);
    if (!Number.isFinite(x0)) return { status: "error", reason: "graphslope 沒有 pivot.x" };
    const expected = d1(x0);
    const claimed = Number(problem.answer);
    if (!Number.isFinite(claimed)) return { status: "error", reason: `graphslope 答案不是數：${problem.answer}` };
    if (Math.abs(expected - claimed) <= Math.max(1e-3, Math.abs(expected) * 2e-3)) {
      return { status: "ok", method: "graph-slope", detail: `f'(${x0}) 數值重算 ${expected.toFixed(6)} ≈ ${claimed}` };
    }
    return { status: "mismatch", method: "graph-slope", detail: `答案 ${claimed}，f'(${x0}) 獨立算出來是 ${expected.toFixed(6)}` };
  }

  // graphtap：tapKind 指定重算的是哪一種點。
  //   extremum / critical → f′ 的變號零點；inflection → f″ 的變號零點；
  //   zero → f 本身的變號零點；fmax / fmin → 圖是 f′，f 的極大／極小是 f′ 由正轉負／由負轉正的零點；
  //   finflection → 圖是 f′，f 的反曲點是 f′ 的極值（f′ 的導數變號）
  const kind = problem.tapKind;
  const g = kind === "inflection" ? d2 : (kind === "zero" || kind === "fmax" || kind === "fmin") ? f : d1;
  const domain = Array.isArray(curve.domain) && curve.domain.length === 2
    ? curve.domain.map(Number)
    : (graph.window || []).slice(0, 2).map(Number);
  if (domain.length !== 2 || !(domain[1] > domain[0])) {
    return { status: "error", reason: "graphtap 沒有可用的掃描區間" };
  }
  let found = scanSignRoots(g, domain[0], domain[1]).sort((a, b) => a - b);
  if (kind === "fmax" || kind === "fmin") {
    // 方向：由正轉負（極大）或由負轉正（極小）
    const want = kind === "fmin" ? 1 : -1;
    found = found.filter((x) => Math.sign(f(x + 1e-3) - f(x - 1e-3)) === want);
  }
  const claimed = String(problem.answer || "").split(",").map(Number).sort((a, b) => a - b);
  if (claimed.some((value) => !Number.isFinite(value))) {
    return { status: "error", reason: `graphtap 答案解讀不了：${problem.answer}` };
  }
  if (found.length !== claimed.length) {
    return {
      status: "mismatch",
      method: "graph-tap",
      detail: `題目宣稱 ${claimed.length} 個位置，獨立重算找到 ${found.length} 個：[${found.map((r) => r.toFixed(4)).join(", ")}]`
    };
  }
  for (let i = 0; i < found.length; i += 1) {
    if (Math.abs(found[i] - claimed[i]) > 5e-3) {
      return {
        status: "mismatch",
        method: "graph-tap",
        detail: `第 ${i + 1} 個位置：答案 ${claimed[i]}，獨立算出來是 ${found[i].toFixed(4)}`
      };
    }
  }
  return { status: "ok", method: "graph-tap", detail: claimed.length + " 個位置全部與獨立重算的 " + kind + " 重合" };
}

// 選圖題的關係：圖上畫的是 f，選項是 f′（derivative）或 F（antiderivative）的候選——正解要跟數值微分對得上
// 作圖題：答案就是 f 本身，能獨立驗的是「題幹寫的 f 跟判分用的 sketch.expr 是同一個函數」
// （題幹是 LaTeX、expr 是 JS，兩邊各自打，打錯一邊使用者畫對也會被判錯），
// 以及「畫得出來」：每一段 pieces 上 f 有定義，而且大半落在窗內。
function verifySketch(problem) {
  if (problem.answerKind !== "sketch") return null;
  const spec = problem.sketch || {};
  const f = compileCurveExpr(spec.expr);
  if (!f) return { status: "error", reason: "sketch.expr 編譯不了" };
  const m = /f\(x\)\s*=\s*([^]*?)\s*(?:\\text\{|\\quad|$)/.exec(String(problem.prompt || ""));
  if (!m) return { status: "unverified", reason: "題幹裡讀不到 f(x)=…" };
  let g;
  try {
    g = latex.compile(m[1], ["x"]);
  } catch (error) {
    return { status: "unverified", reason: "題幹的 f 編譯不了：" + error.message };
  }
  const pieces = Array.isArray(spec.pieces) && spec.pieces.length ? spec.pieces : [(problem.graph.window || []).slice(0, 2)];
  const [, , ymin, ymax] = (problem.graph && problem.graph.window || [-5, 5, -5, 5]).map(Number);
  let checked = 0;
  let inside = 0;
  for (const [a, b] of pieces) {
    for (let i = 1; i < 24; i += 1) {
      const x = a + ((b - a) * i) / 24;
      const ye = f(x);
      const yp = g(x);
      if (!Number.isFinite(ye) || !Number.isFinite(yp)) return { status: "mismatch", method: "sketch", detail: "x = " + x.toFixed(3) + " 上 f 沒有定義，卻在要畫的區段裡" };
      if (Math.abs(ye - yp) > 1e-6 * (1 + Math.abs(ye))) {
        return { status: "mismatch", method: "sketch", detail: "x = " + x.toFixed(3) + "：題幹的 f 是 " + yp.toFixed(5) + "，sketch.expr 算出 " + ye.toFixed(5) };
      }
      checked += 1;
      if (ye >= ymin && ye <= ymax) inside += 1;
    }
  }
  if (inside < checked * 0.6) return { status: "mismatch", method: "sketch", detail: "要畫的區段有 " + Math.round((1 - inside / checked) * 100) + "% 落在窗外，畫不出來" };
  return { status: "ok", method: "sketch", detail: "題幹的 f 與 sketch.expr 在 " + checked + " 個取樣點上一致，" + Math.round((inside / checked) * 100) + "% 在窗內" };
}

function verifyGraphRelation(problem) {
  if (problem.answerKind !== "graph" || !problem.graphRelation) return null;
  const shown = problem.graph && (problem.graph.curves || [])[0];
  const f = shown ? compileCurveExpr(shown.expr) : null;
  const answer = compileCurveExpr(problem.answer);
  if (!f || !answer) return { status: "unverified", reason: "graphRelation 需要 graph.curves[0].expr 與可編譯的 answer" };
  const [xmin, xmax] = (problem.graphWindow || problem.graph.window || [-3, 3]).map(Number);
  const h = 1e-5;
  let checked = 0;
  for (let i = 1; i < 40; i += 1) {
    const x = xmin + ((xmax - xmin) * i) / 40;
    let expected; let actual;
    if (problem.graphRelation === "derivative") { expected = (f(x + h) - f(x - h)) / (2 * h); actual = answer(x); }
    else if (problem.graphRelation === "antiderivative") { expected = f(x); actual = (answer(x + h) - answer(x - h)) / (2 * h); }
    else return { status: "error", reason: "graphRelation 只認 derivative / antiderivative" };
    if (!Number.isFinite(expected) || !Number.isFinite(actual)) continue;
    checked += 1;
    if (Math.abs(expected - actual) > 1e-4 * (1 + Math.abs(expected))) {
      return { status: "mismatch", method: "graph-relation", detail: "x = " + x.toFixed(3) + "：圖的 " + problem.graphRelation + " 應該是 " + expected.toFixed(5) + "，正解選項給 " + actual.toFixed(5) };
    }
  }
  if (checked < 10) return { status: "unverified", reason: "可比對的取樣點太少" };
  return { status: "ok", method: "graph-relation", detail: "正解選項與圖上曲線的 " + problem.graphRelation + " 在 " + checked + " 個取樣點上一致" };
}

function recognizeGraphReading(problem) {
  const graph = problem.graph;
  if (!graph || problem.answerKind !== "numeric") return null;
  const prompt = String(problem.prompt || "");
  const pts = graph.polylines && graph.polylines[0];

  // 切線斜率：虛線過兩點，f'(a) = 兩點斜率
  if (/切線/.test(prompt) && /f'\(/.test(prompt) && graph.dashed && graph.dashed[0] && graph.dashed[0].length >= 2) {
    const line = graph.dashed[0];
    const [x0, y0] = line[0];
    const [x1, y1] = line[line.length - 1];
    return (compileAnswer) => compareNumbers("graph-reading", compileAnswer([])(), (y1 - y0) / (x1 - x0), 1e-9);
  }

  // 梯形法（n=k）估 ∫₀¹ expr dx
  const trapezoid = prompt.match(/梯形法（\}n=(\d+)\\text\{）估計 \}\\int_0\^1 ?(.+?)\\,dx$/);
  if (trapezoid) {
    return (compileAnswer) => {
      const n = Number(trapezoid[1]);
      const f = latex.compile(trapezoid[2], ["x"]);
      const h = 1 / n;
      let sum = (f(0) + f(1)) / 2;
      for (let i = 1; i < n; i += 1) sum += f(i * h);
      return compareNumbers("graph-reading", compileAnswer([])(), sum * h, 1e-9);
    };
  }

  // 圖為 f′：f 的極小值位置 = f′ 由負轉正的零點；極大值 = 由正轉負
  if (/圖為 \}f'/.test(prompt) && pts) {
    const wantMin = /極小值位置/.test(prompt);
    const wantMax = /極大值位置/.test(prompt);
    if (wantMin || wantMax) {
      return (compileAnswer) => {
        const hits = polylineCrossings(pts).filter((c) => c.direction === (wantMin ? 1 : -1));
        if (hits.length !== 1) return { status: "unverified", reason: `f′ 的變號零點有 ${hits.length} 個` };
        return compareNumbers("graph-reading", compileAnswer([])(), hits[0].x, 1e-9);
      };
    }
  }

  // g(x)=∫₀ˣ f 系列
  if (/g\(x\)=\\int_0\^x f/.test(prompt) && pts) {
    const gAt = prompt.match(/g\((\d+(?:\.\d+)?)\)=\?/);
    if (gAt) {
      return (compileAnswer) => compareNumbers("graph-reading", compileAnswer([])(),
        polylineIntegral(pts, 0, Number(gAt[1]), false), 1e-9);
    }
    const gPrime = prompt.match(/g'\((\d+(?:\.\d+)?)\)=\?/);
    if (gPrime) {
      return (compileAnswer) => compareNumbers("graph-reading", compileAnswer([])(),
        polylineAt(pts, Number(gPrime[1])), 1e-9);
    }
    if (/反曲點/.test(prompt)) {
      // g″=f′ 在折線頂點跳變；反曲點 = f 的斜率變號的頂點
      return (compileAnswer) => {
        const hits = [];
        for (let i = 1; i + 1 < pts.length; i += 1) {
          const before = (pts[i][1] - pts[i - 1][1]) / (pts[i][0] - pts[i - 1][0]);
          const after = (pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]);
          if (before * after < 0) hits.push(pts[i][0]);
        }
        if (hits.length !== 1) return { status: "unverified", reason: `斜率變號的頂點有 ${hits.length} 個` };
        return compareNumbers("graph-reading", compileAnswer([])(), hits[0], 1e-9);
      };
    }
    if (/最大值/.test(prompt)) {
      // g 是分段二次：極值只會出現在 f 的零交叉與端點
      return (compileAnswer) => {
        const candidates = [pts[0][0], pts[pts.length - 1][0], ...polylineCrossings(pts).map((c) => c.x)];
        const best = Math.max(...candidates.map((x) => polylineIntegral(pts, pts[0][0], x, false)));
        return compareNumbers("graph-reading", compileAnswer([])(), best, 1e-9);
      };
    }
  }

  // 速度圖：位移 = ∫v、總路程 = ∫|v|
  if (/速度圖/.test(prompt) && pts) {
    const range = prompt.match(/(\d+)\\le t\\le (\d+)/);
    const from = range ? Number(range[1]) : pts[0][0];
    const to = range ? Number(range[2]) : pts[pts.length - 1][0];
    const absolute = /總路程/.test(prompt);
    if (absolute || /位移/.test(prompt)) {
      return (compileAnswer) => compareNumbers("graph-reading", compileAnswer([])(),
        polylineIntegral(pts, from, to, absolute), 1e-9);
    }
  }

  // ∫₀^B f(x)dx / ∫₀^B |f(x)|dx
  const areaForm = prompt.match(/\\int_0\^(\d+) ?(\|)?f\(x\)\|?\\,dx=\?/);
  if (areaForm && pts) {
    return (compileAnswer) => compareNumbers("graph-reading", compileAnswer([])(),
      polylineIntegral(pts, 0, Number(areaForm[1]), Boolean(areaForm[2])), 1e-9);
  }

  // 不可微分的點有幾個：內部頂點的左右斜率不同
  if (/不可微分的點有幾個/.test(prompt) && pts) {
    return (compileAnswer) => {
      let count = 0;
      for (let i = 1; i + 1 < pts.length; i += 1) {
        const before = (pts[i][1] - pts[i - 1][1]) / (pts[i][0] - pts[i - 1][0]);
        const after = (pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]);
        if (Math.abs(before - after) > 1e-12) count += 1;
      }
      return compareNumbers("graph-reading", compileAnswer([])(), count, 1e-9);
    };
  }

  // 左極限 lim_{x→A⁻} f：第一條折線段在 A 的值
  const leftLimit = prompt.match(/\\lim_\{x\\to (\d+(?:\.\d+)?)\^-\}f/);
  if (leftLimit && pts) {
    return (compileAnswer) => compareNumbers("graph-reading", compileAnswer([])(),
      polylineAt(pts, Number(leftLimit[1])), 1e-9);
  }

  return null;
}

// ODE 題幹：把 y''/y'/y 換成佔位變數編殘差，答案代回去驗。
function verifyOdePrompt(problem, equationTex, conditionsTex, compileAnswer) {
  const equation = equationTex.replace(/\\ /g, " ").trim().replace(/,$/, "");
  const sides = splitTopLevel(equation, "=");
  if (sides.length !== 2) return { status: "unsupported", reason: "ODE 等式切不開：" + equation };
  const placeholder = (tex) => tex
    .split("y''").join("Q")
    .split("y'").join("P")
    .split("y").join("(W)");
  const residualTex = `(${placeholder(sides[0])})-(${placeholder(sides[1])})`;
  const residual = latex.compile(residualTex.split("Q").join("(Q)").split("P").join("(P)"), ["x", "W", "P", "Q"]);
  const conditions = [...conditionsTex.matchAll(/y('?)\(0\)=([^,.]+)/g)]
    .map((m) => ({ order: m[1] ? 1 : 0, value: evaluateBound(m[2]) }));
  const answerFn = compileAnswer(["x"]);
  let checked = 0;
  for (let i = 0; i <= 8; i += 1) {
    const x = 0.15 + (1.2 * i) / 8;
    const y = answerFn(x);
    const d1 = numeric.derivative(answerFn, x).value;
    const h = 1e-3;
    const d2 = (answerFn(x + h) - 2 * y + answerFn(x - h)) / (h * h);
    if (![y, d1, d2].every(Number.isFinite)) continue;
    const r = residual(x, y, d1, d2);
    if (!Number.isFinite(r)) continue;
    if (Math.abs(r) > 5e-3 * Math.max(1, Math.abs(y), Math.abs(d1))) {
      return { status: "mismatch", method: "ode-residual", detail: `x=${x.toFixed(3)} 處殘差 ${r.toExponential(2)}` };
    }
    checked += 1;
  }
  if (checked < 4) return { status: "unverified", reason: "取樣點不足" };
  for (const condition of conditions) {
    const got = condition.order === 0 ? answerFn(0) : numeric.derivative(answerFn, 0).value;
    if (Math.abs(got - condition.value) > 1e-5 * Math.max(1, Math.abs(condition.value))) {
      return { status: "mismatch", method: "ode-residual", detail: `初始條件 y${condition.order ? "'" : ""}(0) 應為 ${condition.value}，答案給 ${format(got)}` };
    }
  }
  return { status: "ok", method: "ode-residual", detail: `${checked} 個點滿足方程＋${conditions.length} 個初始條件` };
}

function verifyProblem(problem, options = {}) {
  const normalize = options.normalizeAnswer || ((value) => String(value));

  const compileAnswer = (vars) => {
    const js = normalize(problem.answer);
    if (!js) throw new Error(`答案 "${problem.answer}" 判分器解讀不了`);
    return latex.compileJs(js, vars);
  };

  const structure = topLevelOperator(problem.prompt);

  // set / interval 兩種答案不是單一數值，比對方式完全不同（集合要比「找齊了沒有」，
  // 區間還要比端點的開閉）。交給專門的驗算器。
  if (setInterval.supports(problem)) {
    return setInterval.verify(problem, { normalizeAnswer: normalize });
  }

  // 互動圖形題（graphtap / graphslope）：答案是座標或斜率，
  // 但曲線式子就在題目資料裡 —— 極值、反曲點、切線斜率全部可以
  // 從式子獨立重算。互動不是不驗算的藉口。
  const interactive = verifyInteractiveGraph(problem);
  if (interactive) return interactive;
  const relation = verifyGraphRelation(problem);
  if (relation) return relation;
  const sketch = verifySketch(problem);
  if (sketch) return sketch;

  // 明確寫在題目上的 verify 欄位優先於自動推導
  if (problem.verify) return runExplicit(problem, compileAnswer);

  // 幾類「\\text 開頭」的題幹有固定句型，逐句型辨識。
  // 每一條路徑都跟解答無關：收斂半徑用掃描收斂邊緣、係數用 Chebyshev
  // 插值、Hessian 用數值二階偏導 —— 共同前提只有「有沒有看懂題幹」。
  const round2 = recognizeRound2(problem);
  if (round2) {
    try {
      return round2(compileAnswer);
    } catch (error) {
      return { status: "error", reason: error.message };
    }
  }

  const textForm = recognizeTextForm(problem.prompt);
  if (textForm) {
    try {
      return textForm(problem, compileAnswer);
    } catch (error) {
      return { status: "error", reason: error.message };
    }
  }

  const round3 = recognizeRound3(problem);
  if (round3) {
    try {
      return round3(compileAnswer);
    } catch (error) {
      return { status: "error", reason: error.message };
    }
  }

  const round4 = recognizeRound4(problem);
  if (round4) {
    try {
      return round4(compileAnswer);
    } catch (error) {
      return { status: "error", reason: error.message };
    }
  }

  const round5 = recognizeRound5(problem);
  if (round5) {
    try {
      return round5(compileAnswer);
    } catch (error) {
      return { status: "error", reason: error.message };
    }
  }

  const graphReading = recognizeGraphReading(problem);
  if (graphReading) {
    try {
      return graphReading(compileAnswer);
    } catch (error) {
      return { status: "error", reason: error.message };
    }
  }

  // 「H_n=….\ \text{Find }Σ…」型：前面是記號定義，後面才是題目。
  // 抽出 Find 後面的級數重新解析（H_n 的代入 verifySeries 自己會處理）。
  if (!structure) {
    const find = String(problem.prompt || "").match(/\\text\{Find \}(\\sum.+)$/);
    if (find) {
      const sub = topLevelOperator(find[1]);
      if (sub && (sub.op === "series" || sub.op === "product")) {
        try {
          return verifySeries(problem, sub, compileAnswer);
        } catch (error) {
          return { status: "error", reason: error.message };
        }
      }
    }
  }

  // 說明文字裡「求 }∫…」的尾巴（長題包）：前面是解法提示，
  // 最後那條積分才是題目。整句解析不了時，抽出尾巴的積分再試一次。
  if (!structure) {
    const seek = String(problem.prompt || "").match(/求 \}(.+)$/);
    if (seek) {
      const candidate = seek[1].replace(/\\!/g, "").trim();
      const sub = topLevelOperator(candidate);
      if (sub && sub.op === "definite-integral") {
        try {
          return verifyDefiniteIntegral(problem, sub, compileAnswer);
        } catch (error) {
          return { status: "error", reason: error.message };
        }
      }
      const iterated = recognizeRound2({ ...problem, prompt: candidate });
      if (iterated) {
        try {
          return iterated(compileAnswer);
        } catch (error) {
          return { status: "error", reason: error.message };
        }
      }
    }
  }

  // 「Use which technique?」「Main trap?」類：答案是解題手法，數值上無從驗起。
  // 早退成誠實的 unsupported —— 不然會在 compileAnswer 炸成 error，
  // 看報告的人分不清是「驗不了」還是「引擎壞了」。
  // 收斂/發散類的 text 主張不走這條 —— series/limit 的驗算器自己會比對。
  if (problem.answerKind === "text") {
    const says = String(problem.canonical || (problem.answers || [])[0] || "");
    if (!isNumericClaim(says)) {
      return { status: "unsupported", reason: `答案「${says}」是解題手法而非數值主張` };
    }
  }

  // 多變數極限 lim_{(x,y)→(0,0)}：沿多條路徑取樣（尾巴的 \text 註解先剝掉）。
  const mv = stripTrailingText(String(problem.prompt || "")).body.match(/^\\lim_\{\(x,y\)\\to\(0,0\)\}(.+)$/);
  if (mv) {
    try {
      return verifyMultivarLimit(problem, mv[1], compileAnswer);
    } catch (error) {
      return { status: "error", reason: error.message };
    }
  }

  if (!structure) return { status: "unsupported", reason: "題幹不是可自動辨識的形式" };
  if (structure.op === "multiple-integral") {
    return { status: "unsupported", reason: "重積分需要手寫 verify" };
  }

  switch (structure.op) {
    case "antiderivative":
      return verifyAntiderivative(problem, structure, compileAnswer);
    case "derivative":
    case "partial":
      return verifyDerivative(problem, structure, compileAnswer);
    case "definite-integral":
      return verifyDefiniteIntegral(problem, structure, compileAnswer);
    case "limit":
      return verifyLimit(problem, structure, compileAnswer);
    case "series":
    case "product":
      return verifySeries(problem, structure, compileAnswer);
    default:
      return { status: "unsupported", reason: `還沒支援的形式 ${structure.op}` };
  }
}

// ∫f dx = F  ⟹  F′ = f。完全不必解積分。
function verifyAntiderivative(problem, structure, compileAnswer) {
  if (problem.answerKind !== "antiderivative" && problem.answerKind !== "expression") {
    return { status: "unsupported", reason: "不定積分但答案不是函數" };
  }
  const variable = problem.variable || structure.variable;
  const integrand = latex.compile(structure.body, [variable]);
  const antiderivative = compileAnswer([variable]);
  const result = compareFunctions(
    integrand,
    (x) => numeric.derivative(antiderivative, x),
    { tolerance: 1e-5, domain: structure.domain }
  );
  return report("antiderivative", result, `d/d${variable}(答案) 應該等於被積函數`);
}

// d/dx f = g ⟹ g = f′
function verifyDerivative(problem, structure, compileAnswer) {
  const variable = structure.variable;
  const target = latex.compile(structure.body, unionVars(structure.body, problem, variable));

  if (structure.at !== null) {
    // 在某一點求值 → 答案是一個數
    const at = evaluateBound(structure.at);

    // x=0 的高階導數：走有理泰勒級數，精確算 n!·aₙ。
    // 數值微分在 n≥5 就淹死在捨入誤差裡，d^20/dx^20 這種只有這條路。
    if (at === 0 && structure.op === "derivative") {
      let js = null;
      try { js = latex.toJs(structure.body.replace(/\\left|\\right/g, "")); } catch (_error) { js = null; }
      if (js && latex.freeVariables(js).every((name) => name === variable)) {
        const rational = taylor.derivativeAtZero(
          variable === "x" ? js : js.replace(new RegExp(`\\b${variable}\\b`, "g"), "x"),
          structure.order
        );
        if (rational) {
          const exact = taylor.parseExactAnswer(problem.answer);
          if (exact) {
            if (taylor.fEq(exact, rational.exact)) {
              return { status: "ok", method: "taylor-derivative", detail: `${problem.answer} = ${structure.order}!·a_${structure.order}（有理級數，精確比對）` };
            }
            return {
              status: "mismatch",
              method: "taylor-derivative",
              detail: `答案 ${problem.answer}，有理級數精確算出 ${rational.exact.n}${rational.exact.d === 1n ? "" : "/" + rational.exact.d}`,
              actual: taylor.fToNumber(exact),
              expected: rational.value,
              ratio: rational.value === 0 ? null : taylor.fToNumber(exact) / rational.value
            };
          }
          return compareNumbers("taylor-derivative", compileAnswer([])(), rational.value, 1e-9);
        }
      }
      if (structure.order > 4) {
        return { status: "unverified", reason: `${structure.order} 階導數：級數展開不了、數值微分也到不了這個階` };
      }
    }
    if (structure.order > 4) {
      return { status: "unverified", reason: `${structure.order} 階導數在 x≠0：目前只有 x=0 的有理級數路徑` };
    }

    const expected = numeric.derivative(
      (x) => target(...substitute(target.vars, variable, x)),
      at,
      { order: structure.order }
    );
    const actual = compileAnswer([])();
    return compareNumbers("derivative-at-point", actual, expected.value, structure.order > 1 ? 1e-4 : 1e-6);
  }

  const answerVars = target.vars;
  const answer = compileAnswer(answerVars);
  const index = answerVars.indexOf(variable);
  if (index < 0) return { status: "unsupported", reason: `題幹裡找不到變數 ${variable}` };

  // 多變數時把其他變數釘在固定值上，只掃描被微分的那一個
  const frozen = answerVars.map((name, i) => (i === index ? null : 0.7311 + i * 0.4127));
  const withValue = (x) => frozen.map((value, i) => (i === index ? x : value));
  const result = compareFunctions(
    (x) => answer(...withValue(x)),
    (x) => numeric.derivative((t) => target(...withValue(t)), x, { order: structure.order }),
    { tolerance: structure.order > 1 ? 1e-3 : 1e-5, domain: structure.domain }
  );
  return report(structure.op, result, `答案應該等於 ${structure.order > 1 ? structure.order + " 階" : ""}導數`);
}

function verifyDefiniteIntegral(problem, structure, compileAnswer) {
  const from = evaluateBound(structure.from);
  const to = evaluateBound(structure.to);
  if (from === null || to === null) return { status: "unsupported", reason: "積分界限讀不出來" };

  const variable = structure.variable;
  const integrand = latex.compile(structure.body, unionVars(structure.body, problem, variable));
  const index = integrand.vars.indexOf(variable);
  if (index < 0) return { status: "unsupported", reason: `被積函數裡沒有 ${variable}` };

  if (integrand.vars.length === 1) {
    const computed = numeric.integrate(integrand, from, to);
    if (!Number.isFinite(computed.value)) {
      return { status: "unverified", reason: computed.reason || "數值積分沒有收斂" };
    }
    const actual = compileAnswer([])();
    return compareNumbers("definite-integral", actual, computed.value, toleranceFor(computed, 1e-5));
  }

  // 含參數的積分：答案是參數的函數，掃幾個參數值
  const parameterIndex = integrand.vars.findIndex((name) => name !== variable);
  const answer = compileAnswer([integrand.vars[parameterIndex]]);
  const result = compareFunctions(
    answer,
    (p) => numeric.integrate((x) => {
      const args = integrand.vars.map((_, i) => (i === index ? x : p));
      return integrand(...args);
    }, from, to).value,
    { tolerance: 1e-4, points: [0.7311, 1.3129, 2.1069, 0.4523, 1.6180] }
  );
  return report("parameter-integral", result, "答案應該等於含參數積分的值");
}

// 數列極限：在 n、2n、4n… 取值再外插。
//
// numeric.limit 對這一類一律回報「不同取樣深度的外插不一致」，而那不是它的
// 錯 —— 它是為連續函數的 h→0 設計的，取樣點會落在整數之間，而 Σ_{k=1}^{n}
// 這種東西在 n = 1370.4 上根本沒有定義。數列要用數列的取樣方式。
//
// 收斂階不能寫死。誤差是 C/n 的（黎曼和）、C/√n 的（Stolz 型平均，因為
// Σ1/√k = 2√n + ζ(1/2) + …）、還是 C·log n/n 的（Stirling 那類），事前並不
// 知道；寫死成 1/n 的 Richardson 只對第一種準（實測 Stolz 型會差到 1.6e-3）。
//
// 所以用 Aitken Δ²：它不需要知道階數。對 f(n) = L + C·n^{-p}，在 n、2n、4n
// 上的相鄰差比恆為 2^{-p}，跟 p 是多少無關 —— 正好是 Aitken 的前提。
function extrapolateSequence(f, options) {
  const settings = options || {};
  const start = Math.max(2, Math.round(settings.n0 || 500));
  const levels = settings.levels || 7;

  const values = [];
  for (let k = 0; k < levels; k += 1) {
    let value;
    try {
      value = f(start * Math.pow(2, k));
    } catch (error) {
      break;
    }
    // 這一層算不出來（階乘溢位、log 吃到 0）就用已經拿到的層數收工
    if (!Number.isFinite(value)) break;
    values.push(value);
  }
  if (values.length < 3) {
    return { value: Number.NaN, reason: "數列取樣點不足三個，外插不了（多半是溢位）" };
  }

  // 取樣值的跳動必須越取越小。中途忽然放大，代表這串不是在收斂，
  // 而是計算本身在某個 n 之後壞掉了。
  //
  // 最陰險的例子是 n/(n!)^{1/n}：n! 在 n≈170 溢位成 Infinity，
  // Infinity^{1/n} 還是 Infinity，n/Infinity = **0** —— 溢位在中途變回一個
  // 有限數，取樣值於是長成 [2.5, 2.6, 2.68, 0, 0]。相鄰項檢查過（0 跟 0 很像）、
  // 兩個尺度也一致（都是 0），只有「跳動突然放大 30 倍」這件事會露餡。
  const steps = [];
  for (let i = 1; i < values.length; i += 1) {
    steps.push(Math.abs(values[i] - values[i - 1]));
  }
  for (let i = 1; i < steps.length; i += 1) {
    const before = Math.max(...steps.slice(0, i));
    if (steps[i] > 10 * before && steps[i] > 1e-12) {
      return {
        value: Number.NaN,
        breakdown: true,
        reason: `取樣值的跳動在中途放大了（${before.toExponential(2)} → ${steps[i].toExponential(2)}），不是收斂`
      };
    }
  }

  // 取樣值是真的，還是浮點雜訊？
  //
  // n·sin(2πe·n!) 是活生生的例子：它的極限確實是 2π，但 e·n! 在 n≈20 就
  // 超過 2^53，小數部分整個被浮點吃掉，sin 收到的是雜訊。Aitken 不知道這件事，
  // 照樣把雜訊外插成一個看起來很穩的 53.06 —— 然後去指控一個正確的答案。
  //
  // 分辨的方法很便宜：收斂數列的相鄰項一定很接近（差是 O(1/n) 或更小），
  // 雜訊的相鄰項則毫無關係。在最大的取樣點上比 f(n) 與 f(n+1) 就夠了。
  const largest = start * Math.pow(2, values.length - 1);
  let neighbour;
  try {
    neighbour = f(largest + 1);
  } catch (error) {
    neighbour = Number.NaN;
  }
  const tail = values[values.length - 1];
  // 門檻是 1e-2 不是 1e-3：sin(n)/n 這種**震盪但收斂**的數列，相鄰項本來
  // 就差 2/n（n=640 時是 3e-3），那是震盪不是雜訊。而真正的浮點雜訊
  // （n·sin(2πe·n!)）相鄰項差的是好幾倍，1e-2 一樣擋得住。
  if (!Number.isFinite(neighbour) ||
      Math.abs(neighbour - tail) > 1e-2 * Math.max(1, Math.abs(tail))) {
    return {
      value: Number.NaN,
      breakdown: true,
      reason: `相鄰項 f(${largest}) 與 f(${largest + 1}) 差太多，取樣值不可信（多半是浮點失去精度）`
    };
  }

  let row = values;
  while (row.length >= 3) {
    const next = [];
    for (let i = 0; i + 2 < row.length; i += 1) {
      const first = row[i + 1] - row[i];
      const second = row[i + 2] - row[i + 1];
      const denominator = second - first;
      // 差已經小到是浮點雜訊，再外插只會放大它 —— 停在原值
      if (Math.abs(denominator) < 1e-14 * Math.max(1, Math.abs(row[i + 2]))) {
        next.push(row[i + 2]);
      } else {
        next.push(row[i + 2] - (second * second) / denominator);
      }
    }
    const moved = Math.abs(next[next.length - 1] - row[row.length - 1]);
    const scale = Math.max(1e-9, Math.abs(row[row.length - 1]));
    // 外插反而跳很遠 = 這串根本不像在收斂。回報 NaN 讓上層說「驗不了」，
    // 不要硬吐一個數字出去 —— 安靜地給錯答案比驗不了糟得多。
    if (moved / scale > 0.5) {
      return { value: Number.NaN, breakdown: true, reason: "數列外插不穩定，看不出收斂" };
    }
    row = next;
  }
  // 外插只該把最後一步的殘差補完，不該把答案帶到取樣值以外很遠的地方。
  //
  // sin(n)/n 是逼出這道檢查的例子：它確實收斂到 0，但取樣值是 ±1/n 的震盪，
  // 相鄰差比毫無規律 —— Aitken 在這種資料上吐出的 −0.00117 純屬巧合，
  // 而且比最後一步大了一個量級。真正在收斂的數列不會這樣：
  // 誤差 C/n 的外插只跨過 1 倍最後一步，C/√n 的跨過約 2.4 倍。
  const extrapolated = row[row.length - 1];
  const lastSample = values[values.length - 1];
  const lastStep = Math.abs(lastSample - values[values.length - 2]);
  const allowance = 5 * lastStep + 1e-9 * Math.max(1, Math.abs(lastSample));
  if (Math.abs(extrapolated - lastSample) > allowance) {
    return {
      value: Number.NaN,
      breakdown: true,
      reason: `外插結果 ${extrapolated} 離最後一個取樣值 ${lastSample} 太遠（超過最後一步的 5 倍），不可信`
    };
  }

  return { value: extrapolated, reason: "" };
}

// 同一個數列，用兩個差很多的取樣尺度各外插一次，答案必須一致。
//
// 這道檢查是被兩個實際的假警報逼出來的，兩個都是**外插器很有自信地算錯**：
//
//   H_n/log n → 1，但誤差是 γ/log n。n=32000 時 log n 才 10.4，
//   誤差還有 5%，而且 log(2^k·n) = log n + k·log2 是線性成長不是等比，
//   Aitken 的前提不成立。它照樣吐出一個很穩的 1.0043，去指控正確答案 1。
//
//   n/(n!)^{1/n} → e，但 fact(500) 溢位成 Infinity，Infinity^{1/500} 還是
//   Infinity，n/Infinity = 0 —— 溢位沒有變成 NaN，變成一個看起來很正常的 0，
//   連相鄰項檢查都騙得過（0 跟 0 確實很像）。
//
// 小尺度那把梯子在這兩種情況下都會給出不一樣的答案：前者因為誤差項還很大，
// 後者因為 640! 也溢位但 40! 不會。兩把不一致就是「驗不了」，不是「不符」。
// 夾擠的數值版：被夾住的振盪（x²cos(5/x)、x⌊3/x⌋、(sin x³+2)/√x）外插不了，
// 但「每一圈的擺幅趨近 0、圈與圈的中心一致」就是極限存在的證據。
// 逼近方式：無窮遠用幾何級數放大，有限點用幾何級數縮小；每圈取 240 個取樣點。
function squeezeLimit(f, target, dir) {
  const rings = [];
  for (let ring = 0; ring < 6; ring += 1) {
    const values = [];
    for (let i = 0; i < 240; i += 1) {
      const t = (i + 0.5) / 240;
      let x;
      if (!Number.isFinite(target)) {
        // 無窮遠要跑得夠遠：(sin x³+2)/√x 這種 1/√x 階的收斂，x=10⁸ 時還有 10⁻⁴
        const base = 1e4 * Math.pow(100, ring);
        x = (target > 0 ? 1 : -1) * base * (1 + 9 * t);
      } else {
        const step = Math.pow(10, -(ring + 3));
        const offset = step * (1 + 9 * t);
        x = dir === "-" ? target - offset : target + offset;
        if (!dir && i % 2 === 1) x = target - offset;
      }
      const y = f(x);
      if (Number.isFinite(y)) values.push(y);
    }
    if (values.length < 200) return NaN;
    const min = Math.min(...values);
    const max = Math.max(...values);
    rings.push({ min, max, mid: (min + max) / 2 });
  }
  const last = rings[rings.length - 1];
  const prev = rings[rings.length - 2];
  // 極限是 0 的時候不能用相對誤差（0 的相對誤差沒有意義），一律用 1+|L| 當尺度
  const scale = 1 + Math.abs(last.mid);
  // 擺幅要一圈比一圈小，最後一圈小到可忽略，而且兩圈的中心對得上
  const shrinking = rings.every((ring, i) => i === 0 || ring.max - ring.min <= (rings[i - 1].max - rings[i - 1].min) * 1.05 + 1e-12);
  if (!shrinking) return NaN;
  if (last.max - last.min > 1e-6 * scale) return NaN;
  if (Math.abs(last.mid - prev.mid) > 1e-5 * scale) return NaN;
  return last.mid;
}

function sequenceLimit(f) {
  const coarse = extrapolateSequence(f, { n0: 40, levels: 5 });
  const fine = extrapolateSequence(f, { n0: 500, levels: 7 });

  // 這兩個方向不對稱，不要寫成對稱的：
  //
  // 大尺度失敗、小尺度成功 —— 正當。n!/nⁿ 在 n=500 就是 Infinity/Infinity = NaN，
  // 那是溢位造成的「資料不足」，小尺度算出來的仍然是真的。
  //
  // 小尺度失敗、大尺度成功 —— 不正當。小尺度失敗代表它**偵測到不對勁**
  // （跳動放大、相鄰項對不上、外插不穩），這種時候大尺度的成功多半是假的：
  // n/(n!)^{1/n} 從 n=171 起恆等於 0，大尺度整串都是 0，看起來穩得不得了。
  // 所以這裡不提供反向的退路。
  // 大尺度失敗時，只有「取樣點不足」才退回小尺度 —— 那是溢位造成的資料缺口，
  // 小尺度算出來的仍然是真的。若大尺度是**偵測到不對勁**（breakdown），
  // 退回去等於拿一把更粗的尺子去覆蓋一個已經舉起的紅旗。
  if (!Number.isFinite(fine.value)) return fine.breakdown ? fine : coarse;
  if (!Number.isFinite(coarse.value)) return coarse;

  // 門檻放到 5e-3，是因為粗梯子只取到 n=640，它本身就沒有那個精度。
  // 拿 1e-6 去要求兩把一致，等於用粗梯子的精度上限當正確性標準 ——
  // (1+2/x)^{3x} 的細梯子準到小數第十位，卻會因為粗的差 5e-6 而被判「不可信」。
  // 這裡要抓的是**質**的分歧（1.028 vs 1.004 那種收斂根本沒到位），不是精度差。
  const gap = Math.abs(coarse.value - fine.value);
  const scale = Math.max(1e-9, Math.abs(fine.value));
  if (gap / scale > 5e-3) {
    return {
      value: Number.NaN,
      breakdown: true,
      reason: `兩個取樣尺度外插出不同的值（${coarse.value} vs ${fine.value}），不可信`
    };
  }
  return fine;
}

// 夾擠取樣：不外插，只問「取樣值有沒有收在一起」。
//
// 這是一個刻意比外插弱的檢查，因為它要處理的函數本來就不平滑：
// 階梯函數（x⌊1/x⌋）、震盪（x²sin(1/x)）在任何鄰域裡都沒有可以外插的結構。
// 判準是散布必須**持續縮小**、最後縮到 1e-7 以下 —— 只是「值差不多」不算，
// 因為收斂很慢的函數（1/log(1/x)）在任一段窗口裡看起來也差不多，
// 那種情況要讓它驗不過，不要放行。
function squeezeSample(f, target, side) {
  const toInfinity = !Number.isFinite(target);
  const directions = side === "+" ? [1] : side === "-" ? [-1] : [1, -1];
  const spreads = [];
  let last = null;

  for (let k = 3; k <= 9; k += 1) {
    const step = Math.pow(10, -k) * Math.max(1, Math.abs(target));
    const values = [];
    // 同一個尺度取三個點，才看得出震盪；只取一個點的話，
    // sin(1/x) 這種剛好落在同一相位上會假裝很穩定
    for (const direction of toInfinity ? [1] : directions) {
      for (const scale of [1, 3, 7]) {
        // x→∞ 用的是往外跑的等比階梯，判準完全一樣：散布要縮到零。
        const at = toInfinity ? Math.pow(10, k) * scale : target + direction * step * scale;
        const value = f(at);
        if (!Number.isFinite(value)) return { value: Number.NaN, spread: Number.NaN };
        values.push(value);
      }
    }
    const spread = Math.max(...values) - Math.min(...values);
    spreads.push(spread);
    last = values.reduce((sum, value) => sum + value, 0) / values.length;
  }

  const finalSpread = spreads[spreads.length - 1];

  // 判準只有兩條，而且都不需要「相對於什麼」：
  //
  //   一、散布必須真的在縮（至少 100 倍）。這是趨勢證據，
  //       收斂很慢的函數（1/log(1/x) 七個尺度只縮 4 倍）過不了。
  //   二、最後的散布必須小到足以當一個有意義的誤差棒。
  //
  // 不再拿散布去除以平均值：極限是 0 的時候平均值本身就沒有尺度，
  // x·cos(1/x²) 的取樣值一路縮到 1.2e-8，卻因為「相對於 1e-9 太大」被判不收斂。
  // 散布本來就是這個估計值的不確定度，交給 toleranceFor 去承擔才對 ——
  // 散布大，容差就大，但估計值同樣不確定，錯的答案還是得落在那個範圍內才過得了。
  if (finalSpread > spreads[0] / 100 || finalSpread > 1e-6) {
    return { value: Number.NaN, spread: finalSpread };
  }
  return { value: last, spread: finalSpread };
}

// 「極限不存在」的正面反證：越靠近目標，取樣值的散布**沒有**在縮。
//
// 這是 squeezeSample 的反面。夾擠問「散布有沒有縮到零」，這裡問「有沒有一直不縮」。
// 兩邊都要求看到一個趨勢，而不是看到一次失敗 —— 驗算器算不出來不能當成
// 極限不存在的證據，否則所有難題都可以宣稱自己的答案是 dne。
function divergesByOscillation(f, target, side) {
  const toInfinity = !Number.isFinite(target);
  const directions = side === "+" ? [1] : side === "-" ? [-1] : [1, -1];
  const spreads = [];

  for (let k = 4; k <= 10; k += 1) {
    const values = [];
    // 取樣點刻意用非整數倍率，避免週期函數在每個尺度上都落在同一個相位
    for (const direction of toInfinity ? [1] : directions) {
      for (const scale of [1, 2.3, 4.7, 7.1, 9.3]) {
        const at = toInfinity
          ? Math.pow(10, k) * scale
          : target + direction * Math.pow(10, -k) * scale * Math.max(1, Math.abs(target));
        const value = f(at);
        if (!Number.isFinite(value)) return { diverges: false, detail: "" };
        values.push(value);
      }
    }
    spreads.push(Math.max(...values) - Math.min(...values));
  }

  // 每一個尺度上散布都還在，而且最後一個尺度沒有比第一個小多少 → 不收斂
  const floor = Math.min(...spreads);
  const shrinkage = spreads[0] > 0 ? spreads[spreads.length - 1] / spreads[0] : 1;
  if (floor > 1e-6 && shrinkage > 0.5) {
    return {
      diverges: true,
      detail: `取樣值的散布一路維持在 ${floor.toExponential(2)} 以上，沒有收斂`
    };
  }
  return { diverges: false, detail: "" };
}

function verifyLimit(problem, structure, compileAnswer) {
  const variable = structure.variable;
  const target = evaluateBound(structure.target);
  const body = latex.compile(structure.body, [variable]);
  let computed = numeric.limit(body, target, { side: structure.side === "both" ? "both" : structure.side });

  // n→∞ 而連續外插器算不出來時，改用數列的取樣方式再試一次。
  // 黎曼和、n^{1/n}、Stolz 型平均都卡在這裡 —— 它們不是不收斂，
  // 是被用錯的工具量。放在 DNE 判定之前，因為多一次認真的嘗試會讓
  // 「答案說不存在」更難被誤判成正確。
  // n→∞ 一律兩條路都走，而且要求一致。
  //
  // 不能只在連續外插器失敗時才啟動梯子。n/(n!)^{1/n} 就是反例：n! 從 171 起
  // 溢位成 Infinity，整個函數從 171 起恆等於 0，而 numeric.limit 的取樣點全部
  // 落在那之後 —— 它會非常有自信地回報 0，一次失敗都沒有，然後去指控正確答案 e。
  //
  // 梯子看得到 n=40…640 那一段，會發現跳動在中途放大了 30 倍。所以：
  // 梯子說不對勁的時候，就算連續外插器一路順利，也不採信。
  let lastLadderBroken = false;
  if (target === Infinity) {
    const ladder = sequenceLimit(body);
    lastLadderBroken = Boolean(ladder.broken);
    const bothFinite = Number.isFinite(ladder.value) && Number.isFinite(computed.value);

    if (bothFinite) {
      // 兩條路都有答案：只擋「質」的分歧。粗梯子的精度有限，
      // 6e-4 的差距是它算不準，不是誰算錯了。
      const gap = Math.abs(ladder.value - computed.value);
      const scale = Math.max(1e-9, Math.abs(ladder.value));
      if (gap / scale > 1e-2) {
        computed = {
          value: Number.NaN,
          error: Number.NaN,
          reason: `連續取樣與數列取樣算出不同的值（${computed.value} vs ${ladder.value}）`
        };
      }
    } else if (ladder.breakdown) {
      // 梯子明確看到計算本身壞掉（跳動放大、相鄰項對不上）。
      // 這種時候就算連續取樣一路順利也不採信 —— n/(n!)^{1/n} 的取樣點
      // 全部落在溢位之後，它會非常有自信地回報 0。
      computed = { value: Number.NaN, error: Number.NaN, reason: ladder.reason };
    } else if (Number.isFinite(ladder.value)) {
      computed = { value: ladder.value, error: 0, method: "sequence" };
    }
    // 梯子只是「沒結論」（取樣點不足、外插不穩）而連續取樣有答案時，
    // 不降級 —— 沒結論不是反證。
  }

  // 還是算不出來，而且目標是有限點：試「夾擠」。
  //
  // x⌊1/x⌋、x²sin(1/x) 這類在任何鄰域裡都不平滑，外插器必然回報不一致 ——
  // 但它們的取樣值其實一路收在同一個數上。所以改問一個比較弱、但誠實的問題：
  // 越靠近目標，取樣值的散布有沒有跟著縮到零？縮到零才算數。
  //
  // x→∞ 也走這條，但梯子回報 broken 時例外：broken 代表取樣值本身是假的
  // （n! 溢位之後恆為 0），那種情況下夾擠只會看到一串一致的假值而放行。
  // 「資料很亂」可以再用弱一點的工具問；「資料是假的」不行。
  if (!Number.isFinite(computed.value) &&
      (Number.isFinite(target) || (target === Infinity && !lastLadderBroken))) {
    const squeezed = squeezeSample(body, target, structure.side);
    if (Number.isFinite(squeezed.value)) {
      computed = { value: squeezed.value, error: squeezed.spread, method: "squeeze" };
    }
  }

  if (problem.answerKind === "text") {
    // 「不存在」型的題目：極限確實算不出來才算對
    const says = String(problem.canonical || (problem.answers || [])[0] || "");
    if (!isNumericClaim(says)) {
      return { status: "unsupported", reason: `答案「${says}」是解題手法而非數值主張` };
    }
    const doesNotExist = /不存在|DNE|發散/.test(says);
    const numericallyMissing = !Number.isFinite(computed.value);
    if (doesNotExist === numericallyMissing) return { status: "ok", method: "limit-dne", detail: says };
    return {
      status: "mismatch",
      method: "limit-dne",
      detail: `題目說「${says}」，數值上${numericallyMissing ? "算不出極限" : `收斂到 ${computed.value}`}`
    };
  }

  if (!Number.isFinite(computed.value)) {
    // 答案就是「不存在」的題（answerKind 是 numeric、答案字串寫 dne）。
    //
    // 不能只因為驗算器算不出來就判它對 —— 那是把自己的無能當成證據，
    // 而且會讓「驗不了的題」全部變成 dne 的免死金牌。要的是**正面**的反證：
    // 左右極限確實不同，或者越靠近目標、取樣值的散布越不收斂。
    if (/^dne$/i.test(String(problem.answer || "").trim())) {
      if (/左右極限不同|兩側/.test(computed.reason || "")) {
        return { status: "ok", method: "limit-dne", detail: computed.reason };
      }
      const wander = divergesByOscillation(body, target, structure.side);
      if (wander.diverges) {
        return { status: "ok", method: "limit-dne", detail: wander.detail };
      }
    }
    return { status: "unverified", reason: computed.reason || "數值極限不收斂" };
  }
  const actual = compileAnswer([])();
  return compareNumbers("limit", actual, computed.value, toleranceFor(computed, 1e-5));
}

function verifySeries(problem, structure, compileAnswer) {
  const variable = structure.variable;
  const from = evaluateBound(structure.from);
  const to = evaluateBound(structure.to);
  // 通項裡的調和數 H_n：換成佔位變數，值用前綴和精確算（帶快取）。
  // 題幹有時附定義（",\quad H_n=1+\tfrac12+…"）—— 那是給人看的，先剝掉。
  let bodyTex = structure.body.replace(/,\s*(?:\\quad|\\qquad)?\s*H_n\s*=.*$/, "");
  let harmonicWrap = null;
  if (bodyTex.includes("H_n")) {
    bodyTex = bodyTex.split("H_n").join("h");
    const cache = [0];
    harmonicWrap = (n) => {
      const k = Math.round(n);
      if (k < 1 || k > 5e6) return Number.NaN;
      for (let i = cache.length; i <= k; i += 1) cache.push(cache[i - 1] + 1 / i);
      return cache[k];
    };
  }
  // 「\text{ at }x=-1」型：通項還有一個自由變數，把指定值代進去
  const extraVars = [];
  if (harmonicWrap) extraVars.push("h");
  if (structure.evalAt) extraVars.push(structure.evalAt.variable);
  const body = extraVars.length
    ? (() => {
        const term = latex.compile(bodyTex, [variable, ...extraVars]);
        const bound = structure.evalAt ? evaluateBound(structure.evalAt.value) : null;
        return (n) => {
          const args = [n];
          if (harmonicWrap) args.push(harmonicWrap(n));
          if (structure.evalAt) args.push(bound);
          return term(...args);
        };
      })()
    : latex.compile(bodyTex, [variable]);

  if (structure.op === "product") {
    if (!Number.isFinite(to)) {
      // 無窮乘積 = 部分乘積這個數列的極限。跟黎曼和走同一條梯子。
      const partial = (n) => {
        let product = 1;
        for (let k = from; k <= n; k += 1) {
          product *= body(k);
          if (!Number.isFinite(product)) return product;
        }
        return product;
      };
      const ladder = sequenceLimit(partial);
      if (!Number.isFinite(ladder.value)) {
        return { status: "unverified", method: "infinite-product", reason: ladder.reason };
      }
      return compareNumbers("infinite-product", compileAnswer([])(), ladder.value, 1e-6);
    }
    let product = 1;
    for (let n = from; n <= to; n += 1) product *= body(n);
    return compareNumbers("product", compileAnswer([])(), product, 1e-8);
  }

  if (problem.answerKind === "text") {
    // 收斂 / 發散判定
    const says = String(problem.canonical || (problem.answers || [])[0] || "");
    if (!isNumericClaim(says)) {
      return { status: "unsupported", reason: `答案「${says}」是解題手法而非數值主張` };
    }
    // 「conditional」「absolutely」也是在說收斂，只是沒有把「收斂」兩個字寫出來
    const claimsConverge = /收斂|converg|conditional|absolut/i.test(says) && !/發散|diverg/i.test(says);
    const test = numeric.seriesConverges(body, from);
    if (test.unknown) {
      return { status: "unverified", method: "series-convergence", reason: test.reason };
    }

    // 「條件收斂」和「絕對收斂」是兩個不同的宣稱，要分開驗。
    // 只驗「有沒有收斂」的話，把條件收斂寫成絕對收斂會直接過關。
    if (claimsConverge && test.converges && /條件|絕對|absolut|conditional/i.test(says)) {
      const absolute = numeric.seriesConvergesAbsolutely(body, from);
      const claimsAbsolute = /絕對|absolut/i.test(says);
      if (claimsAbsolute !== absolute.converges) {
        return {
          status: "mismatch",
          method: "series-convergence",
          detail: `題目說「${says}」，但 Σ|aₙ| 數值上${absolute.converges ? "收斂" : "發散"}（${absolute.reason || absolute.method}）`
        };
      }
      return { status: "ok", method: "series-convergence", detail: `${says}（Σ|aₙ| ${absolute.converges ? "收斂" : "發散"}，一致）` };
    }

    if (claimsConverge === test.converges) {
      return {
        status: "ok",
        method: "series-convergence",
        detail: test.converges ? `${says}（${test.method}）` : `${says}（${test.reason}）`
      };
    }
    return {
      status: "mismatch",
      method: "series-convergence",
      detail: `題目說「${says}」，數值上${test.converges ? `收斂（${test.method}）` : test.reason}`
    };
  }

  const computed = numeric.seriesSum(body, from, { to: Number.isFinite(to) ? to : undefined });
  if (!Number.isFinite(computed.value)) {
    return { status: "unverified", reason: computed.reason || "級數不收斂或收斂太慢" };
  }
  return compareNumbers("series", compileAnswer([])(), computed.value, toleranceFor(computed, 1e-5));
}

/* ── 手寫 verify 欄位 ──────────────────────────────────────── */

// 自動推導接不住的題（文字敘述題、重積分、極值問題…）用這個 DSL 補。
// 每個 method 都必須是一條**跟解題無關**的獨立算法。
function runExplicit(problem, compileAnswer) {
  const spec = problem.verify;
  try {
    const value = EXPLICIT_METHODS[spec.m]
      ? EXPLICIT_METHODS[spec.m](spec)
      : (() => { throw new Error(`不認得的 verify.m = "${spec.m}"`); })();
    // ODE 類：答案是 x 的函數，比對方式是「代回方程」而不是「比一個數」
    if (value && typeof value.__odeCheck === "function") {
      return value.__odeCheck(compileAnswer(["x"]));
    }
    // 答案是函數（導函數、反導數、切線、以參數表示的量）：比對交給 fn 自己
    if (value && typeof value.__fnCheck === "function") {
      return value.__fnCheck(compileAnswer);
    }
    // 選擇題：每個選項各自算，比對的是「成立的是不是答案那一項」
    if (value && typeof value.__choiceCheck === "function") {
      return value.__choiceCheck(problem);
    }
    // 是非題（一致連續、一致收斂）：答案是一句話不是一個數。
    // 驗算端算出「成不成立」，這裡只比對那句話有沒有否定詞 ——
    // 「不一致連續」對上 false 才算過，寫反了會被抓到。
    if (value && typeof value === "object" && "__claim" in value) {
      const says = String(problem.canonical || (problem.answers || [])[0] || problem.answer || "").trim();
      if (!says) return { status: "unverified", reason: "這一題沒有可以比對的文字答案" };
      // 這句話在說「成立」還是「不成立」？分兩步，順序不能反：
      //   先看關鍵詞（發散／收斂、低估／高估），沒有關鍵詞就當它在說「成立」；
      //   再看有沒有否定詞，有就整個翻過來。
      // 兩步是必要的：「不一致收斂」裡有「收斂」兩個字，只看關鍵詞會判成成立 ——
      // 一致收斂那幾題就是這樣被判反的（2026-09-25 修）。
      const base = /發散|diverg/i.test(says) ? false
        : /收斂|converg/i.test(says) ? true
          : /低估|偏小|under/i.test(says) ? false
            : /高估|偏大|over/i.test(says) ? true
              : true;
      const negated = /不|非|not|non/i.test(says);
      const saysYes = negated ? !base : base;
      if (saysYes === Boolean(value.__claim)) {
        return { status: "ok", method: `verify:${spec.m}`, detail: `「${says}」與數值判定一致` };
      }
      return {
        status: "mismatch",
        method: `verify:${spec.m}`,
        detail: `題目說「${says}」，但數值上判定為${value.__claim ? "成立" : "不成立"}`
      };
    }
    if (!Number.isFinite(value)) {
      return { status: "unverified", reason: `verify 算出 ${value}` };
    }
    const actual = compileAnswer([])();
    return compareNumbers(`verify:${spec.m}`, actual, value, spec.tol || 1e-5);
  } catch (error) {
    return { status: "error", reason: error.message };
  }
}

// 曲線參數化 {x,y,z?,from,to} → 位置與數值切向量
function compilePath(spec) {
  const comps = [spec.x, spec.y, spec.z].filter((c) => c !== undefined)
    .map((tex) => latex.compile(String(tex), ["t"]));
  return {
    dim: comps.length,
    at: (t) => comps.map((f) => f(t)),
    tangent: (t) => comps.map((f) => numeric.derivative(f, t).value),
    from: latex.compile(String(spec.from ?? 0), [])(),
    to: latex.compile(String(spec.to ?? 1), [])()
  };
}

// 曲面參數化 {x,y,z,u:[a,b],v:[c,d]} → 位置與法向量 r_u × r_v（數值偏導）
function compileSurface(spec) {
  const comps = [spec.x, spec.y, spec.z].map((tex) => latex.compile(String(tex), ["u", "v"]));
  const at = (u, v) => comps.map((f) => f(u, v));
  const normal = (u, v) => {
    const h = 1e-5;
    const ru = comps.map((f) => (f(u + h, v) - f(u - h, v)) / (2 * h));
    const rv = comps.map((f) => (f(u, v + h) - f(u, v - h)) / (2 * h));
    return [
      ru[1] * rv[2] - ru[2] * rv[1],
      ru[2] * rv[0] - ru[0] * rv[2],
      ru[0] * rv[1] - ru[1] * rv[0]
    ];
  };
  const bound = (value) => latex.compile(String(value), [])();
  return { at, normal, u: spec.u.map(bound), v: spec.v.map(bound) };
}

// ∬ 過參數域：內外都用自適應積分
function integrateOverSurface(surface, integrand) {
  return numeric.integrate(
    (u) => numeric.integrate((v) => integrand(u, v), surface.v[0], surface.v[1]).value,
    surface.u[0], surface.u[1]
  ).value;
}

const EXPLICIT_METHODS = {
  // 線積分：kind "ds"（純量 × |r′|）或 "work"（F·r′）。
  // 曲線寫成參數式（可以是 paths 陣列 —— 三角形這種折線一段一段給）。
  // 參數化是題幹的重述不是解法：驗算端只做數值微分與數值積分。
  lineIntegral: (spec) => {
    const pieces = (spec.paths || [spec.path]).map(compilePath);
    let total = 0;
    for (const path of pieces) {
      if (spec.kind === "ds") {
        const f = latex.compile(spec.f, path.dim === 3 ? ["x", "y", "z"] : ["x", "y"]);
        total += numeric.integrate((t) => {
          const tangent = path.tangent(t);
          return f(...path.at(t)) * Math.hypot(...tangent);
        }, path.from, path.to).value;
      } else {
        const F = spec.F.map((tex) => latex.compile(String(tex), path.dim === 3 ? ["x", "y", "z"] : ["x", "y"]));
        total += numeric.integrate((t) => {
          const pt = path.at(t);
          const tangent = path.tangent(t);
          return F.reduce((sum, comp, i) => sum + comp(...pt) * tangent[i], 0);
        }, path.from, path.to).value;
      }
    }
    return total;
  },

  // 純量面積分 ∬ f dS：|r_u × r_v| 是面積元素
  surfaceScalar: (spec) => {
    const surfaces = (spec.surfaces || [spec.surface]).map(compileSurface);
    const f = latex.compile(spec.f || "1", ["x", "y", "z"]);
    return surfaces.reduce((sum, surface) => sum + integrateOverSurface(surface, (u, v) => {
      return f(...surface.at(u, v)) * Math.hypot(...surface.normal(u, v));
    }), 0);
  },

  // 通量 ∬ F·dS：法向量方向由參數順序決定（作者要讓 r_u×r_v 指向外側）
  surfaceFlux: (spec) => {
    const surfaces = (spec.surfaces || [spec.surface]).map(compileSurface);
    const F = spec.F.map((tex) => latex.compile(String(tex), ["x", "y", "z"]));
    return surfaces.reduce((sum, surface) => sum + integrateOverSurface(surface, (u, v) => {
      const pt = surface.at(u, v);
      const normal = surface.normal(u, v);
      return F.reduce((acc, comp, i) => acc + comp(...pt) * normal[i], 0);
    }), 0);
  },

  // ∬ (∇×F)·dS：旋度用數值偏導取，再走通量 —— 不用 Stokes 也不解旋度
  curlFlux: (spec) => {
    const surfaces = (spec.surfaces || [spec.surface]).map(compileSurface);
    const field = compileField3(spec.F.map(String));
    return surfaces.reduce((sum, surface) => sum + integrateOverSurface(surface, (u, v) => {
      const pt = surface.at(u, v);
      const curl = field.curl(pt);
      const normal = surface.normal(u, v);
      return curl[0] * normal[0] + curl[1] * normal[1] + curl[2] * normal[2];
    }), 0);
  },

  // 一維有界極值：內接圓柱／圓錐這類「翻譯幾何 → 單變數目標式」的題。
  // 目標式是題幹的重述（圓柱在球裡：r²+h²/4=1 就是那個幾何），
  // 驗算端只做網格掃描 —— 極值處二階平坦，4000 格的誤差在 1e-7 級。
  extremum1d: (spec) => {
    const f = latex.compile(spec.f, [spec.v || "h"]);
    const lo = latex.compile(String(spec.lo), [])();
    const hi = latex.compile(String(spec.hi), [])();
    const wantMax = spec.kind !== "min";
    let best = wantMax ? -Infinity : Infinity;
    for (let i = 0; i <= 4000; i += 1) {
      const x = lo + ((hi - lo) * i) / 4000;
      const value = f(x);
      if (Number.isFinite(value) && (wantMax ? value > best : value < best)) best = value;
    }
    return best;
  },

  // 約束極值：目標式＋約束曲面（g=c），數值上在流形上掃描＋收斂。
  // 跟 Lagrange 乘數這條解題路徑共用不到任何一步。
  constrained: (spec) => {
    const vars = spec.vars || ["x", "y"];
    const objective = latex.compile(spec.f, vars);
    const g = latex.compile(spec.g, vars);
    const c = latex.compile(String(spec.c), [])();
    const value = constrainedExtremum(
      objective,
      (...args) => g(...args) - c,
      vars.length,
      spec.kind !== "min",
      Boolean(spec.positive)
    );
    if (value === null) throw new Error("約束流形上掃不到可行點");
    return value;
  },

  // 相關變率的反向求解：dr/dt = (dV/dt) / V′(r)，V′ 用數值微分。
  relatedRate: (spec) => {
    const f = latex.compile(spec.f, [spec.v || "r"]);
    const at = latex.compile(String(spec.at), [])();
    const given = latex.compile(String(spec.given), [])();
    return given / numeric.derivative(f, at).value;
  },

  // 全微分估計：Δf ≈ f_x·dx + f_y·dy（偏導數值取）
  totalDiff: (spec) => {
    const f = latex.compile(spec.f, spec.vars || ["x", "y"]);
    const at = spec.at.map((value) => latex.compile(String(value), [])());
    const deltas = spec.d.map((value) => latex.compile(String(value), [])());
    return at.reduce((sum, _, i) => sum + partial3((...a) => f(...a), at, i) * deltas[i], 0);
  },

  // 直接給一個和題幹寫法不同的等價式子（例如題幹是文字敘述）
  value: (spec) => latex.compile(spec.f, [])(),

  // 泰勒係數：用 Cauchy 積分公式取，不是反覆微分
  taylor: (spec) => {
    const f = latex.compile(spec.f, ["x"]);
    const total = numeric.createSum();
    const radius = spec.r || 0.3;
    const points = 512;
    for (let k = 0; k < points; k += 1) {
      const theta = (2 * Math.PI * k) / points;
      total.add(f(radius * Math.cos(theta)) * Math.cos(spec.n * theta));
    }
    return (2 * total.value) / (points * Math.pow(radius, spec.n));
  },

  // 立體上的積分 ∭_R f dV（立體體積包 sv-）。R 是一串 g ≤ 0（JS 語法，跟 3D 模型同一份）；
  // f 省略就是體積。den：比值題的分母（另一個立體，例如牟合方蓋比內切球）；mul：乘一個常數（÷π 之類）。
  // 盒子碰到立體＝立體被截斷，丟錯讓這題回報無法驗證，絕不給一個被截掉一塊的數。
  solidIntegral: (spec) => {
    const { makeSolid } = require("./solid_integral.js");
    const run = (s) => {
      const solid = makeSolid({ ...s, order: s.order || spec.order });
      const touch = solid.touchesBox();
      if (touch) throw new Error(`立體碰到盒子邊（${touch.map((v) => v.toFixed(3)).join(", ")}），盒子要再大一點`);
      return solid.integral();
    };
    let value = run(spec);
    if (spec.den) value /= run(spec.den);
    if (spec.mul !== undefined) value *= Number(spec.mul);
    return value;
  },

  // 二重積分：對內層先積，再對外層積
  double: (spec) => {
    const f = latex.compile(spec.f, [spec.u, spec.v]);
    const outerFrom = latex.compile(String(spec.a), [])();
    const outerTo = latex.compile(String(spec.b), [])();
    return numeric.integrate((u) => {
      const innerFrom = latex.compile(String(spec.c), [spec.u])(u);
      const innerTo = latex.compile(String(spec.d), [spec.u])(u);
      return numeric.integrate((v) => f(u, v), innerFrom, innerTo).value;
    }, outerFrom, outerTo).value;
  },

  // 多變數極值：從多個起點做梯度下降/上升，取最好的（避開局部解）
  extremum: (spec) => {
    const names = spec.vars;
    const f = latex.compile(spec.f, names);
    const wantMax = spec.kind === "max";
    let best = wantMax ? -Infinity : Infinity;
    let bestPoint = null;
    const starts = [0, 1, -1, 2.5, -2.5, 0.3];
    for (const seed of starts) {
      let point = names.map((_, i) => seed + i * 0.37);
      let stepSize = 0.1;
      for (let iteration = 0; iteration < 4000; iteration += 1) {
        const gradient = names.map((_, i) => numeric.partial((...args) => f(...args), point, i, { h: 1e-4 }).value);
        const norm = Math.hypot(...gradient);
        if (!Number.isFinite(norm) || norm < 1e-12) break;
        const next = point.map((value, i) => value + (wantMax ? 1 : -1) * stepSize * gradient[i]);
        const improved = wantMax ? f(...next) > f(...point) : f(...next) < f(...point);
        if (improved) point = next;
        else stepSize /= 2;
        if (stepSize < 1e-14) break;
      }
      const value = f(...point);
      if (Number.isFinite(value) && (wantMax ? value > best : value < best)) {
        best = value;
        bestPoint = point;
      }
    }
    // spec.arg 給了就回傳「在哪裡取到」而不是「取到多少」——
    // 最佳化題常問的是尺寸（盒高、罐半徑），不是那個極值本身。
    if (spec.arg !== undefined) {
      if (!bestPoint) throw new Error("找不到極值點");
      return bestPoint[spec.arg];
    }
    return best;
  },

  // 方程式的根（隱函數微分、牛頓法題型）
  //
  // spec.n 給了就只跑 n 次迭代，不跑到收斂 —— 牛頓法題目問的是「第一步跑到哪」，
  // 那個中間值才是答案。導數一律用數值微分算，所以作者手推的 f′ 錯了會被抓到。
  root: (spec) => {
    const f = latex.compile(spec.f, ["x"]);
    let x = spec.x0 === undefined ? 1 : spec.x0;
    const limit = spec.n === undefined ? 200 : spec.n;
    for (let i = 0; i < limit; i += 1) {
      const slope = numeric.derivative(f, x).value;
      if (!Number.isFinite(slope) || slope === 0) break;
      const next = x - f(x) / slope;
      if (spec.n === undefined && Math.abs(next - x) < 1e-14) return next;
      x = next;
    }
    return x;
  },

  // 弧長 / 旋轉體體積 / 表面積：積分式由 verify 指定，和題幹的敘述無關
  integral: (spec) => {
    const variable = spec.v || "x";
    const f = latex.compile(spec.f, [variable]);
    const a = constant(spec.a);
    const b = constant(spec.b);
    // breaks：被積函數在這幾點上跳（階梯函數、⌊x⌋ 型）。
    // 自適應積分對跳躍點沒辦法 —— ∫₀¹(2⌊2x⌋+1) 它給 2.00077 而不是 2，
    // 誤差 4e-4 遠大於預設容差。分段積再加起來就準了，而「跳在哪裡」
    // 本來就是題目的一部分（作者宣告，面積仍然由這裡算）。
    if (Array.isArray(spec.breaks) && spec.breaks.length) {
      const points = [a, ...spec.breaks.map(constant), b].sort((x, y) => x - y);
      let total = 0;
      for (let i = 0; i + 1 < points.length; i += 1) {
        if (!(points[i + 1] > points[i])) continue;
        // 端點往內縮一點，才不會正好踩在跳躍點上取到另一段的值
        const lo = points[i] + (points[i + 1] - points[i]) * 1e-9;
        const hi = points[i + 1] - (points[i + 1] - points[i]) * 1e-9;
        total += numeric.integrate(f, lo, hi).value;
      }
      return total;
    }
    return numeric.integrate(f, a, b).value;
  },

  // 數值積分公式的值（梯形、辛普森、左／右／中點和）。
  //
  // 作者寫下的是一個數，這裡從 f、[a,b]、n 自己套一次公式 ——
  // 不重複作者的算術，也不用 numeric.integrate 的真值（那是另一件事）。
  //   { m: "riemannRule", f: "…", a, b, n, rule: "trapezoid"|"simpson"|"left"|"right"|"mid" }
  riemannRule: (spec) => {
    const f = latex.compile(spec.f, [spec.v || "x"]);
    const a = constant(spec.a);
    const b = constant(spec.b);
    const n = Math.round(constant(spec.n));
    const h = (b - a) / n;
    const at = (i) => f(a + i * h);
    const rule = spec.rule || "trapezoid";
    if (rule === "left" || rule === "right" || rule === "mid") {
      let sum = 0;
      for (let i = 0; i < n; i += 1) {
        const offset = rule === "left" ? 0 : rule === "right" ? 1 : 0.5;
        sum += f(a + (i + offset) * h);
      }
      return sum * h;
    }
    if (rule === "simpson") {
      if (n % 2 !== 0) throw new Error("辛普森法的 n 必須是偶數");
      let sum = at(0) + at(n);
      for (let i = 1; i < n; i += 1) sum += at(i) * (i % 2 === 1 ? 4 : 2);
      return (sum * h) / 3;
    }
    let sum = (at(0) + at(n)) / 2;
    for (let i = 1; i < n; i += 1) sum += at(i);
    return sum * h;
  },

  // 數值積分公式是高估還是低估（是非題）。
  // 凹向決定方向：凹向上時梯形法高估、中點法低估 —— 但這裡不背結論，
  // 直接把公式值跟真值比。差距小到看不出來就說判不出來，不猜。
  ruleBias: (spec) => {
    const f = latex.compile(spec.f, [spec.v || "x"]);
    const a = constant(spec.a);
    const b = constant(spec.b);
    const approx = EXPLICIT_METHODS.riemannRule(spec);
    const exact = numeric.integrate(f, a, b).value;
    if (!Number.isFinite(exact)) throw new Error("真值積不出來");
    const scale = Math.max(1e-9, Math.abs(exact));
    if (Math.abs(approx - exact) < 1e-6 * scale) throw new Error(`估計值與真值差不到 1e-6（${approx} vs ${exact}）`);
    return { __claim: approx > exact };
  },

  // 級數收不收斂（是非題）。作業表的「結論」那一格用的就是這個 ——
  // 判別法是解題者的工作，這裡只問「數值上它收不收斂」。
  //   { m: "seriesConverges", f: "…", from: 1, absolute: true }
  // absolute: true 時驗的是 Σ|aₙ|，也就是「絕對收斂嗎」那一格。
  seriesConverges: (spec) => {
    const term = latex.compile(spec.f, [spec.v || "n"]);
    const from = Math.round(constant(spec.from === undefined ? 1 : spec.from));
    const result = spec.absolute
      ? numeric.seriesConvergesAbsolutely(term, from)
      : numeric.seriesConverges(term, from);
    if (result.unknown) throw new Error(result.reason || "收斂性判不出來");
    return { __claim: Boolean(result.converges) };
  },

  /* ── 2026-09 泰勒餘項包補的四條路徑 ──────────────────────────
     共同的底層是「在 a 附近把 f 展成多項式」：用 Chebyshev 取樣再換成單項式，
     一次拿到 c_k = f⁽ᵏ⁾(a)/k!（跟 derivAt0 同一套，差別只在中心可以不是 0）。
     為什麼不用重複微分：數值上每微分一次就放大一次雜訊，四階以後就不能看了；
     Chebyshev 是一次取樣解出所有階，n=6 仍然穩。 */

  // T_n(x)：在 a 展開的 n 階泰勒多項式，代 x 的值
  taylorValue: (spec) => {
    const f = latex.compile(spec.f, [spec.v || "x"]);
    const a = constant(spec.a === undefined ? 0 : spec.a);
    const n = Math.round(constant(spec.n));
    const at = constant(spec.at);
    // 取樣半徑要蓋得住代入點：Chebyshev 係數的雜訊會被 (1/r)^k 放大，
    // r 小於 |x−a| 時，七階以上的係數就開始失真（sin 在 r=0.4、n=9 差了 3e-5）。
    return taylorPolyAt(f, a, n, at, spec.r || Math.max(0.4, Math.abs(at - a) * 1.2));
  },

  // 實際誤差 |f − T_n|：給 at 就是一點，給 range 就是整段的最大值。
  // 「實際誤差」跟「餘項上界」是兩件事 —— 這一條算的是前者。
  taylorError: (spec) => {
    const f = latex.compile(spec.f, [spec.v || "x"]);
    const a = constant(spec.a === undefined ? 0 : spec.a);
    const n = Math.round(constant(spec.n));
    if (spec.at !== undefined) {
      const at = constant(spec.at);
      return Math.abs(f(at) - taylorPolyAt(f, a, n, at, spec.r || Math.max(0.4, Math.abs(at - a) * 1.2)));
    }
    const [lo, hi] = spec.range.map(constant);
    const radius = spec.r || Math.max(0.4, Math.max(Math.abs(lo - a), Math.abs(hi - a)) * 1.2);
    let worst = 0;
    for (let i = 0; i <= 4000; i += 1) {
      const x = lo + ((hi - lo) * i) / 4000;
      const gap = Math.abs(f(x) - taylorPolyAt(f, a, n, x, radius));
      if (Number.isFinite(gap)) worst = Math.max(worst, gap);
    }
    return worst;
  },

  // 拉格朗日餘項的上界 M·|x−a|ⁿ⁺¹/(n+1)!，其中 M 是 |f⁽ⁿ⁺¹⁾| 在 a 與 x 之間的最大值。
  // M 由數值算出來（不是題目給的），所以「M 取多少」這一步也在驗算範圍內。
  lagrangeBound: (spec) => {
    const f = latex.compile(spec.f, [spec.v || "x"]);
    const a = constant(spec.a === undefined ? 0 : spec.a);
    const n = Math.round(constant(spec.n));
    const at = constant(spec.at);
    const lo = Math.min(a, at);
    const hi = Math.max(a, at);
    let worst = 0;
    const steps = 60;
    for (let i = 0; i <= steps; i += 1) {
      const t = lo + ((hi - lo) * i) / steps;
      const value = Math.abs(nthDerivative(f, t, n + 1, spec.r));
      if (Number.isFinite(value)) worst = Math.max(worst, value);
    }
    let factorial = 1;
    for (let k = 2; k <= n + 1; k += 1) factorial *= k;
    return (worst * Math.pow(Math.abs(at - a), n + 1)) / factorial;
  },

  // 要展到幾階？從 n=1 往上找第一個讓**實際**最大誤差小於 eps 的階數。
  // 用實際誤差而不是餘項上界：上界是解題者選 M 的結果，實際誤差不是。
  taylorTerms: (spec) => {
    const f = latex.compile(spec.f, [spec.v || "x"]);
    const a = constant(spec.a === undefined ? 0 : spec.a);
    const eps = constant(spec.eps);
    const max = Math.round(spec.max || 12);
    const points = [];
    if (spec.at !== undefined) points.push(constant(spec.at));
    else {
      const [lo, hi] = spec.range.map(constant);
      for (let i = 0; i <= 200; i += 1) points.push(lo + ((hi - lo) * i) / 200);
    }
    const radius = spec.r || Math.max(0.4, points.reduce((m, x) => Math.max(m, Math.abs(x - a)), 0) * 1.2);
    for (let n = 1; n <= max; n += 1) {
      let worst = 0;
      for (const x of points) {
        const gap = Math.abs(f(x) - taylorPolyAt(f, a, n, x, radius));
        if (Number.isFinite(gap)) worst = Math.max(worst, gap);
      }
      if (worst < eps) return n;
    }
    throw new Error(`展到 ${max} 階誤差還是不夠小`);
  },

  /* ── 2026-09 勒貝格包補的兩條路徑 ──────────────────────────── */

  // lim∫fₙ：先對每一個 n 算 ∫ₐᵇ fₙ，再把這串數外插。
  //
  // 這一條是收斂定理那一節的核心：定理在講的就是「先積分再取極限」跟
  // 「先取極限再積分」會不會一樣，而前者只有把它真的算出來才有意義。
  //   { m: "integralLimit", f: "…（n 與 x 的式子）", a, b, n0, levels }
  integralLimit: (spec) => {
    const f = latex.compile(spec.f, ["n", spec.v || "x"]);
    const a = constant(spec.a);
    const b = constant(spec.b);
    const area = (n) => numeric.integrate((x) => f(n, x), a, b).value;
    const result = extrapolateSequence(area, { n0: spec.n0 || 40, levels: spec.levels || 6 });
    if (!Number.isFinite(result.value)) throw new Error(result.reason || "積分序列外插不了");
    return result.value;
  },

  // Lᵖ 範數 ‖f‖_p = (∫ₐᵇ|f|^p)^{1/p}。
  // p 與積分都由這裡算，作者只寫下那個數 —— 開 p 次方這一步也在驗算範圍內。
  lpNorm: (spec) => {
    const f = latex.compile(spec.f, [spec.v || "x"]);
    const a = constant(spec.a);
    const b = constant(spec.b);
    const p = constant(spec.p);
    const value = numeric.integrate((x) => Math.pow(Math.abs(f(x)), p), a, b).value;
    if (!Number.isFinite(value)) throw new Error("∫|f|^p 算不出來");
    return Math.pow(value, 1 / p);
  },

  // 級數和
  series: (spec) => {
    const variable = spec.v || "n";
    const term = latex.compile(spec.f, [variable]);
    return numeric.seriesSum(term, Number(spec.from), { to: spec.to === undefined ? undefined : Number(spec.to) }).value;
  },

  // 某點的（偏）導數
  deriv: (spec) => {
    const names = spec.vars || ["x"];
    const f = latex.compile(spec.f, names);
    const point = spec.at.map((value) => latex.compile(String(value), [])());
    const index = spec.wrt === undefined ? 0 : names.indexOf(spec.wrt);
    return numeric.partial((...args) => f(...args), point, index, { order: spec.order || 1 }).value;
  },

  /* ── 以下五個是微分應用題專用的驗算路徑（2026-08 補） ────────────
     這幾類題目原本一支都驗不了：題幹是一段文字敘述，自動辨識器讀不出
     結構，而 value/deriv 又只能比對「作者自己寫下來的式子」——
     那等於把答案抄兩遍，驗不到任何東西。
     共同原則：驗算端一律走數值路徑，不重複作者的代數。          */

  // 隱函數的 dy/dx：完全不用隱微分公式。
  // 在 x 附近解 F(x, y)=0 得到 y(x)（牛頓法），再對這個「解出來的函數」
  // 做數值微分 —— 和「兩邊微分再解 y′」共用不到任何一步。
  implicit: (spec) => {
    const F = latex.compile(spec.F, ["x", "y"]);
    const x0 = latex.compile(String(spec.at[0]), [])();
    const y0 = latex.compile(String(spec.at[1]), [])();
    if (Math.abs(F(x0, y0)) > 1e-8) {
      throw new Error(`(${spec.at[0]}, ${spec.at[1]}) 不在曲線上，F = ${format(F(x0, y0))}`);
    }
    const solveY = (x) => {
      let y = y0;
      for (let i = 0; i < 200; i += 1) {
        const slope = numeric.derivative((t) => F(x, t), y).value;
        if (!Number.isFinite(slope) || slope === 0) break;
        const next = y - F(x, y) / slope;
        if (!Number.isFinite(next)) break;
        y = next;
        if (Math.abs(F(x, y)) < 1e-13) break;
      }
      return y;
    };
    return numeric.derivative(solveY, x0).value;
  },

  // 反函數的導數：不套 (f^{-1})′(b) = 1/f′(a)，而是先解 f(x)=b 找出 a，
  // 再數值微分。作者最常錯的是「f(a)=b 這件事本身」，這樣才抓得到。
  inverseDeriv: (spec) => {
    const f = latex.compile(spec.f, ["x"]);
    const target = latex.compile(String(spec.at), [])();
    let x = spec.x0 === undefined ? 1 : spec.x0;
    for (let i = 0; i < 200; i += 1) {
      const slope = numeric.derivative(f, x).value;
      if (!Number.isFinite(slope) || slope === 0) break;
      const next = x - (f(x) - target) / slope;
      if (Math.abs(next - x) < 1e-14) { x = next; break; }
      x = next;
    }
    if (Math.abs(f(x) - target) > 1e-8) throw new Error(`解不出 f(x)=${spec.at}`);
    return 1 / numeric.derivative(f, x).value;
  },

  // 參數式的 dy/dx：兩支都數值微分再相除。
  paramSlope: (spec) => {
    const x = latex.compile(spec.x, ["t"]);
    const y = latex.compile(spec.y, ["t"]);
    const at = latex.compile(String(spec.at), [])();
    return numeric.derivative(y, at).value / numeric.derivative(x, at).value;
  },

  // 線性近似的估計值 f(a) + f′(a)·dx。f′ 由數值微分給，
  // 所以驗的是「作者的 f′(a) 對不對」，不是把估計式再抄一遍。
  linApprox: (spec) => {
    const f = latex.compile(spec.f, ["x"]);
    const a = latex.compile(String(spec.a), [])();
    const dx = latex.compile(String(spec.dx), [])();
    return f(a) + numeric.derivative(f, a).value * dx;
  },

  // IVP 的數值答案：RK4 從初始條件積到指定點，跟答案比一個數。
  // 這條完全不碰解析解 —— 它就是「不會解 ODE 的人也能算出來」的那條路。
  // spec: { m:"odeValue", f:"y", y0:[0,1], at:2 }
  odeValue: (spec) => {
    const rhs = latex.compile(spec.f, ["x", "y"]);
    let x = spec.y0[0];
    let y = spec.y0[1];
    const target = spec.at;
    const steps = 4000;
    const h = (target - x) / steps;
    for (let i = 0; i < steps; i += 1) {
      const k1 = rhs(x, y);
      const k2 = rhs(x + h / 2, y + (h * k1) / 2);
      const k3 = rhs(x + h / 2, y + (h * k2) / 2);
      const k4 = rhs(x + h, y + h * k3);
      y += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
      x += h;
      if (!Number.isFinite(y)) throw new Error("RK4 在 x=" + x.toFixed(3) + " 爆掉");
    }
    return y;
  },
  // 一階 ODE：檢查答案 y(x) 滿足 y' = f(x, y) 與初始條件。
  // 驗算完全不解方程 —— 對答案函數做數值微分，代回方程看殘差。
  // spec: { m:"ode1", f:"x*y", y0:[0,1], from:0.2, to:1.5 }
  ode1: (spec) => {
    const rhs = latex.compile(spec.f, ["x", "y"]);
    return { __odeCheck: (answerFn) => {
      const from = spec.from ?? 0.2;
      const to = spec.to ?? 1.5;
      let checked = 0;
      for (let i = 0; i <= 8; i += 1) {
        const x = from + ((to - from) * i) / 8;
        const y = answerFn(x);
        if (!Number.isFinite(y)) continue;
        const dy = numeric.derivative(answerFn, x).value;
        const want = rhs(x, y);
        if (!Number.isFinite(dy) || !Number.isFinite(want)) continue;
        if (Math.abs(dy - want) > 1e-4 * Math.max(1, Math.abs(want))) {
          return { status: "mismatch", method: "ode1", detail: `x=${x.toFixed(3)} 處 y'=${dy} 但 f(x,y)=${want}` };
        }
        checked += 1;
      }
      if (checked < 4) return { status: "unverified", reason: "取樣點不足" };
      if (spec.y0) {
        const got = answerFn(spec.y0[0]);
        if (Math.abs(got - spec.y0[1]) > 1e-6 * Math.max(1, Math.abs(spec.y0[1]))) {
          return { status: "mismatch", method: "ode1", detail: `初始條件 y(${spec.y0[0]}) 應為 ${spec.y0[1]}，答案給 ${got}` };
        }
      }
      return { status: "ok", method: "ode1", detail: `${checked} 個點滿足方程` };
    } };
  },

  // 常係數二階線性 ODE：a·y'' + b·y' + c·y = g(x)（g 省略時為 0）。
  // spec: { m:"ode2const", a:1, b:-3, c:2, g:"0", y0:[0,1], yp0:[0,0] }
  ode2const: (spec) => {
    const g = latex.compile(spec.g || "0", ["x"]);
    return { __odeCheck: (answerFn) => {
      let checked = 0;
      for (let i = 0; i <= 8; i += 1) {
        const x = 0.2 + (1.3 * i) / 8;
        const y = answerFn(x);
        const d1 = numeric.derivative(answerFn, x);
        if (!Number.isFinite(y) || !Number.isFinite(d1.value)) continue;
        // 二階導：對一階導再數值微分（步長取粗一點抵抗雜訊）
        const h = 1e-3;
        const d2 = (answerFn(x + h) - 2 * y + answerFn(x - h)) / (h * h);
        const lhs = (spec.a ?? 1) * d2 + (spec.b ?? 0) * d1.value + (spec.c ?? 0) * y;
        const rhsValue = g(x);
        if (Math.abs(lhs - rhsValue) > 5e-3 * Math.max(1, Math.abs(rhsValue), Math.abs(y))) {
          return { status: "mismatch", method: "ode2const", detail: `x=${x.toFixed(3)} 處殘差 ${(lhs - rhsValue).toExponential(2)}` };
        }
        checked += 1;
      }
      if (checked < 4) return { status: "unverified", reason: "取樣點不足" };
      if (spec.y0) {
        const got = answerFn(spec.y0[0]);
        if (Math.abs(got - spec.y0[1]) > 1e-5 * Math.max(1, Math.abs(spec.y0[1]))) {
          return { status: "mismatch", method: "ode2const", detail: `y(${spec.y0[0]}) 應為 ${spec.y0[1]}，答案給 ${got}` };
        }
      }
      if (spec.yp0) {
        const got = numeric.derivative(answerFn, spec.yp0[0]).value;
        if (Math.abs(got - spec.yp0[1]) > 1e-3 * Math.max(1, Math.abs(spec.yp0[1]))) {
          return { status: "mismatch", method: "ode2const", detail: `y'(${spec.yp0[0]}) 應為 ${spec.yp0[1]}，答案給 ${got}` };
        }
      }
      return { status: "ok", method: "ode2const", detail: `${checked} 個點滿足方程` };
    } };
  },

  // 遞迴數列 a_{n+1} = g(a_n)：巢狀根式、連分數、Newton 型。
  //
  // 這類的題幹是 \sqrt{2+\sqrt{2+\cdots}} 或一段文字敘述，沒有可以直接
  // 求值的記號，所以自動路徑接不到。這裡就照定義迭代 —— 而且**不解不動點方程**：
  // 解 L=√(2+L) 是解題者的推導，重跑一次證明不了任何事；直接迭代才是獨立的路徑。
  recurrence: (spec) => {
    const step = latex.compile(spec.f, [spec.v || "a"]);
    let value = latex.compile(String(spec.a0), [])();
    const iterations = spec.iterations || 5000;
    for (let i = 0; i < iterations; i += 1) {
      const next = step(value);
      if (!Number.isFinite(next)) throw new Error(`第 ${i} 次迭代跑出 ${next}`);
      if (Math.abs(next - value) <= 1e-15 * Math.max(1, Math.abs(next))) return next;
      value = next;
    }
    throw new Error(`迭代 ${iterations} 次還沒收斂`);
  },

  // 遞迴數列的變換極限：迭代 a_{n+1}=step(a_n) 恰好 n 步，取 g(n, aₙ) 的極限。
  // a_n/√n（a_{n+1}=a_n+1/a_n）、√n·x_n（x_{n+1}=sin x_n）這類 ——
  // 通項沒有閉式、只能照定義迭代。誤差 ~ C·log n/n，
  // 用 2·v(2n)−v(n) 的 Richardson 消掉主項。
  recSeq: (spec) => {
    const step = latex.compile(spec.f, [spec.v || "a"]);
    const transform = latex.compile(spec.g, ["n", spec.v || "a"]);
    const samples = [20000, 40000, 80000, 160000];
    const targets = new Set(samples);
    const values = [];
    let state = latex.compile(String(spec.a0), [])();
    for (let n = 1; n <= samples[samples.length - 1]; n += 1) {
      if (n > 1) state = step(state);
      if (!Number.isFinite(state)) throw new Error(`第 ${n} 步迭代跑出 ${state}`);
      if (targets.has(n)) values.push(transform(n, state));
    }
    const extrapolated = [];
    for (let i = 0; i + 1 < values.length; i += 1) extrapolated.push(2 * values[i + 1] - values[i]);
    return extrapolated[extrapolated.length - 1];
  },

  // 函數的極限。應用題專用：題幹是一段文字敘述（濃度、速度、複利…），
  // 自動辨識器讀不出 lim 的結構，所以把「要取極限的那個函數」寫成 verify 欄位。
  //   { m: "limit", f: "…", at: 0 | "inf" | "-inf", dir: "+" | "-"（可省）, v: "x"（可省） }
  // 驗算端一律數值逼近＋外插（numeric.limit），不重複作者的代數。
  limit: (spec) => {
    const f = latex.compile(spec.f, [spec.v || "x"]);
    const raw = String(spec.at === undefined ? 0 : spec.at).trim();
    const target = /^-?inf(inity)?$/i.test(raw) ? (raw.startsWith("-") ? -Infinity : Infinity) : latex.compile(raw, [])();
    // x→±∞：兩個獨立尺度各做一次外插，**相對**誤差對得上才算數。
    //
    // 不用 sequenceLimit：它的粗尺度從 n=40 起跳，而 2000t/(t+50) 的誤差是 50/t 階，
    // n=40 時還差 2019 vs 2000 —— 兩個尺度對不上就被判為不可信，但那只是粗尺度太粗。
    // 這裡兩個尺度都取得夠遠，並且用相對誤差比對（量級 2000 的答案不該用絕對值判）。
    if (!Number.isFinite(target)) {
      const sign = target > 0 ? 1 : -1;
      const near = extrapolateSequence((n) => f(sign * n), { n0: 500, levels: 7 });
      const far = extrapolateSequence((n) => f(sign * n), { n0: 4000, levels: 7 });
      if (Number.isFinite(near.value) && Number.isFinite(far.value)) {
        const scale = Math.max(1e-9, Math.abs(near.value), Math.abs(far.value));
        if (Math.abs(near.value - far.value) <= 1e-6 * scale) return far.value;
        throw new Error(`兩個取樣尺度外插出不同的值（${near.value} vs ${far.value}）`);
      }
    }
    const options = spec.dir ? { side: spec.dir } : {};
    const result = numeric.limit(f, target, options);
    if (result && Number.isFinite(result.value)) return result.value;
    // 外插失敗不代表極限不存在：x²cos(5/x)、x⌊3/x⌋ 這種被夾住的振盪，
    // 函數在任何一個小鄰域裡都在跳，沒有可以外插的漸近展開 —— 但極限確實存在。
    // 這裡直接做「夾擠」的數值版：一圈一圈往目標逼近，量每一圈的最大最小值。
    // 圈內的擺幅要縮到可忽略，而且相鄰兩圈的中心要對得上，才算數。
    const squeezed = squeezeLimit(f, target, spec.dir);
    if (Number.isFinite(squeezed)) return squeezed;
    throw new Error((result && result.reason) || "極限算不出來");
  },

  // 慢慢收斂的數列極限。細節見 extrapolateSequence。
  seqLimit: (spec) => {
    const f = latex.compile(spec.f, [spec.v || "n"]);
    const result = spec.n0 ? extrapolateSequence(f, spec) : sequenceLimit(f);
    if (!Number.isFinite(result.value)) throw new Error(result.reason);
    return result.value;
  },

  /* ── 2026-09 微分深化包補的三條路徑 ───────────────────────────
     曲率、鏈鎖變率、價格彈性。共同原則跟前面一樣：驗算端只做數值微分，
     不重複作者的代數 —— 作者寫下的是一個數，這裡從 f 自己算一遍。 */

  // 曲率 κ = |f″|/(1+f′²)^{3/2}，kind: "radius" 時回半徑 1/κ
  curvature: (spec) => {
    const f = latex.compile(spec.f, ["x"]);
    const a = latex.compile(String(spec.at), [])();
    const d1 = numeric.derivative(f, a).value;
    const d2 = numeric.partial((x) => f(x), [a], 0, { order: 2 }).value;
    const kappa = Math.abs(d2) / Math.pow(1 + d1 * d1, 1.5);
    if (spec.kind === "radius") {
      if (!kappa) throw new Error("曲率是 0，曲率半徑無限大");
      return 1 / kappa;
    }
    return kappa;
  },

  // 鏈鎖變率：dy/dt = f′(x)·dx/dt。relatedRate 是反過來除的那一支
  // （已知 dV/dt 求 dr/dt）；這一支是正向的（已知 dx/dt 求 dθ/dt）。
  chainRate: (spec) => {
    const f = latex.compile(spec.f, [spec.v || "x"]);
    const at = latex.compile(String(spec.at), [])();
    const given = latex.compile(String(spec.given), [])();
    return numeric.derivative(f, at).value * given;
  },

  // 需求的價格彈性 E = −p·q′(p)/q(p)
  elasticity: (spec) => {
    const q = latex.compile(spec.f, [spec.v || "p"]);
    const at = latex.compile(String(spec.at), [])();
    const value = q(at);
    if (!value) throw new Error("需求量是 0，彈性沒有定義");
    return (-at * numeric.derivative(q, at).value) / value;
  },

  // 微分（誤差傳遞）df = f′(a)·dx
  differential: (spec) => {
    const f = latex.compile(spec.f, ["x"]);
    const a = latex.compile(String(spec.a), [])();
    const dx = latex.compile(String(spec.dx), [])();
    return numeric.derivative(f, a).value * dx;
  },

  /* ── 2026-09 微分平衡包補的六條路徑 ─────────────────────────────
     隱函數二階、參數式二階、臨界點／反曲點的位置、MVT 的 c、變上限積分的導數、
     f^{(n)}(0)。原則不變：驗算端只做數值微分、數值積分、掃描與求根，不重複作者的代數。 */

  // 隱函數的 d²y/dx²（或帶 rate 的相關變率 dy/dt = y′(x)·dx/dt）：
  // 一樣先用牛頓法解出 y(x)，再對它做數值（高階）微分
  implicitDeriv: (spec) => {
    const F = latex.compile(spec.F, ["x", "y"]);
    const x0 = latex.compile(String(spec.at[0]), [])();
    const y0 = latex.compile(String(spec.at[1]), [])();
    if (Math.abs(F(x0, y0)) > 1e-8) {
      throw new Error(`(${spec.at[0]}, ${spec.at[1]}) 不在曲線上，F = ${format(F(x0, y0))}`);
    }
    const solveY = (x) => {
      let y = y0;
      for (let i = 0; i < 200; i += 1) {
        const slope = numeric.derivative((t) => F(x, t), y).value;
        if (!Number.isFinite(slope) || slope === 0) break;
        const next = y - F(x, y) / slope;
        if (!Number.isFinite(next)) break;
        y = next;
        if (Math.abs(F(x, y)) < 1e-13) break;
      }
      return y;
    };
    const order = spec.order || 1;
    const value = numeric.derivative(solveY, x0, { order, h: order > 1 ? 1e-3 : undefined }).value;
    const rate = spec.rate === undefined ? 1 : latex.compile(String(spec.rate), [])();
    return value * rate;
  },

  // 參數式的 d²y/dx² = (d/dt (dy/dx)) / (dx/dt)：兩層都數值微分
  paramSecond: (spec) => {
    const x = latex.compile(spec.x, ["t"]);
    const y = latex.compile(spec.y, ["t"]);
    const at = latex.compile(String(spec.at), [])();
    const slope = (t) => numeric.derivative(y, t).value / numeric.derivative(x, t).value;
    return numeric.derivative(slope, at, { h: 1e-3 }).value / numeric.derivative(x, at).value;
  },

  // 臨界點（order 1）／反曲點（order 2）的位置：從 x0 出發用牛頓法解 f^{(order)}(x) = 0，導數一律數值取。
  // 名字不能叫 critical：set_interval_verify 已經用那個名字（答案是集合的版本）
  criticalPoint: (spec) => {
    const f = latex.compile(spec.f, ["x"]);
    const order = spec.order || 1;
    const g = (x) => numeric.derivative(f, x, { order, h: order > 1 ? 1e-3 : undefined }).value;
    let x = spec.x0 === undefined ? 1 : latex.compile(String(spec.x0), [])();
    for (let i = 0; i < 100; i += 1) {
      const slope = numeric.derivative(g, x, { h: 1e-3 }).value;
      if (!Number.isFinite(slope) || slope === 0) break;
      const next = x - g(x) / slope;
      if (!Number.isFinite(next)) break;
      if (Math.abs(next - x) < 1e-12) { x = next; break; }
      x = next;
    }
    if (Math.abs(g(x)) > 1e-6) throw new Error(`從 ${spec.x0} 出發找不到 f^(${order}) 的零點（停在 ${format(x)}，值 ${format(g(x))}）`);
    return x;
  },

  // 平均值定理的 c：在 (a, b) 上掃描 f′(c) − (f(b) − f(a))/(b − a) 的變號再二分；有多個時取 x0 附近的那一個
  mvtPoint: (spec) => {
    const f = latex.compile(spec.f, ["x"]);
    const a = latex.compile(String(spec.a), [])();
    const b = latex.compile(String(spec.b), [])();
    const target = (f(b) - f(a)) / (b - a);
    const g = (x) => numeric.derivative(f, x).value - target;
    const roots = [];
    const steps = 400;
    let previous = g(a + (b - a) / steps / 2);
    for (let k = 1; k <= steps; k += 1) {
      const x = a + ((b - a) * (k + 0.5)) / steps;
      if (x >= b) break;
      const value = g(x);
      if (Number.isFinite(previous) && Number.isFinite(value) && previous * value <= 0) {
        let lo = a + ((b - a) * (k - 0.5)) / steps; let hi = x; let glo = previous;
        for (let i = 0; i < 60; i += 1) { const m = (lo + hi) / 2; const gm = g(m); if (glo * gm <= 0) hi = m; else { lo = m; glo = gm; } }
        roots.push((lo + hi) / 2);
      }
      previous = value;
    }
    if (!roots.length) throw new Error("在 (a, b) 上找不到 f′(c) = 平均斜率 的 c");
    if (spec.x0 === undefined) return roots[0];
    const hint = latex.compile(String(spec.x0), [])();
    return roots.reduce((best, r) => (Math.abs(r - hint) < Math.abs(best - hint) ? r : best), roots[0]);
  },

  // 變上限積分 G(x) = ∫_{lo(x)}^{hi(x)} g(t) dt 在 x = at 的導數：先數值積分再數值微分，不用 FTC 公式
  ftcDeriv: (spec) => {
    // 被積函數也可以含 x（∫_0^x (x − t) e^t dt 這種 Leibniz 型）：G(x) 先算再微分，公式一條都不用
    const g = latex.compile(spec.g, [spec.v || "t", "x"]);
    const lo = latex.compile(String(spec.lo), ["x"]);
    const hi = latex.compile(String(spec.hi), ["x"]);
    const at = latex.compile(String(spec.at), [])();
    const G = (x) => numeric.integrate((t) => g(t, x), lo(x), hi(x)).value;
    return numeric.derivative(G, at, { h: 1e-3, order: spec.order || 1 }).value;
  },

  /* ── 讀圖的路徑（2026-09 圖形互動包）：折線頂點寫在題目資料裡，讀圖的答案由折線直接算 ── */
  // ∫_{from}^{to} 折線 dx（abs 取絕對值＝總路程）；base 是 f(from) 的起始值，給「由 f′ 圖求 f(b)」
  graphArea: (spec) => polylineIntegral(spec.pts, Number(spec.from), Number(spec.to), Boolean(spec.abs)) + (Number(spec.base) || 0),
  // 折線在 at 的值（也是 g′(at) = f(at) 這種 FTC 讀圖）
  graphValue: (spec) => polylineAt(spec.pts, Number(spec.at)),
  // 折線在 at 的斜率（線段內；at 落在頂點就丟錯——那一點不可微）
  graphSlope: (spec) => {
    const pts = spec.pts; const at = Number(spec.at);
    for (let i = 0; i + 1 < pts.length; i += 1) {
      if (at > pts[i][0] + 1e-9 && at < pts[i + 1][0] - 1e-9) return (pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]);
    }
    throw new Error("x = " + at + " 落在折線的頂點或範圍外，斜率沒有定義");
  },
  // 單側極限：沿著指定的那一段折線逼近 at（跳躍不連續的題各段是不同的 polyline）
  graphLimit: (spec) => {
    const pts = spec.pts; const at = Number(spec.at);
    const eps = 1e-9 * Math.max(1, Math.abs(at));
    const x = spec.side === "left" ? at - eps : at + eps;
    const value = polylineAt(pts, x);
    if (!Number.isFinite(value)) throw new Error("折線在 x = " + at + " 的" + (spec.side === "left" ? "左" : "右") + "側沒有定義");
    return value;
  },
  // 折線的極值位置：斜率變號的頂點；kind max 取由升轉降、min 取由降轉升；index 選第幾個
  graphExtremumX: (spec) => {
    const pts = spec.pts; const hits = [];
    for (let i = 1; i + 1 < pts.length; i += 1) {
      const before = (pts[i][1] - pts[i - 1][1]) / (pts[i][0] - pts[i - 1][0]);
      const after = (pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]);
      if (spec.kind === "max" ? (before > 0 && after < 0) : spec.kind === "min" ? (before < 0 && after > 0) : before * after < 0) hits.push(pts[i][0]);
    }
    if (!hits.length) throw new Error("折線沒有這種極值");
    return hits[spec.index || 0];
  },

  // 切線與法線的量：斜率、截距，全部由 f(a) 與數值的 f′(a) 算
  tangentNormal: (spec) => {
    const f = latex.compile(spec.f, ["x"]);
    const a = latex.compile(String(spec.a), [])();
    const fa = f(a);
    const slope = numeric.derivative(f, a).value;
    switch (spec.kind) {
      case "slope": return slope;
      case "yIntercept": return fa - a * slope;
      case "xIntercept": return a - fa / slope;
      case "normalSlope": return -1 / slope;
      case "normalYIntercept": return fa + a / slope;
      case "normalXIntercept": return a + fa * slope;
      default: throw new Error(`tangentNormal 不認得 kind = "${spec.kind}"`);
    }
  },

  // f^{(n)}(0)：在 [−r, r] 上做 Chebyshev 插值（DCT 取係數），把 Chebyshev 級數換成單項式係數，
  // 取 x^n 的係數乘 n!。解析函數在小圓盤上的 Chebyshev 展開指數收斂，n 到 10 都穩；
  // 反覆數值微分到 5 階以上就會被捨入誤差吃掉，所以不走那條
  derivAt0: (spec) => {
    const f = latex.compile(spec.f, ["x"]);
    const n = spec.n;
    const r = spec.r || 0.5;
    // N 不能大：Chebyshev → 單項式的換算係數長到 2^N，N = 96 時捨入誤差把 n = 7 的係數吃掉 0.3%；
    // 解析函數在 [−r, r] 上 24 項就到 1e-14，夠了
    const N = Math.max(24, 2 * n + 8);
    const coefficients = [];
    for (let k = 0; k < N; k += 1) {
      let sum = 0;
      for (let j = 0; j < N; j += 1) {
        const theta = (Math.PI * (j + 0.5)) / N;
        sum += f(r * Math.cos(theta)) * Math.cos(k * theta);
      }
      coefficients.push((2 * sum) / N);
    }
    coefficients[0] /= 2;
    // Chebyshev → 單項式：T_0 = 1、T_1 = u、T_{k+1} = 2u T_k − T_{k−1}，u = x/r
    let prev = [1]; let cur = [0, 1];
    const mono = new Array(N).fill(0);
    mono[0] += coefficients[0];
    for (let k = 1; k < N; k += 1) {
      cur.forEach((c, i) => { mono[i] += coefficients[k] * c; });
      const next = new Array(cur.length + 1).fill(0);
      cur.forEach((c, i) => { next[i + 1] += 2 * c; });
      prev.forEach((c, i) => { next[i] -= c; });
      prev = cur; cur = next;
    }
    // coef: true 回 Maclaurin 係數 f⁽ⁿ⁾(0)/n!（「xⁿ 的係數」這種問法）
    if (spec.coef) return mono[n] / Math.pow(r, n);
    let factorial = 1;
    for (let i = 2; i <= n; i += 1) factorial *= i;
    return (mono[n] / Math.pow(r, n)) * factorial;
  },

  /* ── 2026-09 分析學包補的六條路徑 ────────────────────────────
     上下確界、上下極限、ε-N 的第一個 N、ε-δ 的最大 δ、Lipschitz 常數，
     以及兩個「是非題」（一致連續、一致收斂）。
     原則跟前面一樣：驗算端只從定義出發做數值搜尋，不重複作者的推導 ——
     sup 就真的去掃，最大的 δ 就真的去二分，一致連續就真的去量振幅。 */

  // 集合的上／下確界。兩種集合：
  //   integer: true  → {a_n : n ∈ ℕ}，掃 n 到 N，再把「取不到但趨近」的極限一起算進來
  //                    （sup{1−1/n}=1 掃不到，但它確實是上確界）
  //   integer: false → {f(x) : x ∈ [a,b]}，密掃再局部加密
  // sup 是「掃到的最大值」與「極限／上極限」兩者取大 —— 這正是上確界的定義在數值上的樣子。
  extremeOf: (spec) => {
    const wantSup = (spec.kind || "sup") === "sup";
    const pick = (a, b) => (wantSup ? Math.max(a, b) : Math.min(a, b));
    const f = latex.compile(spec.f, [spec.v || (spec.integer === false ? "x" : "n")]);
    if (spec.integer === false) {
      const [a, b] = spec.range.map((value) => constant(value));
      let best = wantSup ? -Infinity : Infinity;
      let bestAt = a;
      const scan = (lo, hi, steps) => {
        for (let i = 0; i <= steps; i += 1) {
          const x = lo + ((hi - lo) * i) / steps;
          const value = f(x);
          if (!Number.isFinite(value)) continue;
          if (wantSup ? value > best : value < best) { best = value; bestAt = x; }
        }
      };
      scan(a, b, 200000);
      const span = (b - a) / 200000;
      scan(Math.max(a, bestAt - span), Math.min(b, bestAt + span), 20000);
      if (!Number.isFinite(best)) throw new Error("掃不到有限的極值");
      return best;
    }
    const N = Math.round(spec.n || 200000);
    let best = wantSup ? -Infinity : Infinity;
    for (let n = 1; n <= N; n += 1) {
      const value = f(n);
      if (Number.isFinite(value) && (wantSup ? value > best : value < best)) best = value;
    }
    if (!Number.isFinite(best)) throw new Error("數列掃不出有限的極值");
    // 尾端：極限（收斂數列）或上／下極限（震盪數列）也是候選人
    const tail = extrapolateSequence(f, { n0: 4000, levels: 7 });
    if (Number.isFinite(tail.value)) return pick(best, tail.value);
    const windowed = windowLimit(f, wantSup ? "max" : "min");
    return Number.isFinite(windowed) ? pick(best, windowed) : best;
  },

  // 上極限 / 下極限。窗口 [N, 2N] 的極值當作 N 的函數再外插 ——
  // 直接取一個窗口的極值會少掉收斂那一段（(−1)ⁿn/(n+1) 的窗口最大值是
  // 0.99999，跟 1 差 1e-5，相對誤差比不過）。
  limsup: (spec) => {
    const f = latex.compile(spec.f, [spec.v || "n"]);
    const kind = (spec.kind || "limsup") === "limsup" ? "max" : "min";
    const value = windowLimit(f, kind, spec.n0);
    if (Number.isFinite(value)) return value;
    // 外插失敗不一定是判不出來：sin n 的窗口極值隨 N 跳動（等分布是機率式的，
    // 不是漸近展開），外插在上面沒有意義 —— 但兩個差四倍的大窗口如果本來就
    // 對得上，那個值就是上極限。
    const direct = (N) => windowExtreme(f, N, kind);
    const small = direct(200000);
    const large = direct(800000);
    const scale = Math.max(1e-9, Math.abs(small), Math.abs(large));
    if (Number.isFinite(small) && Number.isFinite(large) && Math.abs(small - large) <= 1e-6 * scale) {
      return kind === "max" ? Math.max(small, large) : Math.min(small, large);
    }
    throw new Error(`上／下極限判不出來（窗口值 ${small} vs ${large}）`);
  },

  // ε-N：第一個讓 |a_n − L| 一直小於 ε 的 n。
  // f 寫成「誤差本身」（作者要自己寫出 |a_n − L|，那是題目的一部分不是答案）。
  // 「一直」很重要：只找第一次掉下去會被震盪的數列騙 —— 找到之後要再往後
  // 看一段，確認沒有跳回去。
  firstIndex: (spec) => {
    const f = latex.compile(spec.f, [spec.v || "n"]);
    const below = constant(spec.below);
    const limit = Math.round(spec.max || 5e6);
    const holds = (n) => {
      const value = f(n);
      return Number.isFinite(value) && value < below;
    };
    for (let n = 1; n <= limit; n += 1) {
      if (!holds(n)) continue;
      let steady = true;
      for (let k = 1; k <= 200 && steady; k += 1) steady = holds(n + k);
      if (steady) return n;
    }
    throw new Error(`掃到 n=${limit} 都沒有一直小於 ${below}`);
  },

  // ε-δ：讓 |f(x) − L| < ε 對 0 < |x − x₀| < δ 全部成立的最大 δ。
  // 左右各二分一次取小的那邊。這裡不解不等式 —— 解不等式是題目要做的事。
  maxDelta: (spec) => {
    const f = latex.compile(spec.f, [spec.v || "x"]);
    const x0 = constant(spec.at);
    const L = constant(spec.L);
    const eps = constant(spec.eps);
    const okAt = (x) => {
      const value = f(x);
      return Number.isFinite(value) && Math.abs(value - L) < eps;
    };
    // δ 之內的每一點都要成立，所以檢查整段而不是只檢查端點
    const okUpTo = (side, delta) => {
      const steps = 400;
      for (let i = 1; i <= steps; i += 1) {
        if (!okAt(x0 + side * delta * (i / steps))) return false;
      }
      return true;
    };
    const search = (side) => {
      let hi = 1e-6;
      while (hi < 1e7 && okUpTo(side, hi)) hi *= 2;
      let lo = hi / 2;
      for (let i = 0; i < 80; i += 1) {
        const mid = (lo + hi) / 2;
        if (okUpTo(side, mid)) lo = mid; else hi = mid;
      }
      return lo;
    };
    return Math.min(search(1), search(-1));
  },

  // 最佳（最小的）Lipschitz 常數 = sup|f′|。數值微分掃過整段，
  // 作者手推的 f′ 不參與。
  lipschitz: (spec) => {
    const f = latex.compile(spec.f, [spec.v || "x"]);
    const [a, b] = spec.range.map((value) => constant(value));
    const steps = Math.round(spec.n || 200000);
    let best = 0;
    for (let i = 0; i <= steps; i += 1) {
      const x = a + ((b - a) * i) / steps;
      const slope = numeric.derivative(f, x).value;
      if (Number.isFinite(slope)) best = Math.max(best, Math.abs(slope));
    }
    if (!(best > 0)) throw new Error("掃不到有限的斜率");
    return best;
  },

  // 一致連續（是非題）。量連續模數 ω(δ) = sup{|f(x)−f(y)| : |x−y| ≤ δ}：
  // δ 縮十倍，ω 也要跟著小下去才叫一致連續；ω 卡在那裡（1/x 在 0 附近、
  // x² 在無窮遠）就是反例存在。判不出來就說判不出來，不猜。
  uniformContinuity: (spec) => {
    const f = latex.compile(spec.f, [spec.v || "x"]);
    const a = constant(spec.range[0]);
    // 無界定義域（[a,∞)）不能只掃一段固定的範圍：x² 在任何有界閉區間上都
    // 是一致連續的，它的反例住在「x 大到 2xδ 不是小量」的地方。所以掃描範圍
    // 跟著 δ 走 —— δ 縮十倍，就往外看十倍遠。這樣 ω(δ) 才是整條半線上的振幅。
    const unbounded = spec.range[1] === "inf";
    const fixedB = unbounded ? Infinity : constant(spec.range[1]);
    const omega = (delta) => {
      const b = unbounded ? a + 10 / delta : fixedB;
      let worst = 0;
      const steps = 40000;
      for (let i = 0; i <= steps; i += 1) {
        // 取樣可以壓向左端：1/x 的麻煩在 0 附近，log 尺度才抓得到
        const t = i / steps;
        const x = a + (b - a) * (spec.log ? Math.pow(t, 3) : t);
        if (x + delta > b) continue;
        const left = f(x);
        const right = f(x + delta);
        if (!Number.isFinite(left) || !Number.isFinite(right)) continue;
        worst = Math.max(worst, Math.abs(right - left));
      }
      return worst;
    };
    const coarse = omega(1e-2);
    const fine = omega(1e-4);
    const finer = omega(1e-6);
    // 一致連續：ω 隨 δ 一路掉下去（每縮 100 倍至少掉一個數量級），而且最後很小
    if (finer < fine / 5 && fine < coarse / 5 && finer < 1e-2) return { __claim: true };

    // 不一致連續：δ 縮了 10⁴ 倍 ω 幾乎沒動，或者 δ 都到 10⁻⁶ 了振幅還是 O(1) 以上
    // （e^x 在無窮遠的振幅會直接溢位 —— 那不是判不出來，那是反例大到爆表）
    if (finer > coarse / 5 || finer > 1) return { __claim: false };
    throw new Error(`連續模數判不出來：ω(1e-2)=${coarse}, ω(1e-4)=${fine}, ω(1e-6)=${finer}`);
  },

  // 答案是一個**函數**的題（2026-09 講次隨堂包補）。
  //
  // 前面的路徑都回一個數，runExplicit 拿 compileAnswer([]) 去比 —— 答案裡有 x、t、a
  // 就編不起來。課堂考卷上「求 y′」「求切線方程式」「以 a 表示」的題型很多，
  // 題幹又常帶「設…求…」的前言，自動辨識器接不到。這條補三種比法：
  //   kind: "deriv"      答案 ≡ ∂ⁿf/∂(wrt)（wrt 可以是陣列＝混合偏導），在多個點上數值微分比對
  //   kind: "antideriv"  答案′ ≡ f（常數差不管）
  //   cases: [...]       逐點比對：把 at 代進答案（d 給了就比答案對 d 的偏導），
  //                      跟巢狀的另一條驗算路徑（v）算出來的數比。「以 a 表示」的題
  //                      取幾組具體的 a 讓巢狀路徑算；切線取 x=0 的值與斜率兩點就定死。
  // 驗算端一律數值：導數由 f 數值微分，巢狀路徑各自獨立 —— 作者的代數一步都不重用。
  fn: (spec) => {
    const vars = spec.vars || ["x"];
    const tol = spec.tol || 1e-5;
    const near = (a, b, t) => Math.abs(a - b) <= t * Math.max(1, Math.abs(b));
    const defaultPoints = vars.length === 1
      ? [[0.37], [0.81], [1.23], [1.77], [2.41], [-0.63], [-1.29], [3.13]]
      : [[0.37, 0.81], [1.23, -0.44], [-0.71, 0.53], [0.92, 1.36], [1.61, 0.29], [-1.18, -0.86]]
        .map((p) => vars.map((_, i) => (i < p.length ? p[i] : 0.5 + 0.17 * i)));
    const points = (spec.pts || defaultPoints).map((p) => p.map(constant));
    return { __fnCheck: (compileAnswer) => {
      const answer = compileAnswer(vars);
      const method = "verify:fn";
      if (spec.kind === "deriv" || spec.kind === "antideriv") {
        const f = latex.compile(spec.f, vars);
        const chain = [].concat(spec.wrt || vars[0]).map((name) => vars.indexOf(name));
        if (chain.some((i) => i < 0)) throw new Error(`fn.wrt 不在 vars 裡：${spec.wrt}`);
        const order = spec.order || 1;
        // 混合偏導：外層再對內層的數值偏導做一次中央差分（h=1e-3，誤差 O(h²)）
        const derivAt = (fn, point, steps) => {
          if (steps.length === 1) {
            return numeric.partial((...args) => fn(...args), point, steps[0], { order }).value;
          }
          const h = 1e-3;
          const last = steps[steps.length - 1];
          const shifted = (delta) => point.map((value, i) => (i === last ? value + delta : value));
          const inner = steps.slice(0, -1);
          return (derivAt(fn, shifted(h), inner) - derivAt(fn, shifted(-h), inner)) / (2 * h);
        };
        const localTol = chain.length > 1 || order > 1 ? Math.max(tol, 1e-4) : tol;
        let checked = 0;
        for (const point of points) {
          const expected = spec.kind === "deriv" ? derivAt(f, point, chain) : f(...point);
          const actual = spec.kind === "deriv" ? answer(...point) : derivAt(answer, point, chain);
          if (!Number.isFinite(expected) || !Number.isFinite(actual)) continue;
          if (!near(actual, expected, localTol)) {
            return { status: "mismatch", method, detail: `在 (${point.map(format).join(", ")}) 答案${spec.kind === "antideriv" ? "的導數" : ""}給 ${format(actual)}，獨立算出來是 ${format(expected)}`, actual, expected };
          }
          checked += 1;
        }
        if (checked < 3) return { status: "unverified", reason: `可用的取樣點只有 ${checked} 個` };
        return { status: "ok", method, detail: `${spec.kind === "deriv" ? "答案 ≡ 數值導數" : "答案的導數 ≡ 被積函數"}（比對 ${checked} 點）` };
      }
      if (!Array.isArray(spec.cases) || !spec.cases.length) throw new Error("fn 要給 kind（deriv/antideriv）或 cases");
      spec.cases.forEach((entry) => {
        if (!entry.v || entry.v.m === "fn") throw new Error("fn.cases 的 v 要是另一條數值路徑");
      });
      for (const entry of spec.cases) {
        const point = vars.map((name) => {
          if (!entry.at || entry.at[name] === undefined) throw new Error(`fn.cases 少了 ${name} 的值`);
          return constant(entry.at[name]);
        });
        const expected = EXPLICIT_METHODS[entry.v.m](entry.v);
        if (!Number.isFinite(expected)) return { status: "unverified", reason: `巢狀路徑 ${entry.v.m} 算出 ${expected}` };
        const actual = entry.d
          ? numeric.partial((...args) => answer(...args), point, vars.indexOf(entry.d)).value
          : answer(...point);
        if (!Number.isFinite(actual)) return { status: "error", method, reason: `答案在 (${point.map(format).join(", ")}) 求值得到 ${actual}` };
        if (!near(actual, expected, entry.tol || tol)) {
          return { status: "mismatch", method, detail: `在 (${point.map(format).join(", ")}) 答案${entry.d ? "對 " + entry.d + " 的偏導" : ""}給 ${format(actual)}，${entry.v.m} 算出來是 ${format(expected)}`, actual, expected };
        }
      }
      return { status: "ok", method, detail: `${spec.cases.length} 組代入值都對上巢狀路徑` };
    } };
  },

  // 向量場與座標變換的「一點上的線性代數」（2026-10 高曝光題補）。
  //
  // 散度、旋度分量、Jacobian 行列式：自動辨識器只接 ⟨…⟩ 寫法、而且只接答案是常數的題；
  // 題幹寫成 (P, Q, R)、答案是 x,y,z 的式子、或是「r=u+v, s=uv, u=x+y…」這種連鎖寫法就接不到。
  // 驗算端只做數值偏導再組合 —— 不用 det(AB)=det A·det B，也不先化簡。
  //   { m: "vecField", op: "div" | "curl" | "jacobian", F: [...], vars?: [...],
  //     comp?: 0|1|2（curl 的第幾個分量，預設 z）,
  //     inner?: [...], over?: [...]（F 寫在 over 變數上，inner 把 vars 映到 over：先合成再微分）,
  //     inverse?: true（回 1/det：題目問反向變換的 Jacobian，驗算端只會算正向）, abs?: true,
  //     at?: [...]（給了回一個數；沒給時答案是函數就逐點比，答案是數就要求在取樣點上是常數） }
  vecField: (spec) => {
    const op = spec.op;
    const vars = spec.vars || (op === "jacobian" ? ["x", "y"] : ["x", "y", "z"]);
    const over = spec.inner ? (spec.over || ["u", "v", "w"].slice(0, spec.F.length)) : vars;
    const outer = spec.F.map((tex) => latex.compile(String(tex), over));
    const inner = spec.inner ? spec.inner.map((tex) => latex.compile(String(tex), vars)) : null;
    const comps = outer.map((g) => (inner ? (...args) => g(...inner.map((h) => h(...args))) : g));
    const d = (fn, pt, i) => numeric.partial((...a) => fn(...a), pt, i).value;
    const evaluate = (pt) => {
      if (op === "div") {
        if (comps.length !== vars.length) throw new Error("vecField.div：分量數要等於變數數");
        return comps.reduce((sum, fn, i) => sum + d(fn, pt, i), 0);
      }
      if (op === "curl") {
        if (comps.length !== 3 || vars.length !== 3) throw new Error("vecField.curl 只接三維場");
        const k = spec.comp === undefined ? 2 : spec.comp;
        const [i, j] = [[1, 2], [2, 0], [0, 1]][k];
        return d(comps[j], pt, i) - d(comps[i], pt, j);
      }
      if (op === "jacobian") {
        if (comps.length !== vars.length) throw new Error("vecField.jacobian：要是方陣");
        const M = comps.map((fn) => vars.map((_, i) => d(fn, pt, i)));
        let det;
        if (M.length === 2) det = M[0][0] * M[1][1] - M[0][1] * M[1][0];
        else if (M.length === 3) {
          det = M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1])
            - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0])
            + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
        } else throw new Error("vecField.jacobian 只接 2×2、3×3");
        if (spec.inverse) det = 1 / det;
        return spec.abs ? Math.abs(det) : det;
      }
      throw new Error(`vecField 不認得 op = ${op}`);
    };
    const defaultPoints = vars.length === 2
      ? [[0.7, 0.4], [1.3, -0.6], [-0.8, 1.2], [0.5, 1.7], [1.9, 0.3]]
      : [[0.7, 0.4, 1.1], [1.3, -0.6, 0.5], [-0.8, 1.2, -0.4], [0.5, 0.9, 1.7], [1.6, 0.3, -1.2]];
    const points = (spec.pts || defaultPoints).map((p) => p.map(constant));
    if (spec.at !== undefined) return evaluate(spec.at.map(constant));
    return { __fnCheck: (compileAnswer) => {
      const method = "verify:vecField";
      let answer;
      try { answer = compileAnswer(vars); } catch (_error) { answer = null; }
      const constantAnswer = (() => { try { return compileAnswer([])(); } catch (_error) { return Number.NaN; } })();
      if (Number.isFinite(constantAnswer)) {
        // 答案是一個數：取樣點上要真的是常數，不然題目少給了點
        const value = constantOver(evaluate, points, 1e-4);
        if (!Number.isFinite(value)) return { status: "unverified", reason: `${op} 在取樣點上不是常數，但答案是單一數值` };
        return compareNumbers(method, constantAnswer, Math.abs(value) < 1e-6 ? 0 : value, spec.tol || 1e-5);
      }
      if (!answer) return { status: "error", method, reason: "答案編不起來" };
      for (const pt of points) {
        const expected = evaluate(pt);
        const actual = answer(...pt);
        if (!Number.isFinite(expected) || !Number.isFinite(actual)) continue;
        if (Math.abs(actual - expected) > (spec.tol || 1e-5) * Math.max(1, Math.abs(expected))) {
          return { status: "mismatch", method, detail: `在 (${pt.map(format).join(", ")}) 答案給 ${format(actual)}，數值 ${op} 是 ${format(expected)}`, actual, expected };
        }
      }
      return { status: "ok", method, detail: `答案 ≡ 數值 ${op}（比對 ${points.length} 點）` };
    } };
  },

  // 複變（2026-10 高曝光題補）。latex.compile 只有實數，這裡帶一個小小的複數求值器
  // （語法：數字、i、z、+ − * / ^、括號、exp/sin/cos/log，隱式乘法可）。
  //   op: "value"        f(at) 的 part；沒給 at 時 z=x+iy，答案是 x,y 的式子逐點比
  //       "deriv"        f′(at)：複數中央差分（實方向）
  //       "contour"      (1/2πi)∮_{|z−center|=radius} f dz：圓上梯形法（週期解析函數指數收斂）；
  //                      留數就是在極點周圍取小圓，Laurent 的 z⁻¹ 係數也是 —— 不展開、不套公式
  //       "jacobian"     把 f 看成 (x,y)↦(Re f, Im f) 的實映射，數值偏導取行列式
  //       "laplacianRe"  Δ(Re f) 在取樣點上（要是常數）
  //   part: "re" | "im" | "abs"（預設 re）
  complex: (spec) => {
    const f = compileComplex(String(spec.f));
    const take = (w) => (spec.part === "im" ? w[1] : spec.part === "abs" ? Math.hypot(w[0], w[1]) : w[0]);
    const op = spec.op || "value";
    const point = (tex) => compileComplex(String(tex))([0, 0]);
    const samples = [[0.7, 0.4], [1.3, -0.6], [-0.8, 1.2], [0.5, 1.7], [1.9, 0.3]];
    const reAt = (x, y) => f([x, y])[0];
    const imAt = (x, y) => f([x, y])[1];
    const d = (fn, x, y, which) => numeric.partial((a, b) => fn(a, b), [x, y], which).value;
    if (op === "value" && spec.at !== undefined) return take(f(point(spec.at)));
    if (op === "deriv") {
      const z0 = point(spec.at);
      const h = 1e-5;
      const up = f([z0[0] + h, z0[1]]);
      const dn = f([z0[0] - h, z0[1]]);
      return take([(up[0] - dn[0]) / (2 * h), (up[1] - dn[1]) / (2 * h)]);
    }
    if (op === "contour") {
      const c = point(spec.center === undefined ? 0 : spec.center);
      const R = constant(spec.radius);
      const N = 4096;
      let re = 0;
      let im = 0;
      for (let k = 0; k < N; k += 1) {
        const t = (2 * Math.PI * k) / N;
        const e = [R * Math.cos(t), R * Math.sin(t)];
        const w = f([c[0] + e[0], c[1] + e[1]]);
        // f·dz/(2πi) = f · (iRe^{it} dt)/(2πi) = f · Re^{it} · dt/(2π)
        re += (w[0] * e[0] - w[1] * e[1]) / N;
        im += (w[0] * e[1] + w[1] * e[0]) / N;
      }
      return take([re, im]);
    }
    if (op === "laplacianRe") {
      const h = 1e-3;
      const lap = ([x, y]) => (reAt(x + h, y) - 2 * reAt(x, y) + reAt(x - h, y)
        + reAt(x, y + h) - 2 * reAt(x, y) + reAt(x, y - h)) / (h * h);
      const value = constantOver(lap, samples, 1e-3);
      if (!Number.isFinite(value)) throw new Error("Δ Re f 在取樣點上不是常數");
      return Math.abs(value) < 5e-3 ? 0 : value;
    }
    const pointwise = op === "jacobian"
      ? ([x, y]) => d(reAt, x, y, 0) * d(imAt, x, y, 1) - d(reAt, x, y, 1) * d(imAt, x, y, 0)
      : ([x, y]) => take(f([x, y]));
    if (op !== "jacobian" && op !== "value") throw new Error(`complex 不認得 op = ${op}`);
    return { __fnCheck: (compileAnswer) => {
      const method = "verify:complex";
      const answer = compileAnswer(["x", "y"]);
      for (const pt of samples) {
        const expected = pointwise(pt);
        const actual = answer(...pt);
        if (Math.abs(actual - expected) > (spec.tol || 1e-5) * Math.max(1, Math.abs(expected))) {
          return { status: "mismatch", method, detail: `在 (${pt.map(format).join(", ")}) 答案給 ${format(actual)}，複數求值是 ${format(expected)}`, actual, expected };
        }
      }
      return { status: "ok", method, detail: `答案 ≡ 複數求值（比對 ${samples.length} 點）` };
    } };
  },

  // 一致收斂（是非題）。算 ‖f_n − g‖ = sup_x |f_n(x) − g(x)|，
  // n 一路變大看它有沒有趨近 0。g 是逐點極限函數，由題目給。
  uniformConvergence: (spec) => {
    const fn = latex.compile(spec.f, ["n", spec.v || "x"]);
    const g = latex.compile(String(spec.limit), [spec.v || "x"]);
    const [a, b] = spec.range.map((value) => constant(value));
    const supDiff = (n) => {
      let worst = 0;
      const steps = 40000;
      for (let i = 0; i <= steps; i += 1) {
        const x = a + ((b - a) * i) / steps;
        const diff = Math.abs(fn(n, x) - g(x));
        if (Number.isFinite(diff)) worst = Math.max(worst, diff);
      }
      return worst;
    };
    const norms = [8, 64, 512, 4096].map(supDiff);
    if (norms.some((value) => !Number.isFinite(value))) throw new Error("sup 範數算不出來");
    if (norms[3] < 1e-3 && norms[3] < norms[0] / 10) return { __claim: true };
    if (norms[3] > norms[0] / 5) return { __claim: false };
    throw new Error(`sup 範數的走向判不出來：${norms.map((v) => v.toPrecision(3)).join(" → ")}`);
  },

  /* ── 2026-10 高曝光題補的四條路徑 ─────────────────────────────
     講次隨堂包裡被課程推薦、又進固定考卷的題，有一大半是選擇題或「收斂／發散」
     判斷，原本一題都驗不了。這四條補的是「把題幹翻成數值問題」時缺的零件，
     驗算端仍然只做數值微分、數值積分、牛頓法 —— 作者的代數一步都不重用。 */

  // 瑕積分收不收斂（是非題）。{ m, f, v?, a, b("inf" 可), sing?: [內部或端點的奇異點] }
  //
  // 做法：把區間在奇異點與 ±∞ 切開，每一個「壞端點」都往它逼近一個十倍一個十倍地積
  // （∞ 端：[B·10ʲ, B·10ʲ⁺¹]；有限奇異點 s：[s+h·10⁻ʲ⁻¹, s+h·10⁻ʲ]），看每一段的積分量 dⱼ
  // 怎麼變。冪次型的尾巴 dⱼ 是等比的：比值 ρ ≤ 0.9 而且沒有往 1 爬 → 收斂；
  // ρ ≥ 0.99（1/x 的 ρ 恰好是 1）→ 發散。中間的（對數型、邊緣冪次）一律判不出來 ——
  // ∫dx/(x ln x) 的 ρ 是 k/(k+1)，只看單一比值會誤判成收斂，所以要求比值不往上爬。
  improperConverges: (spec) => {
    const v = spec.v || "x";
    const f = latex.compile(spec.f, [v]);
    const end = (value) => {
      const raw = String(value).trim();
      if (/^-?inf(inity)?$/i.test(raw)) return raw.startsWith("-") ? -Infinity : Infinity;
      return constant(value);
    };
    const a = end(spec.a);
    const b = end(spec.b);
    if (!(b > a)) throw new Error("improperConverges 要 a < b");
    const sing = (spec.sing || []).map(constant).filter((s) => s >= a && s <= b);
    // 5 點 Gauss–Legendre 的複合版：段數跟著長度走，振盪的被積函數（cos x / x）才積得準
    const GL = [[0, 128 / 225], [-0.5384693101056831, 0.4786286704993665], [0.5384693101056831, 0.4786286704993665],
      [-0.906179845938664, 0.2369268850561891], [0.906179845938664, 0.2369268850561891]];
    const chunk = (lo, hi, segments) => {
      const total = numeric.createSum();
      const h = (hi - lo) / segments;
      for (let i = 0; i < segments; i += 1) {
        const mid = lo + (i + 0.5) * h;
        for (const [node, weight] of GL) {
          const value = f(mid + (node * h) / 2);
          if (!Number.isFinite(value)) throw new Error(`被積函數在 ${format(mid + (node * h) / 2)} 不是有限值`);
          total.add(weight * value * h / 2);
        }
      }
      return total.value;
    };
    // 一個壞端點 → 一串十倍尺度的積分量
    const decades = (kind, anchor, side, room) => {
      const out = [];
      if (kind === "inf") {
        const base = Math.max(10, Math.abs(anchor) * 10);
        for (let j = 0; j < 4; j += 1) {
          const lo = side * base * Math.pow(10, j);
          const hi = side * base * Math.pow(10, j + 1);
          // 每段寬 2：5 點 Gauss 對週期 2π 的 cos 仍然準到 1e-6 以下
          const segments = Math.min(1e6, Math.max(400, Math.ceil(Math.abs(hi - lo) / 2)));
          out.push(Math.abs(chunk(Math.min(lo, hi), Math.max(lo, hi), segments)));
        }
      } else {
        const h = Math.min(1, room) / 10;
        for (let j = 0; j < 9; j += 1) {
          const near = anchor + side * h * Math.pow(10, -j - 1);
          const far = anchor + side * h * Math.pow(10, -j);
          out.push(Math.abs(chunk(Math.min(near, far), Math.max(near, far), 400)));
        }
      }
      return out;
    };
    const judge = (d) => {
      const first = d[0];
      if (!(first > 0)) throw new Error("第一個尺度的積分量就是 0，判不出來");
      if (d[d.length - 1] < 1e-13 * first) return true;
      const ratios = [];
      for (let i = 1; i < d.length; i += 1) ratios.push(d[i] / d[i - 1]);
      const tail = ratios.slice(-3);
      if (tail.every((r) => r >= 0.99)) return false;
      if (tail.every((r) => r <= 0.9) && tail[2] <= tail[0] + 0.02) return true;
      return null;
    };
    const ends = [];
    const points = [a, ...sing.filter((s) => s > a && s < b), b];
    for (let i = 0; i + 1 < points.length; i += 1) {
      const lo = points[i];
      const hi = points[i + 1];
      const room = Number.isFinite(lo) && Number.isFinite(hi) ? (hi - lo) / 2 : 1;
      if (!Number.isFinite(lo)) ends.push(["inf", Number.isFinite(hi) ? hi : 0, -1, room]);
      else if (sing.includes(lo)) ends.push(["pt", lo, 1, room]);
      if (!Number.isFinite(hi)) ends.push(["inf", Number.isFinite(lo) ? lo : 0, 1, room]);
      else if (sing.includes(hi)) ends.push(["pt", hi, -1, room]);
    }
    if (!ends.length) throw new Error("沒有無窮端點也沒有宣告奇異點 —— 這不是瑕積分");
    const verdicts = ends.map((e) => judge(decades(...e)));
    if (verdicts.includes(false)) return { __claim: false };
    if (verdicts.every((x) => x === true)) return { __claim: true };
    throw new Error("十倍尺度的積分量走向判不出來（可能是對數型的邊緣情形）");
  },

  // 把幾條巢狀路徑算出的數代進一個式子：{ m, f, with: { 名稱: 另一條路徑 } }。
  // 用在「先解出 θ 再求 r」「行列式的四個偏導」這種要兩步的題 ——
  // 每一步都是獨立的數值路徑，外層只負責組合，不准把答案寫進 f。
  let: (spec) => {
    const names = Object.keys(spec.with || {});
    if (!names.length) throw new Error("let 要給 with");
    const values = names.map((name) => {
      const inner = spec.with[name];
      if (!inner || !EXPLICIT_METHODS[inner.m] || inner.m === "choice") throw new Error(`let.with.${name} 不是可用的數值路徑`);
      const value = EXPLICIT_METHODS[inner.m](inner);
      if (!Number.isFinite(value)) throw new Error(`let.with.${name} 算出 ${value}`);
      return value;
    });
    return latex.compile(spec.f, names)(...values);
  },

  // 多變數駐點：數值梯度＋數值 Hessian 的牛頓法。{ m, f, vars, x0, out?: "value" | 變數名 }
  // 鞍點也找得到（梯度下降找不到鞍點）。收斂不了就丟錯，不回傳半路的值。
  stationary: (spec) => {
    const vars = spec.vars || ["x", "y"];
    const f = latex.compile(spec.f, vars);
    let point = spec.x0.map(constant);
    const grad = (p) => p.map((_, i) => numeric.partial((...args) => f(...args), p, i).value);
    const h = 1e-4;
    for (let iteration = 0; iteration < 60; iteration += 1) {
      const g = grad(point);
      if (Math.hypot(...g) < 1e-10) break;
      // Hessian 一欄一欄用梯度的中央差分
      const H = point.map((_, j) => {
        const up = grad(point.map((value, k) => (k === j ? value + h : value)));
        const down = grad(point.map((value, k) => (k === j ? value - h : value)));
        return up.map((u, i) => (u - down[i]) / (2 * h));
      });
      // 解 H·δ = −g（高斯消去，部分選主元）
      const n = point.length;
      const M = H.map((col, i) => H.map((c) => c[i]).concat(-g[i]));
      for (let c = 0; c < n; c += 1) {
        let pivot = c;
        for (let r = c + 1; r < n; r += 1) if (Math.abs(M[r][c]) > Math.abs(M[pivot][c])) pivot = r;
        [M[c], M[pivot]] = [M[pivot], M[c]];
        if (Math.abs(M[c][c]) < 1e-12) throw new Error("Hessian 退化，牛頓法走不下去");
        for (let r = 0; r < n; r += 1) {
          if (r === c) continue;
          const factor = M[r][c] / M[c][c];
          for (let k = c; k <= n; k += 1) M[r][k] -= factor * M[c][k];
        }
      }
      point = point.map((value, i) => value + M[i][n] / M[i][i]);
    }
    const residual = Math.hypot(...grad(point));
    if (!(residual < 1e-7)) throw new Error(`從 (${spec.x0.join(", ")}) 出發找不到駐點（梯度還有 ${format(residual)}）`);
    if (spec.out === undefined || spec.out === "value") return f(...point);
    const index = vars.indexOf(spec.out);
    if (index < 0) throw new Error(`stationary.out 不在 vars 裡：${spec.out}`);
    return point[index];
  },

  // 選擇題／填一句話的題：每個選項各自翻成數值條件，算完再看「成立的是哪一個」。
  //   { m: "choice", pick?: "true"|"false", options: [{ say: "選項原文", given?: [條件…], all: [條件…] } | { say, unknown: "為什麼判不了" }] }
  //   條件：{ v: 數值路徑, eq|ne|lt|gt|le|ge: 數／LaTeX／另一條路徑, tol? } 或 { v: 是非路徑, claim: true|false }
  //   given：反例的前提（「1/n → 0」）。前提要先被正面算出來，all 的判定才算數。
  // pick: "false" 用在「下列何者錯誤」。選項要把答案與所有誘答都列到 ——
  // 少列一個就等於沒檢查它。算不出來的條件是「不知道」，不是「不成立」。
  // 過關只有兩種方式：答案那一項被**正面**判定成立（而且沒有別項也成立），
  // 或者答案是定理本身（unknown）而其餘每一個誘答都被反例**正面**推翻 —— 刪去法。
  choice: (spec) => {
    if (!Array.isArray(spec.options) || !spec.options.length) throw new Error("choice 至少要一個選項");
    const wanted = (spec.pick || "true") !== "false";
    const number = (value) => {
      if (value && typeof value === "object") {
        if (!EXPLICIT_METHODS[value.m] || value.m === "choice") throw new Error(`不認得的巢狀路徑 ${value.m}`);
        return EXPLICIT_METHODS[value.m](value);
      }
      return constant(value);
    };
    const evalCond = (cond) => {
      try {
        if (!cond.v || !EXPLICIT_METHODS[cond.v.m] || cond.v.m === "choice") throw new Error("條件要有 v（另一條路徑）");
        const value = EXPLICIT_METHODS[cond.v.m](cond.v);
        if ("claim" in cond) {
          if (!value || typeof value !== "object" || !("__claim" in value)) throw new Error(`${cond.v.m} 不是是非路徑`);
          return Boolean(value.__claim) === Boolean(cond.claim);
        }
        if (!Number.isFinite(value)) return null;
        const ops = ["eq", "ne", "lt", "gt", "le", "ge"].filter((op) => op in cond);
        if (ops.length !== 1) throw new Error("條件要剛好一個比較（eq/ne/lt/gt/le/ge）");
        const op = ops[0];
        const target = number(cond[op]);
        if (!Number.isFinite(target)) return null;
        const scale = Math.max(1, Math.abs(target));
        const tol = (cond.tol || 1e-6) * scale;
        if (op === "eq") return Math.abs(value - target) <= tol;
        // 「不等於」要看到明顯的差距才算數，數值雜訊不能當成不相等的證據
        if (op === "ne") return Math.abs(value - target) > Math.max(tol, 1e-3 * scale);
        if (op === "lt") return value < target - tol;
        if (op === "gt") return value > target + tol;
        if (op === "le") return value <= target + tol;
        return value >= target - tol;
      } catch (error) {
        if (/條件要|不是是非路徑|不認得的巢狀/.test(error.message)) throw error;
        return null;
      }
    };
    return { __choiceCheck: (problem) => {
      const norm = (text) => String(text == null ? "" : text).replace(/\s+/g, "");
      const says = problem.answerKind === "text"
        ? String(problem.canonical || (problem.answers || [])[0] || "")
        : String(problem.answer == null ? "" : problem.answer);
      const listed = new Set(spec.options.map((option) => norm(option.say)));
      const required = [says, ...(problem.distractors || [])];
      const missing = required.filter((text) => !listed.has(norm(text)));
      if (missing.length) return { status: "error", reason: `choice 沒有列到選項：${missing.join("／")}` };
      const verdicts = spec.options.map((option) => {
        if (option.unknown) return { say: option.say, verdict: null, why: option.unknown };
        if (option.given && !option.given.map(evalCond).every((r) => r === true)) return { say: option.say, verdict: null };
        const conds = option.all || [option];
        const results = conds.map(evalCond);
        const verdict = results.includes(false) ? false : results.every((r) => r === true) ? true : null;
        return { say: option.say, verdict };
      });
      const mine = verdicts.find((entry) => norm(entry.say) === norm(says));
      const rest = verdicts.filter((entry) => entry !== mine);
      const others = rest.filter((entry) => entry.verdict === wanted);
      const word = wanted ? "成立" : "不成立";
      if (others.length) {
        return { status: "mismatch", method: "verify:choice", detail: `數值上「${others.map((e) => e.say).join("／")}」${word}，答案卻是「${says}」` };
      }
      if (mine.verdict === wanted) {
        const decided = verdicts.filter((entry) => entry.verdict !== null).length;
        return { status: "ok", method: "verify:choice", detail: `只有「${says}」${word}（${decided}/${verdicts.length} 個選項有判定）` };
      }
      if (mine.verdict === null && rest.length && rest.every((entry) => entry.verdict === !wanted)) {
        return { status: "ok", method: "verify:choice", detail: `其餘 ${rest.length} 個選項都被數值反例推翻，剩下「${says}」（刪去法）` };
      }
      if (mine.verdict === !wanted) {
        return { status: "mismatch", method: "verify:choice", detail: `答案「${says}」數值上${wanted ? "不成立" : "成立"}` };
      }
      return { status: "unverified", reason: `答案「${says}」的條件算不出來` };
    } };
  }
};

/* ── 向量場的微分算子與「保守場求參數」（2026-10 補）──────────────
   題幹寫成 ∇·(fF)、∇×F 這種自動辨識器讀不到的組合時用。
   驗算端只做數值偏導（中央差分），不套乘積法則、不套任何恆等式。 */
Object.assign(EXPLICIT_METHODS, {
  // op: "div"（散度）／"curl"（2D 純量旋度 Q_x − P_y，3D 給旋度的長度）。
  // scale 可選：純量場 f，算的是 f·F 的散度／旋度（逐點相乘是題幹的重述）。
  fieldOp: (spec) => {
    const vars = spec.vars || (spec.F.length === 3 ? ["x", "y", "z"] : ["x", "y"]);
    if (spec.F.length !== vars.length) throw new Error("fieldOp：F 的分量數要跟變數數一樣");
    const scale = spec.scale !== undefined ? latex.compile(String(spec.scale), vars) : () => 1;
    const comps = spec.F.map((tex) => latex.compile(String(tex), vars));
    const G = comps.map((c) => (...a) => scale(...a) * c(...a));
    const point = spec.at.map(constant);
    const d = (i, j) => numeric.partial((...a) => G[i](...a), point, j).value;
    if (spec.op === "div") return G.reduce((sum, _, i) => sum + d(i, i), 0);
    if (spec.op === "curl") {
      if (vars.length === 2) return d(1, 0) - d(0, 1);
      return Math.hypot(d(2, 1) - d(1, 2), d(0, 2) - d(2, 0), d(1, 0) - d(0, 1));
    }
    throw new Error(`fieldOp：不認得的 op = "${spec.op}"`);
  },

  // F 裡帶一個參數（預設 a），求讓 F 成為保守場（旋度處處為零）的參數值。
  // 做法：在幾個取樣點上數值算旋度，當成參數的函數；取 a=0、a=1 兩組做最小平方
  // 解出 a*，再回頭確認 a* 時每個取樣點的旋度真的 ≈ 0 —— 確認不過（旋度不是
  // 參數的一次式、或根本沒有讓它保守的值）就回 NaN，交給上層判 unverified。
  conservativeParam: (spec) => {
    const vars = spec.F.length === 3 ? ["x", "y", "z"] : ["x", "y"];
    const param = spec.param || "a";
    const comps = spec.F.map((tex) => latex.compile(String(tex), [...vars, param]));
    const points = (spec.pts || [[0.37, 0.81, 0.53], [1.23, -0.44, 0.92], [-0.71, 0.53, -1.18], [0.92, 1.36, 0.29]])
      .map((p) => p.slice(0, vars.length));
    const curlAt = (a) => points.flatMap((p) => {
      const d = (i, j) => numeric.partial((...x) => comps[i](...x, a), p, j).value;
      if (vars.length === 2) return [d(1, 0) - d(0, 1)];
      return [d(2, 1) - d(1, 2), d(0, 2) - d(2, 0), d(1, 0) - d(0, 1)];
    });
    const c0 = curlAt(0);
    const c1 = curlAt(1);
    const slope = c1.map((v, i) => v - c0[i]);
    const denom = slope.reduce((s, v) => s + v * v, 0);
    if (!(denom > 1e-12)) return NaN;
    const best = -c0.reduce((s, v, i) => s + v * slope[i], 0) / denom;
    const residual = Math.max(...curlAt(best).map(Math.abs));
    const size = Math.max(1, ...c0.map(Math.abs), ...c1.map(Math.abs));
    return residual <= 1e-6 * size ? best : NaN;
  }
});

/* ── 實根個數（2026-10 經典題型擴充）──────────────────────────
   「方程式 e^x = 3x 有幾個實根」：解題者用單調性與極值數，驗算端不碰導數，
   只在 range 上密掃 f 的變號。f 寫成「左式 − 右式」是題幹的重述。
   切點（重根）不會變號，掃描會漏數 —— 所以 |f| 在某處掉到幾乎 0 卻沒變號時
   直接丟錯，判不了就說判不了，不回一個可能少一的數。
   range 要涵蓋所有的根：那是作者的責任（範圍外 f 的符號要一眼看得出來）。 */
Object.assign(EXPLICIT_METHODS, {
  rootCount: (spec) => {
    const f = latex.compile(spec.f, [spec.v || "x"]);
    const [a, b] = spec.range.map((value) => constant(value));
    const steps = spec.steps || 200000;
    let count = 0;
    let prev = null;
    let scale = 0;
    const samples = [];
    for (let i = 0; i <= steps; i += 1) {
      const x = a + ((b - a) * i) / steps;
      const value = f(x);
      if (!Number.isFinite(value)) { prev = null; samples.push(null); continue; }
      scale = Math.max(scale, Math.abs(value));
      samples.push(value);
      if (value === 0) { count += 1; prev = null; continue; }
      if (prev !== null && prev * value < 0) count += 1;
      prev = value;
    }
    // 切點偵測：兩側同號、中間 |f| 是局部極小而且掉到 scale 的 1e-6 以下。
    // 中間那一點的符號不看 —— 網格剛好踩在切點上時它是 0，捨入時它是極小的反號數
    // （後者會被上面數成兩次變號），兩種都要擋。
    const floor = 1e-6 * Math.max(1, scale);
    for (let i = 1; i < samples.length - 1; i += 1) {
      const [l, m, r] = [samples[i - 1], samples[i], samples[i + 1]];
      if (l === null || m === null || r === null) continue;
      if (l * r > 0 && Math.abs(m) <= Math.abs(l) && Math.abs(m) <= Math.abs(r) && Math.abs(m) < floor) {
        throw new Error(`在 x≈${format(a + ((b - a) * i) / steps)} 附近 f 幾乎碰到 0 卻不變號（可能是重根），數不準`);
      }
    }
    return count;
  }
});

// 窗口 [N, 2N] 的極值當 N 的函數再外插 —— 上／下極限的數值版。
// spec 裡的數字：已經是數就直接用。
// 不能一律丟給 latex 編譯器 —— String(0.0000001) 是 "1e-7"，而 LaTeX 裡的 e 是
// 尤拉數，那串會被讀成 1·e−7 = −4.28。一個誤差半徑因此變成負的下界，
// 掃描範圍整個跑掉，判定還「很有自信」地給了相反的答案。
function constant(value) {
  if (typeof value === "number") return value;
  return latex.compile(String(value), [])();
}

// 複數求值器（EXPLICIT_METHODS.complex 用）。複數是 [re, im]。
// 文法：expr = term (± term)*；term = unary ((*|/|隱式) unary)*；unary = −unary | power；
// power = atom (^ unary)?；atom = 數字 | i | z | x | y | π(pi) | e | fn(expr) | (expr)。
// 回傳 (z) => [re, im]；x、y 分別是 z 的實部與虛部（讓題幹寫成 x+iy 的也能直接抄）。
function compileComplex(source) {
  const C = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1]],
    mul: (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]],
    div: (a, b) => {
      const n = b[0] * b[0] + b[1] * b[1];
      return [(a[0] * b[0] + a[1] * b[1]) / n, (a[1] * b[0] - a[0] * b[1]) / n];
    },
    exp: (a) => [Math.exp(a[0]) * Math.cos(a[1]), Math.exp(a[0]) * Math.sin(a[1])],
    log: (a) => [Math.log(Math.hypot(a[0], a[1])), Math.atan2(a[1], a[0])]
  };
  C.sin = (a) => [Math.sin(a[0]) * Math.cosh(a[1]), Math.cos(a[0]) * Math.sinh(a[1])];
  C.cos = (a) => [Math.cos(a[0]) * Math.cosh(a[1]), -Math.sin(a[0]) * Math.sinh(a[1])];
  C.pow = (a, b) => {
    if (b[1] === 0 && Number.isInteger(b[0]) && Math.abs(b[0]) <= 64) {
      let out = [1, 0];
      for (let k = 0; k < Math.abs(b[0]); k += 1) out = C.mul(out, a);
      return b[0] < 0 ? C.div([1, 0], out) : out;
    }
    return C.exp(C.mul(b, C.log(a)));
  };
  const tokens = String(source).replace(/\s+/g, "").match(/exp|log|sin|cos|pi|\d+\.?\d*|\.\d+|[A-Za-z]|[-+*/^()]/g) || [];
  if (tokens.join("") !== String(source).replace(/\s+/g, "")) throw new Error(`複數式讀不懂：${source}`);
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  const startsAtom = (t) => t !== undefined && (/^[\d.A-Za-z]/.test(t) || t === "(");
  const parseExpr = () => {
    let node = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const op = next();
      const left = node;
      const right = parseTerm();
      node = op === "+" ? (z) => C.add(left(z), right(z)) : (z) => C.sub(left(z), right(z));
    }
    return node;
  };
  const parseTerm = () => {
    let node = parseUnary();
    while (peek() === "*" || peek() === "/" || startsAtom(peek())) {
      const op = peek() === "*" || peek() === "/" ? next() : "*";
      const left = node;
      const right = parseUnary();
      node = op === "*" ? (z) => C.mul(left(z), right(z)) : (z) => C.div(left(z), right(z));
    }
    return node;
  };
  const parseUnary = () => {
    if (peek() === "-") { next(); const inner = parseUnary(); return (z) => C.sub([0, 0], inner(z)); }
    if (peek() === "+") { next(); return parseUnary(); }
    return parsePower();
  };
  const parsePower = () => {
    const base = parseAtom();
    if (peek() === "^") { next(); const ex = parseUnary(); return (z) => C.pow(base(z), ex(z)); }
    return base;
  };
  const parseAtom = () => {
    const t = next();
    if (t === undefined) throw new Error(`複數式提早結束：${source}`);
    if (t === "(") { const inner = parseExpr(); if (next() !== ")") throw new Error(`括號不成對：${source}`); return inner; }
    if (/^[\d.]/.test(t)) { const v = Number(t); return () => [v, 0]; }
    if (t === "i") return () => [0, 1];
    if (t === "z") return (z) => z;
    if (t === "x") return (z) => [z[0], 0];
    if (t === "y") return (z) => [z[1], 0];
    if (t === "pi") return () => [Math.PI, 0];
    if (t === "e") return () => [Math.E, 0];
    if (C[t] && ["exp", "log", "sin", "cos"].includes(t)) {
      if (next() !== "(") throw new Error(`${t} 後面要接括號：${source}`);
      const arg = parseExpr();
      if (next() !== ")") throw new Error(`括號不成對：${source}`);
      return (z) => C[t](arg(z));
    }
    throw new Error(`複數式不認得「${t}」：${source}`);
  };
  const tree = parseExpr();
  if (pos !== tokens.length) throw new Error(`複數式有多餘的部分：${source}`);
  return tree;
}

// 在 center 附近把 f 展成單項式係數 c_k = f⁽ᵏ⁾(center)/k!。
//
// 做法跟 derivAt0 一樣：在 [center−r, center+r] 上取 Chebyshev 點，
// 解出 Chebyshev 係數再換成單項式。一次取樣拿到所有階 ——
// 重複數值微分每微一次放大一次雜訊，四階以後就不能看了。
//
// r 太大會踩到奇點（ln(1+x) 在 −1、1/(1−x) 在 1），太小則單項式換算的
// 2^N 係數會把捨入誤差放大。預設 0.4，個別題目可以自己指定。
function taylorMonomials(f, center, radius, upto) {
  const r = radius || 0.4;
  const N = Math.max(24, 2 * upto + 8);
  const coefficients = [];
  for (let k = 0; k < N; k += 1) {
    let sum = 0;
    for (let j = 0; j < N; j += 1) {
      const theta = (Math.PI * (j + 0.5)) / N;
      sum += f(center + r * Math.cos(theta)) * Math.cos(k * theta);
    }
    coefficients.push((2 * sum) / N);
  }
  coefficients[0] /= 2;
  let prev = [1]; let cur = [0, 1];
  const mono = new Array(N).fill(0);
  mono[0] += coefficients[0];
  for (let k = 1; k < N; k += 1) {
    cur.forEach((c, i) => { mono[i] += coefficients[k] * c; });
    const next = new Array(cur.length + 1).fill(0);
    cur.forEach((c, i) => { next[i + 1] += 2 * c; });
    prev.forEach((c, i) => { next[i] -= c; });
    prev = cur; cur = next;
  }
  // mono 是以 u=(x−center)/r 為變數，換回 (x−center) 的係數
  return mono.slice(0, upto + 1).map((c, k) => c / Math.pow(r, k));
}

function taylorPolyAt(f, center, n, x, radius) {
  const coefficients = taylorMonomials(f, center, radius, n);
  let sum = 0;
  for (let k = 0; k <= n; k += 1) sum += coefficients[k] * Math.pow(x - center, k);
  return sum;
}

function nthDerivative(f, at, n, radius) {
  const coefficients = taylorMonomials(f, at, radius, n);
  let factorial = 1;
  for (let k = 2; k <= n; k += 1) factorial *= k;
  return coefficients[n] * factorial;
}

function windowExtreme(f, N, kind) {
  let best = kind === "max" ? -Infinity : Infinity;
  const to = Math.round(2 * N);
  for (let n = Math.round(N); n <= to; n += 1) {
    const value = f(n);
    if (!Number.isFinite(value)) continue;
    best = kind === "max" ? Math.max(best, value) : Math.min(best, value);
  }
  return best;
}

function windowLimit(f, kind, n0) {
  const start = Math.max(50, Math.round(n0 || 2000));
  const result = extrapolateSequence((N) => windowExtreme(f, N, kind), { n0: start, levels: 5 });
  return result.value;
}

/* ── 回報 ──────────────────────────────────────────────────── */

function compareNumbers(method, actual, expected, tolerance) {
  if (!Number.isFinite(actual)) {
    return { status: "error", method, reason: `答案求值得到 ${actual}` };
  }
  if (numeric.close(actual, expected, tolerance)) {
    return { status: "ok", method, detail: `${format(actual)} ≈ ${format(expected)}` };
  }
  return {
    status: "mismatch",
    method,
    detail: `答案 ${format(actual)}，獨立算出來是 ${format(expected)}`,
    actual,
    expected,
    ratio: expected === 0 ? null : actual / expected
  };
}

function report(method, result, description) {
  if (result.ok) return { status: "ok", method, detail: `${description}（比對 ${result.checked} 點）` };
  if (result.insufficient) {
    return { status: "unverified", method, reason: `可用的取樣點只有 ${result.checked} 個，不足以下結論` };
  }
  return {
    status: "mismatch",
    method,
    detail: `${description}；在 x=${result.worst.x} 時答案給 ${format(result.worst.expected)}，獨立算出來是 ${format(result.worst.actual)}`,
    actual: result.worst.expected,
    expected: result.worst.actual
  };
}

function format(value) {
  if (!Number.isFinite(value)) return String(value);
  return Math.abs(value) < 1e-10 ? "0" : Number(value.toPrecision(10)).toString();
}

// 題幹裡出現的變數 ∪ 題目宣告的變數
function unionVars(body, problem, primary) {
  const declared = problem.variables || (problem.variable ? [problem.variable] : []);
  const found = latex.freeVariables(latex.toJs(body));
  const all = new Set([...found, ...declared, primary]);
  // 順序要穩定：主變數排第一，其餘照字母序
  return [primary, ...[...all].filter((name) => name !== primary).sort()];
}

function substitute(names, variable, value) {
  return names.map((name) => (name === variable ? value : 0.7311));
}

/* ── ODE 補兩條（2026-10 經典題型擴充）──────────────────────────
   odeValue 只會一階。這兩條補「Euler 方程 x²y″+axy′+by=0 的值」與「Euler 數值法走 n 步」：
   驗算端照題幹的方程直接數值積分／照定義逐步走，不用特徵方程、不換變數 t=ln x。 */
Object.assign(EXPLICIT_METHODS, {
  // 二階 IVP：y″ = f(x, y, p)（p 是 y′），RK4 從 (x₀, y₀, y₀′) 積到 at。
  //   { m: "ode2Value", f: "…", y0: [x0, y0], yp0: y0′, at }
  ode2Value: (spec) => {
    const rhs = latex.compile(spec.f, ["x", "y", "p"]);
    let x = constant(spec.y0[0]);
    let y = constant(spec.y0[1]);
    let p = constant(spec.yp0);
    const target = constant(spec.at);
    const steps = 4000;
    const h = (target - x) / steps;
    for (let i = 0; i < steps; i += 1) {
      const k1y = p; const k1p = rhs(x, y, p);
      const k2y = p + (h / 2) * k1p; const k2p = rhs(x + h / 2, y + (h / 2) * k1y, p + (h / 2) * k1p);
      const k3y = p + (h / 2) * k2p; const k3p = rhs(x + h / 2, y + (h / 2) * k2y, p + (h / 2) * k2p);
      const k4y = p + h * k3p; const k4p = rhs(x + h, y + h * k3y, p + h * k3p);
      y += (h / 6) * (k1y + 2 * k2y + 2 * k3y + k4y);
      p += (h / 6) * (k1p + 2 * k2p + 2 * k3p + k4p);
      x += h;
      if (!Number.isFinite(y) || !Number.isFinite(p)) throw new Error("RK4 在 x=" + x.toFixed(3) + " 爆掉");
    }
    return y;
  },
  // Euler 數值法：y_{k+1} = y_k + h·f(x_k, y_k)，恰好走 n 步（題目問的就是這個近似值，不是真解）。
  //   { m: "odeEuler", f: "…", y0: [x0, y0], h, n }
  odeEuler: (spec) => {
    const rhs = latex.compile(spec.f, ["x", "y"]);
    let x = constant(spec.y0[0]);
    let y = constant(spec.y0[1]);
    const h = constant(spec.h);
    const n = Number(spec.n);
    if (!(Number.isInteger(n) && n > 0)) throw new Error("odeEuler 的 n 要是正整數");
    for (let i = 0; i < n; i += 1) {
      y += h * rhs(x, y);
      x += h;
    }
    return y;
  }
});

module.exports = {
  verifyProblem, topLevelOperator, stripDomain, satisfiesDomain,
  stripTrailingText, readBraced, EXPLICIT_METHODS, scanConvergenceEdge
};
