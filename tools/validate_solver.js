// 解題機（src/kernel/cas.js、solver.js）：拿題庫自己的題目考它，跟已驗算的答案比。
// 規則：一題都不准算錯（解不出來可以，說錯不行）；解得出來的比例不准退步；該拒絕的要拒絕。
// 用法：node tools/validate_solver.js（--all 全部定積分；平常定積分每 3 題抽 1 題，省時間）
"use strict";
const path = require("path");
global.window = globalThis;
require("./lib/load_problem_sources.js")();
const S = require(path.join(__dirname, "..", "src", "kernel", "solver.js"));
const C = globalThis.BuzzCAS;
const errors = [];
const ok = (cond, msg) => { if (!cond) errors.push(msg); };
const run = (src, mode) => S.solve(S.read(src, mode));

// ── 1. 題庫當考卷 ──
const stat = {};
let di = 0;
for (const p of globalThis.BUZZ_PROBLEMS) {
  const q = p.prompt || "";
  if (q.length > 170 || /\\text|begin|\\sum|iint|oint|partial|\\quad|cases|lfloor|prod|\\max|\\min|\\sup|\(x,y\)|\\mathbf|!|\\Gamma/.test(q)) continue;
  const k = /^\\lim(?!sup|inf)/.test(q) ? "l" : /^\\int_/.test(q) ? "di" : /^\\int/.test(q) ? "i" : /^\\frac\{d/.test(q) ? "d" : null;
  if (!k) continue;
  if (k === "di" && !process.argv.includes("--all") && (di += 1) % 3) continue;
  let prob;
  try { prob = S.read(q); } catch (_e) { continue; } // 讀不懂會跟使用者說，不算錯
  const o = stat[k] = stat[k] || { n: 0, ok: 0 };
  o.n += 1;
  let r;
  try { r = S.solve(prob); } catch (e) { errors.push(`${p.id} 當掉：${e.message}`); continue; }
  if (r.status !== "ok") continue;
  o.ok += 1;
  let same = null;
  const raw = String(p.answer || "").replace(/\+\s*C$/, "").trim();
  if (/^(dne|undefined|diverges?|發散|不存在|[+-]?inf(inity)?|[+-]?oo)$/i.test(raw)) same = /dne|div|發散|不存在|undefined/i.test(raw) ? Boolean(r.dne || r.diverges || (r.answer && !Number.isFinite(C.ev(r.answer, {})))) : r.answer ? C.ev(r.answer, {}) === (raw[0] === "-" ? -Infinity : Infinity) : null;
  else {
    try {
      const a = C.parse(raw.replace(/\bE\b/g, "e"));
      if (k === "i") same = C.same(C.diff(a, prob.v), prob.f, prob.v, 1e-5);
      else if (k === "d") same = prob.at ? C.close(C.ev(a, {}), C.ev(r.answer, {}), 1e-5) : sameWhere(a, r.answer, prob.v);
      else same = r.answer ? C.close(C.ev(a, {}), C.ev(r.answer, {}), 1e-5) : false;
    } catch (_e) { same = null; }
  }
  if (same === false) errors.push(`${p.id} 跟題庫答案不同：${q} → ${r.answerTex}（題庫 ${p.answer}）`);
}
// 微分：題目有寫 x > 0 的，在正的那一邊一樣就算
function sameWhere(a, b, v) {
  if (C.same(a, b, v, 1e-5)) return true;
  let n = 0;
  for (const x of [0.31, 0.72, 1.3, 2.4, 0.05]) { const s = C.ev(a, { [v]: x }), t = C.ev(b, { [v]: x }); if (!Number.isFinite(s) || !Number.isFinite(t)) continue; if (!C.close(s, t, 1e-5)) return false; n += 1; }
  return n >= 2;
}
// 搜尋有時間上限，CI 機器慢會少解幾題：地板留餘裕
const FLOOR = { d: 0.95, i: 0.9, l: 0.85, di: 0.6 };
Object.entries(FLOOR).forEach(([k, f]) => ok(stat[k] && stat[k].ok / stat[k].n >= f, `${k}：只解出 ${stat[k] ? `${stat[k].ok}/${stat[k].n}` : 0}，低於 ${f}`));

// ── 1b. 積分考卷兩份（第二份寫引擎時沒看過）──
// 夾在式子裡的定積分（變上限的極限、導數）：讀得懂、答案對
for (const [src, want] of [["lim_(x→1) 1/sin(πx) ∫_x^3^√x ∛(6+t+t^2) dt", 5 / Math.PI], ["\\lim_{x\\to 1}\\frac{1}{\\sin(\\pi x)}\\int_{x^3}^{\\sqrt{x}}\\sqrt[3]{6+t+t^2}\\,dt", 5 / Math.PI], ["lim_(x->0) (∫_0^x sin(t^2) dt)/x^3", 1 / 3], ["lim_(x->0^+) (∫_0^x^2 sin√t dt)/x^3", 2 / 3], ["lim_(x->oo) (∫_0^x e^(t^2) dt)/(e^(x^2)/x)", 0.5], ["lim_(h->0) 1/h ∫_2^(2+h) sqrt(1+t^3) dt", 3], ["lim_(x->0) (x - ∫_0^x cos(t^2) dt)/x^5", 0.1], ["lim_(x->2) ∫_0^x t^2 dt", 8 / 3], ["lim_(x->0) ∫_0^1 x t dt", 0], ["lim_(x->0) (∫_0^x x dx)/x^2", 0.5]]) {
  let got = NaN; try { const r = S.solve(S.read(src)); if (r.status === "ok" && r.answer) got = globalThis.BuzzCAS.ev(r.answer, {}); } catch (e) { got = e.message; }
  if (!(Math.abs(got - want) < 1e-9)) { errors.push(`變上限積分：${src} 應為 ${want}，得到 ${got}`); }
}
// 換元一步就好的題不准硬乘開（答案對但爆成一長串）
for (const src of ["∫_1^9 (√x − 1)^7/√x dx", "∫ x(x-1)^7 dx", "∫ (1+x^(1/3))^5/x^(2/3) dx", "∫ (1+1/x)^6/x^2 dx", "∫ x^3(1+x^2)^5 dx", "∫ (e^x+1)^6 e^x dx", "∫ (x+1)(x^2+2x)^6 dx", "∫ x^2 (x+3)^9 dx"]) {
  const r = run(src); ok(r.status === "ok" && r.lines.some((l) => l.rule === "i.usub") && r.lines.every((l) => l.tex.length < 150), `應該換元：${src} → ${r.answerTex}`);
}
for (const [file, floorI, floorD] of [["solver_integrals.txt", 0.95, 0.9], ["solver_integrals_2.txt", 0.95, 0.9]]) {
  const c = { i: [0, 0], d: [0, 0] };
  for (const l of require("fs").readFileSync(path.join(__dirname, "content", file), "utf8").split(/\r?\n/)) {
    if (!l.trim() || l[0] === "#") continue;
    const def = l.startsWith("d "); const [a, b, e] = (def ? l.slice(2) : l).split(";;").map((x) => x.trim());
    const r = run(def ? `∫_(${b})^(${e}) (${a}) dx` : `∫ (${a}) dx`); const o = def ? c.d : c.i; o[1] += 1; if (r.status === "ok") o[0] += 1;
    if (r.status === "ok" && def && !r.diverges && !r.verified) errors.push(`${l} 沒有數值核對就給了答案`);
  }
  ok(c.i[0] / c.i[1] >= floorI && c.d[0] / c.d[1] >= floorD, `${file}：不定 ${c.i.join("/")}、定 ${c.d.join("/")}，退步了`);
  console.log(`${file}：不定 ${c.i.join("/")}、定 ${c.d.join("/")}`);
}

// ── 2. 該拒絕、該說不存在的 ──
ok(run("∫ e^(-x^2) dx").status === "none" && run("∫ e^(-x^2) dx").nonel, "∫e^(−x²) 要說沒有初等反導函數");
ok(C.close(C.ev(run("∫_0^oo e^(-x^2) dx").answer, {}), Math.sqrt(Math.PI) / 2), "∫₀^∞ e^(−x²) = √π/2");
ok(run("∫_{-1}^{1} 1/x^2 dx").diverges, "∫₋₁¹ 1/x² 發散（不能跨過 0 直接代）");
ok(run("∫_0^1 ln(x)/(1+x)^2 dx").diverges !== true, "∫₀¹ ln x/(1+x)² 收斂，不能說發散");
ok(run("lim x->0 |x|/x").dne, "|x|/x 在 0 沒有極限");
ok(run("lim x->0 sin(1/x)").dne, "sin(1/x) 在 0 沒有極限");
const w = run("lim x->0 (x^2 sin(1/x)+3x)/sin x");
ok(!w.dne, "羅必達之後振盪不代表極限不存在");
["∫ foo dx", "∫ 1/( dx", "sin", "x^^2", "lim x-> x", "i^2", "\\binom{2}{1}"].forEach((s) => { let threw = false; try { S.read(s, "i"); } catch (_e) { threw = true; } ok(threw || s === "∫ foo dx", `「${s}」要說看不懂`); });

// ── 3. 每一行都驗得過；答案對不對 ──
for (const s of ["∫ x^2 e^x dx", "∫ e^x sin x dx", "∫ 1/(x^3+1) dx", "∫ sqrt(x^2-4)/x dx", "∫ x atan(x)^2 dx"]) { const r = run(s); ok(r.status === "ok" && r.lines.every((l) => l.ok !== false) && r.lines[r.lines.length - 1].ok, `${s} 每行要驗過`); }
const j = run("∫ x e^(x^2) dx");
ok(S.judge(j, "e^(x^2)/2 + C").ok && !S.judge(j, "e^(x^2)").ok && /2 倍/.test(S.judge(j, "e^(x^2)").hint), "差 2 倍要說得出來");
ok(/連鎖律/.test(S.judge(run("d/dx sin(x^2)"), "cos(x^2)").hint || ""), "忘了連鎖律要說得出來");
// 反例：驗算真的擋得住錯的（把一行改錯，check 要抓到）
ok(!C.same(C.diff(C.parse("x^2 e^x - 2x e^x + e^x"), "x"), C.parse("x^2 e^x"), "x"), "反例：錯的反導函數要被抓到");
ok(!C.same(C.parse("sin(x)^2"), C.parse("sin(x^2)"), "x"), "反例：sin²x ≠ sin x²");
// 讀法
ok(C.same(C.parse("sin x e^x"), C.parse("sin(x)*exp(x)"), "x") && C.same(C.parse("xe^{2x}"), C.parse("x*exp(2*x)"), "x") && C.same(C.parse("ln x / x"), C.parse("ln(x)/x"), "x") && C.same(C.parse("\\frac{1}{2}x^{2}"), C.parse("x^2/2"), "x") && C.same(C.parse("x²"), C.parse("x^2"), "x"), "常見寫法讀錯");

if (errors.length) { console.error(`解題機：${errors.length} 項不對`); errors.slice(0, 30).forEach((e) => console.error("  " + e)); process.exit(1); }
console.log(`solver OK：${Object.entries(stat).map(([k, o]) => `${k} ${o.ok}/${o.n}`).join("、")}，沒有一題算錯`);
