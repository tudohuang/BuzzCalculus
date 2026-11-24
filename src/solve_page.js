// ── 丟一題進來（解題機的畫面；data-lazy="solver"，跟 kernel/cas.js、kernel/solver.js 一組，打開才抓）──
// 輸入自己的題目 → 筆記本上一行一行寫出來，每行說用哪一招；「換我選」讓使用者先挑下一步用什麼。
// 右欄：答案、圖（拖著看 f 與 f′／面積）、我的答案對不對、同型練習、分享。
// 解不出來就說解不出來：定積分至少給數值；任何一行數值驗不過整題都不給（solver.js 管）。
// 最近解過的題存 localStorage「buzzcalculus.solver.v1」（只在這台，跟其他紀錄一起刪）。
(function () {
  "use strict";
  const C = window.BuzzCAS, S = window.BuzzSolver;
  const en = () => Boolean(window.BuzzI18n && window.BuzzI18n.lang === "en");
  const tr = (a, b) => (en() ? b : a);
  const KEY = "buzzcalculus.solver.v1";
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const K = (src, display) => { try { return window.katex.renderToString(src, { throwOnError: false, displayMode: Boolean(display) }); } catch (_e) { return esc(src); } };
  const still = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const MODES = () => [["auto", tr("自動", "Auto")], ["d", tr("微分", "Derivative")], ["i", tr("積分", "Integral")], ["di", tr("定積分", "Definite")], ["l", tr("極限", "Limit")], ["tan", tr("切線", "Tangent")], ["tay", tr("泰勒", "Taylor")], ["curve", tr("曲線分析", "Curve")]];
  const EXAMPLES = () => [
    [tr("積分", "Integrals"), ["∫ x^2 e^x dx", "∫ e^x sin x dx", "∫ sqrt(1-x^2) dx", "∫ 1/(x^3+1) dx", "∫ sec(x)^3 dx", "∫ ln(x)^2 dx"]],
    [tr("定積分", "Definite"), ["∫_0^pi x sin x/(1+cos(x)^2) dx", "∫_1^oo 1/x^2 dx", "∫_0^1 x ln x dx", "∫_0^oo sin(x)/x dx", "∫_0^oo x^3/(e^x-1) dx", "∫_0^1 ln(1+x)/(1+x^2) dx"]],
    [tr("極限", "Limits"), ["lim x->0 (x - sin x)/x^3", "lim x->oo (1+1/x)^x", "lim x->oo (sqrt(x^2+x)-x)", "lim x->0 |x|/x"]],
    [tr("微分", "Derivatives"), ["d/dx x^x", "d/dx ln(sec x + tan x)", "d/dx sin(cos(x^2))", "d/dx ∫_0^{x^2} e^(t^2) dt"]]
  ];
  const KEYS = [["x", "x"], ["x²", "^2"], ["xⁿ", "^"], ["( )", "(|)"], ["÷", "/"], ["√", "sqrt(|)"], ["eˣ", "e^"], ["ln", "ln(|)"], ["sin", "sin(|)"], ["cos", "cos(|)"], ["tan", "tan(|)"], ["arctan", "arctan(|)"], ["π", "pi"], ["∞", "oo"], ["∫dx", "∫ | dx"], ["∫ₐᵇ", "∫_0^1 | dx"], ["lim", "lim x->0 |"], ["d/dx", "d/dx |"]];

  const CSS = `.sv-ov{position:fixed;inset:0;z-index:80;overflow-y:auto;overscroll-behavior:contain;background:var(--paper);color:var(--ink);--pk:#1e2b4a;--pb:#fcf9f1;--pl:#dfe6f0;--pm:#eba4a0;--pa:#c2410c;--pg:#15803d;--pc:#1d4ed8}
:root[data-theme="dark"] .sv-ov{--pk:#e4e8f2;--pb:#1c1f25;--pl:#2b313c;--pm:#7a3a3a;--pa:#fdba74;--pg:#86efac;--pc:#93c5fd}
.sv-wrap{display:grid;gap:14px;width:min(1180px,100%);margin:0 auto;padding:14px 18px 60px}
.sv-bar{display:flex;align-items:center;gap:10px}.sv-bar b{font-size:1.15rem}.sv-bar span{flex:1;color:var(--muted);font-size:.86rem}
.sv-x{min-width:44px;min-height:44px;border:1px solid var(--line);border-radius:12px;background:var(--panel);color:var(--ink);font:inherit;cursor:pointer}
.sv-in{display:grid;gap:10px;padding:14px;border:1px solid var(--line);border-radius:16px;background:var(--panel)}
.sv-row{display:flex;gap:8px}.sv-row input{flex:1;min-width:0;min-height:52px;padding:0 16px;border:2px solid var(--line-strong);border-radius:12px;background:var(--paper);color:var(--ink);font:inherit;font-size:1.15rem}
.sv-row input:focus{border-color:#e4b447;outline:none}.sv-row .button{min-height:52px;white-space:nowrap}
.sv-prev{min-height:34px;padding:2px 4px;overflow-x:auto;overflow-y:hidden}.sv-prev .katex{font-size:1.25em}.sv-prev.is-bad{color:var(--muted);font-size:.9rem}
.sv-chips{display:flex;flex-wrap:wrap;gap:6px}.sv-chips button{min-height:38px;padding:4px 12px;border:1px solid var(--line);border-radius:999px;background:var(--panel);color:var(--ink);font:inherit;font-size:.9rem;cursor:pointer}
.sv-chips button:hover{border-color:var(--ink)}.sv-chips button[aria-pressed="true"]{background:var(--ink);border-color:var(--ink);color:var(--panel)}
.sv-keys button{min-width:44px;padding:4px 8px;border-radius:9px;background:var(--paper);font-size:.88rem}
.sv-args{display:flex;flex-wrap:wrap;gap:10px;align-items:center;font-size:.92rem}.sv-args label{display:flex;gap:6px;align-items:center}.sv-args input{width:84px;min-height:40px;padding:0 10px;border:1px solid var(--line-strong);border-radius:9px;background:var(--paper);color:var(--ink);font:inherit}
.sv-eg{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr))}.sv-eg section{display:grid;gap:6px;align-content:start}.sv-eg h3{margin:0;color:var(--muted);font-size:.84rem}
.sv-eg button{display:block;width:100%;min-height:52px;padding:8px 14px;overflow:hidden;border:1px solid var(--line);border-radius:12px;background:var(--panel);color:var(--ink);font:inherit;text-align:left;cursor:pointer}.sv-eg button:hover{border-color:#e4b447}
.sv-main{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:16px;align-items:start}
.sv-paper{position:relative;min-height:340px;padding:18px 18px 22px 54px;border-radius:8px;color:var(--pk);font-family:"LXGW WenKai TC",system-ui,-apple-system,"Segoe UI","Noto Sans TC",sans-serif;background:linear-gradient(90deg,transparent 40px,var(--pm) 40px,var(--pm) 41px,transparent 41px),repeating-linear-gradient(0deg,transparent 0 31px,var(--pl) 31px 32px),var(--pb);box-shadow:0 1px 2px #0002,0 8px 26px #0000001a}
.sv-q{margin:0 0 14px;padding-bottom:10px;border-bottom:2px solid var(--pk);overflow-x:auto;overflow-y:hidden}.sv-q .katex{font-size:1.36em}
.sv-ln{position:relative;margin:0 0 4px;padding:6px 0;border:0;width:100%;background:none;color:inherit;font:inherit;text-align:left;display:block}
.sv-ln>i{position:absolute;left:-46px;top:11px;width:30px;color:var(--pa);font-size:.82rem;font-style:normal;text-align:right;opacity:.85}
.sv-h{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;margin:0;border:0;background:none;color:var(--pa);font:inherit;font-size:1rem;font-weight:700;cursor:pointer;padding:4px 0;text-align:left}
.sv-h em{padding:0 7px;border-radius:999px;background:color-mix(in srgb,var(--pg) 14%,transparent);color:var(--pg);font-size:.74rem;font-style:normal;font-weight:400}
.sv-h u{color:var(--muted);font-size:.78rem;font-weight:400;text-decoration:none}
.sv-t{position:relative;overflow-x:auto;overflow-y:hidden;padding:4px 0}.sv-t .katex{font-size:1.22em}
.sv-ln.is-new .sv-t>.katex{display:inline-block;animation:sv-write var(--w,.8s) linear both}
.sv-ln.is-new .sv-t::after{content:"";position:absolute;left:0;top:50%;width:30px;height:5px;border-radius:1px 3px 3px 1px;background:linear-gradient(90deg,var(--pk) 70%,#c9ced8 70%);transform:rotate(-52deg);transform-origin:0 50%;animation:sv-pen var(--w,.8s) linear both;pointer-events:none}
@keyframes sv-write{from{clip-path:inset(-20% 100% -20% 0)}to{clip-path:inset(-20% -2% -20% 0)}}
@keyframes sv-pen{0%{left:0;opacity:1}90%{opacity:1}100%{left:var(--x,100%);opacity:0}}
.sv-w{margin:2px 0 8px;padding:8px 12px;border-left:3px solid var(--pa);background:color-mix(in srgb,var(--pa) 7%,transparent);font-size:.96rem;line-height:1.65}.sv-w p{margin:0}.sv-w div{overflow-x:auto;overflow-y:hidden;padding:4px 0}
.sv-go{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.sv-go .button{min-height:46px}
.sv-pick{display:grid;gap:8px;margin-top:12px;padding:12px;border:2px dashed var(--pa);border-radius:12px}.sv-pick p{margin:0;font-weight:700}.sv-pick div{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr));gap:8px}
.sv-pick button{min-height:46px;padding:6px 12px;border:1.5px solid var(--pk);border-radius:10px;background:var(--pb);color:var(--pk);font:inherit;text-align:left;cursor:pointer}.sv-pick button.is-no{opacity:.5;text-decoration:line-through;animation:sv-sh .35s}
@keyframes sv-sh{25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
.sv-done{margin-top:14px;padding:12px 14px;border:2px solid var(--pg);border-radius:10px;animation:sv-in .4s both}.sv-done .katex{font-size:1.3em}.sv-done div{overflow-x:auto;overflow-y:hidden;padding:4px 0}.sv-done small{color:var(--pg)}
@keyframes sv-in{from{opacity:0;transform:translateY(8px)}}
.sv-side{display:grid;gap:12px;position:sticky;top:12px}.sv-card{display:grid;gap:8px;padding:14px;border:1px solid var(--line);border-radius:14px;background:var(--panel);min-width:0}.sv-card h3{margin:0;font-size:.98rem}.sv-card p{margin:0;color:var(--muted);font-size:.88rem;line-height:1.6}
.sv-card form{display:flex;gap:6px}.sv-card form input{flex:1;min-width:0;min-height:44px;padding:0 10px;border:1px solid var(--line-strong);border-radius:9px;background:var(--paper);color:var(--ink);font:inherit}
.sv-res{font-size:.94rem;line-height:1.6}.sv-res.is-ok{color:#15803d}.sv-res.is-no{color:#b45309}:root[data-theme="dark"] .sv-res.is-ok{color:#86efac}:root[data-theme="dark"] .sv-res.is-no{color:#fdba74}
.sv-plot{width:100%;touch-action:none;cursor:crosshair;border-radius:10px;background:var(--paper)}
.sv-read{min-height:1.5em;font-size:.86rem;font-variant-numeric:tabular-nums}
.sv-hist{display:grid;gap:6px}.sv-hist button{overflow:hidden;min-height:44px;padding:4px 10px;border:1px solid var(--line);border-radius:9px;background:none;color:var(--ink);font:inherit;text-align:left;cursor:pointer}
.sv-none{display:grid;gap:8px}.sv-none h3{margin:0}.sv-none p{margin:0;line-height:1.7}
.sv-wait{padding:40px 0;text-align:center;animation:sv-p 1s infinite alternate}@keyframes sv-p{from{opacity:.35}}
@media (max-width:900px){.sv-main{grid-template-columns:minmax(0,1fr)}.sv-side{position:static}}
@media (max-width:640px){.sv-wrap{padding:8px 10px calc(60px + env(safe-area-inset-bottom))}.sv-bar span{display:none}.sv-row{flex-wrap:wrap}.sv-row input{flex:1 1 100%}.sv-row .button{flex:1}.sv-paper{padding:14px 12px 18px 34px;background:linear-gradient(90deg,transparent 24px,var(--pm) 24px,var(--pm) 25px,transparent 25px),repeating-linear-gradient(0deg,transparent 0 31px,var(--pl) 31px 32px),var(--pb)}.sv-ln>i{left:-32px;width:22px}.sv-t .katex{font-size:1.1em}.sv-keys{flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px}.sv-keys button{flex:none;min-height:44px}.sv-chips:not(.sv-keys) button{min-height:44px}}
@media (prefers-reduced-motion:reduce){.sv-ov *{animation:none!important}.sv-ln.is-new .sv-t::after{display:none}}
@media print{body.sv-print>*:not(.sv-ov){display:none!important}body.sv-print .sv-ov{position:static;overflow:visible;background:#fff}.sv-print .sv-bar,.sv-print .sv-in,.sv-print .sv-side,.sv-print .sv-go,.sv-print .sv-pick{display:none!important}.sv-print .sv-main{display:block}.sv-print .sv-paper{box-shadow:none;background:none;color:#000}.sv-print .sv-t,.sv-print .sv-q{overflow:visible}}`;

  const load = () => { try { const r = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(r) ? r.filter((x) => typeof x === "string").slice(0, 8) : []; } catch (_e) { return []; } };
  const remember = (src) => { try { localStorage.setItem(KEY, JSON.stringify([src].concat(load().filter((x) => x !== src)).slice(0, 8))); } catch (_e) { /* 存不下就算了 */ } };

  // 讀題：輸入框＋模式＋參數 → solver 的題目
  function readProblem(st) {
    const base = S.read(st.src, st.mode === "auto" ? null : st.mode === "di" || st.mode === "l" || st.mode === "d" ? "i" : st.mode);
    const bare = !/∫|int|lim|極限|d\s*\^?\(?\d?\)?\s*\/\s*d|'\s*$/i.test(C.plain(st.src));
    if (!bare) return { p: base, bare: false };
    const p = { ...base, kind: st.mode === "auto" ? "i" : st.mode };
    const arg = (k, d) => C.parse(st.args[k] || d);
    if (p.kind === "di") { p.lo = arg("lo", "0"); p.hi = arg("hi", "1"); }
    if (p.kind === "l") { p.to = arg("to", "0"); p.dir = st.args.dir === "+" ? 1 : st.args.dir === "-" ? -1 : 0; }
    if (p.kind === "tan" || p.kind === "tay") p.to = arg("at", "0");
    if (p.kind === "tay") p.n = Math.max(1, Math.min(8, Number(st.args.n || 4) || 4));
    if (p.kind === "d") p.n = Math.max(1, Math.min(4, Number(st.args.k || 1) || 1));
    return { p, bare: true };
  }
  // 「換我選」的選項：同一類規則的名字
  const POOL = {
    i: () => [tr("變數變換（換元）", "Substitution"), tr("分部積分", "Integration by parts"), tr("部分分式", "Partial fractions"), tr("三角代換", "Trigonometric substitution"), tr("令 t = tan", "Let t = tan"), tr("半角公式降次", "Half-angle identity"), tr("基本積分公式", "Table integral"), tr("長除法", "Long division"), tr("一項一項積", "Term by term"), tr("先乘開", "Expand first")],
    l: () => [tr("羅必達", "L'Hôpital's rule"), tr("約掉公因式", "Cancel the common factor"), tr("乘共軛", "Multiply by the conjugate"), tr("等價無窮小", "Equivalent infinitesimals"), tr("夾擠定理", "Squeeze theorem"), tr("直接代入", "Direct substitution"), tr("上下同除最高次", "Divide by the top power"), tr("取 ln，寫成 e 的次方", "Rewrite as e to a power")],
    d: () => [tr("連鎖律", "Chain rule"), tr("乘法法則", "Product rule"), tr("商法則", "Quotient rule"), tr("對數微分", "Logarithmic differentiation"), tr("一項一項微", "Term by term"), tr("整理", "Simplify")]
  };
  // 這些行沒有「選哪一招」可問
  const AUTO = new Set(["i.back", "i.tidy", "d.tidy", "d.basic", "i.ftc", "l.direct", "s.taylor", "d.curve", "d.tangent"]);
  function optionsFor(sol, i) {
    const fam = sol.p.kind === "l" ? "l" : sol.p.kind === "i" || sol.p.kind === "di" ? "i" : "d";
    const right = sol.lines[i].title; const other = POOL[fam]().filter((x) => x !== right);
    let h = 7; for (const ch of sol.tex + i) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const pick = []; while (pick.length < 3) { h = (h * 1103515245 + 12345) >>> 0; pick.push(other.splice((h >>> 8) % other.length, 1)[0]); }
    pick.splice((h >>> 4) % 4, 0, right);
    return pick;
  }

  // ── 圖 ──
  function plotOf(sol) {
    const p = sol.p, v = p.v; const f = (x) => C.ev(p.f, { [v]: x });
    const at = (e, d) => { if (!e) return d; const y = C.ev(e, {}); return Number.isFinite(y) ? y : d; };
    let c = 0, w = p.kind === "i" || p.kind === "d" ? 3.2 : 5;
    if (p.kind === "di") { const a = at(p.lo, at(p.hi, 0) - 6), b = at(p.hi, at(p.lo, 0) + 6); c = (a + b) / 2; w = Math.max(0.8, Math.abs(b - a) * 0.75); }
    if (p.kind === "l") { c = at(p.to, 0); w = C.hasSym(p.to) || !Number.isFinite(C.ev(p.to, {})) ? 12 : 3; if (p.to.key === "oo") { c = 12; } }
    if (p.kind === "tan" || p.kind === "tay") { c = at(p.to, 0); w = 4; }
    if (p.kind === "curve" && sol.pts) { const xs = sol.pts.map((q) => q.c).concat(sol.inf.map((q) => q.c)).filter((x) => Math.abs(x) < 20); if (xs.length) { const lo = Math.min(...xs), hi = Math.max(...xs); c = (lo + hi) / 2; w = Math.max(2.5, (hi - lo) * 0.9); } }
    const x0 = c - w, x1 = c + w; const N = 320; const xs = Array.from({ length: N + 1 }, (_, i) => x0 + (x1 - x0) * i / N);
    const g2 = p.kind === "i" ? sol.answer : p.kind === "d" && (p.n || 1) === 1 && !p.at ? sol.answer : p.kind === "tan" || p.kind === "tay" ? sol.answer : p.kind === "curve" ? null : null;
    const h = g2 ? (x) => C.ev(g2, { [v]: x }) : null;
    const ys = xs.map(f); const zs = h ? xs.map(h) : [];
    const fin = ys.concat(p.kind === "tan" || p.kind === "tay" ? [] : zs).filter((y) => Number.isFinite(y)).sort((a, b) => a - b);
    if (fin.length < 20) return null;
    let lo = fin[Math.floor(fin.length * 0.04)], hi = fin[Math.ceil(fin.length * 0.96) - 1]; if (p.kind === "di") lo = Math.min(lo, 0), hi = Math.max(hi, 0);
    const pad = Math.max(0.4, (hi - lo) * 0.18); lo -= pad; hi += pad;
    return { f, h, xs, ys, zs, x0, x1, lo, hi, v, p, sol };
  }
  const W = 312, H = 210;
  function plotSvg(G) {
    const X = (x) => ((x - G.x0) / (G.x1 - G.x0)) * W, Y = (y) => H - ((y - G.lo) / (G.hi - G.lo)) * H;
    const path = (ys) => { let d = "", up = true; ys.forEach((y, i) => { if (!Number.isFinite(y) || y < G.lo - (G.hi - G.lo) * 2 || y > G.hi + (G.hi - G.lo) * 2) { up = true; return; } if (!up && Math.abs(y - ys[i - 1]) > (G.hi - G.lo) * 1.2) up = true; d += `${up ? "M" : "L"}${X(G.xs[i]).toFixed(1)} ${Y(y).toFixed(1)}`; up = false; }); return d; };
    const p = G.p; let area = "";
    if (p.kind === "di") { const a = Math.max(G.x0, Math.min(C.ev(p.lo, {}), C.ev(p.hi, {}))), b = Math.min(G.x1, Math.max(C.ev(p.lo, {}), C.ev(p.hi, {}))); let d = `M${X(a)} ${Y(0)}`; for (let i = 0; i <= 120; i += 1) { const x = a + (b - a) * i / 120; let y = G.f(x); if (!Number.isFinite(y)) continue; y = Math.max(G.lo, Math.min(G.hi, y)); d += `L${X(x).toFixed(1)} ${Y(y).toFixed(1)}`; } area = `<path d="${d}L${X(b)} ${Y(0)}Z" fill="#e4b447" opacity=".35"/>`; }
    const dots = p.kind === "curve" ? G.sol.pts.filter((q) => q.c > G.x0 && q.c < G.x1).map((q) => `<circle cx="${X(q.c)}" cy="${Y(G.f(q.c))}" r="5" fill="${q.kind === "max" ? "#dc2626" : q.kind === "min" ? "#1d4ed8" : "#6b7280"}"/>`).join("") + G.sol.inf.filter((q) => q.c > G.x0 && q.c < G.x1).map((q) => `<rect x="${X(q.c) - 4}" y="${Y(G.f(q.c)) - 4}" width="8" height="8" fill="#7c3aed"/>`).join("") : "";
    const ax = G.lo < 0 && G.hi > 0 ? `<path d="M0 ${Y(0)}H${W}" stroke="var(--muted)" stroke-width="1"/>` : ""; const ay = G.x0 < 0 && G.x1 > 0 ? `<path d="M${X(0)} 0V${H}" stroke="var(--muted)" stroke-width="1"/>` : "";
    return `<svg class="sv-plot" viewBox="0 0 ${W} ${H}" data-sv-plot role="img" aria-label="${tr("函數的圖", "Graph of the function")}">${ax}${ay}${area}<path d="${path(G.ys)}" fill="none" stroke="#1d4ed8" stroke-width="2.4"/>${G.h ? `<path d="${path(G.zs)}" fill="none" stroke="#dc2626" stroke-width="2" stroke-dasharray="${p.kind === "tan" || p.kind === "tay" ? "6 4" : ""}"/>` : ""}${dots}<g data-sv-probe></g></svg>`;
  }
  function probe(G, svg, read, px) {
    const x = G.x0 + (G.x1 - G.x0) * px; const X = px * W, Y = (y) => H - ((y - G.lo) / (G.hi - G.lo)) * H; const y = G.f(x); const n = (z) => (Number.isFinite(z) ? String(Math.round(z * 1000) / 1000) : "—");
    const g = svg.querySelector("[data-sv-probe]"); let s = `<path d="M${X} 0V${H}" stroke="var(--muted)" stroke-dasharray="3 3"/>`; let text = `${G.v} = ${n(x)}，f = ${n(y)}`;
    if (Number.isFinite(y)) s += `<circle cx="${X}" cy="${Y(y)}" r="4.5" fill="#1d4ed8"/>`;
    const k = G.p.kind;
    if ((k === "d" || k === "curve") && Number.isFinite(y)) { const m = C.derivAt(G.f, x); if (Number.isFinite(m)) { const d = (G.x1 - G.x0) * 0.2; s += `<path d="M${((x - d - G.x0) / (G.x1 - G.x0)) * W} ${Y(y - m * d)}L${((x + d - G.x0) / (G.x1 - G.x0)) * W} ${Y(y + m * d)}" stroke="#e4b447" stroke-width="2.4"/>`; text += `，${tr("切線斜率", "slope")} ${n(m)}`; } }
    if (G.h) { const z = G.h(x); if (Number.isFinite(z)) { s += `<circle cx="${X}" cy="${Y(z)}" r="4.5" fill="#dc2626"/>`; text += `，${k === "i" ? "F" : k === "d" ? "f′" : k === "tan" ? tr("切線", "tangent") : "P"} = ${n(z)}`; } }
    g.innerHTML = s; read.textContent = text;
  }

  // deps = { practice(skillId), practiceCount(skillId), skillLabel(id), onClose() }
  function open(deps = {}) {
    const old = document.querySelector(".sv-ov"); if (old) old.remove();
    if (!document.getElementById("sv-style")) { const s = document.createElement("style"); s.id = "sv-style"; s.textContent = CSS; document.head.appendChild(s); }
    if (!document.getElementById("nb-font")) { const l = document.createElement("link"); l.id = "nb-font"; l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?family=LXGW+WenKai+TC:wght@400;700&display=swap"; document.head.appendChild(l); }
    const st = { src: deps.src || "", mode: deps.mode || "auto", args: {}, sol: null, shown: 0, pick: false, wrong: [], first: 0, asked: 0, openWhy: -1, busy: false, err: "", mine: null, fresh: -1 };
    const back = document.activeElement;
    const ov = document.createElement("div"); ov.className = "sv-ov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", tr("丟一題進來", "Solve my problem"));
    ov.innerHTML = `<div class="sv-wrap"><div class="sv-bar"><b>${tr("丟一題進來", "Solve my problem")}</b><span>${tr("微分、積分、極限，一步一步寫給你看。每一行都驗算過，驗不過的不給。", "Derivatives, integrals, limits, one line at a time. Every line is checked; what fails is not shown.")}</span><button type="button" class="sv-x" data-sv="close" aria-label="${tr("關閉", "Close")}">✕</button></div>
      <div class="sv-in"><form class="sv-row" data-sv-form><input data-sv-src autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="300" placeholder="${tr("例如 ∫ x^2 e^x dx、lim x->0 sin(x)/x、d/dx x^x", "e.g. ∫ x^2 e^x dx, lim x->0 sin(x)/x, d/dx x^x")}" aria-label="${tr("題目", "Problem")}"><button class="button home-primary" type="submit">${tr("解這題", "Solve")}</button></form>
      <div class="sv-prev" data-sv-prev aria-live="polite"></div><div class="sv-chips" data-sv-modes></div><div class="sv-args" data-sv-args></div>
      <div class="sv-chips sv-keys" aria-label="${tr("快捷鍵", "Keys")}">${KEYS.map(([l, i]) => `<button type="button" tabindex="-1" data-sv-key="${esc(i)}">${esc(l)}</button>`).join("")}</div></div>
      <div data-sv-body></div></div>`;
    document.body.appendChild(ov);
    const $ = (q) => ov.querySelector(q); const input = $("[data-sv-src]"); input.value = st.src;
    const prevOverflow = document.documentElement.style.overflow; document.documentElement.style.overflow = "hidden";
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key === "Tab") { // 焦點留在這一頁裡
        const list = [...ov.querySelectorAll("button:not([tabindex='-1']),input,a[href]")].filter((n) => n.offsetParent !== null); if (!list.length) return;
        if (e.shiftKey && document.activeElement === list[0]) { e.preventDefault(); list[list.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === list[list.length - 1]) { e.preventDefault(); list[0].focus(); }
        return;
      }
      e.stopPropagation(); // 站上的單鍵快捷鍵（/、數字）不要在這裡生效
    };
    document.addEventListener("keydown", onKey, true);
    function close() { document.removeEventListener("keydown", onKey, true); document.documentElement.style.overflow = prevOverflow; document.body.classList.remove("sv-print"); ov.remove(); if (deps.onClose) deps.onClose(); if (back && back.focus && document.contains(back)) back.focus(); }

    // ── 輸入區 ──
    function paintIn() {
      const pv = $("[data-sv-prev]"); let q = null; st.err = "";
      if (st.src.trim()) { try { q = readProblem(st); } catch (e) { st.err = e.message || tr("看不懂", "Can't read it"); } }
      pv.classList.toggle("is-bad", !q && Boolean(st.err));
      pv.innerHTML = q ? K(S.problemTex(q.p)) : st.err ? esc(st.err) : "";
      const showModes = !q || q.bare;
      const ms = $("[data-sv-modes]"); ms.hidden = !st.src.trim() || !showModes;
      ms.innerHTML = ms.hidden ? "" : MODES().filter(([k]) => k !== "auto").map(([k, l]) => `<button type="button" data-sv-mode="${k}" aria-pressed="${(st.mode === "auto" ? "i" : st.mode) === k}">${l}</button>`).join("");
      const kind = q && q.bare ? q.p.kind : ""; const a = $("[data-sv-args]"); const f = (k, label, d) => `<label>${label}<input data-sv-arg="${k}" value="${esc(st.args[k] || d)}" autocomplete="off"></label>`;
      const html = kind === "di" ? f("lo", tr("從", "from"), "0") + f("hi", tr("到", "to"), "1") : kind === "l" ? f("to", `${q.p.v} →`, "0") : kind === "tan" ? f("at", `${q.p.v} =`, "0") : kind === "tay" ? f("at", tr("中心", "center"), "0") + f("n", tr("展到幾次", "order"), "4") : kind === "d" ? f("k", tr("微幾次", "times"), "1") : "";
      if (a.dataset.kind !== kind) { a.dataset.kind = kind; a.innerHTML = html; }
      return q;
    }
    // ── 解 ──
    function run() {
      let q; try { q = readProblem(st); } catch (e) { st.err = e.message; paintIn(); input.focus(); return; }
      Object.assign(st, { sol: null, shown: 0, wrong: [], first: 0, asked: 0, openWhy: -1, mine: null, fresh: -1, busy: true });
      paint();
      // 先讓「在算」畫出來再開始
      window.setTimeout(() => {
        let sol; try { sol = S.solve(q.p); } catch (e) { sol = { p: q.p, tex: S.problemTex(q.p), status: "none", lines: [], err: e.message }; if (window.console) console.error(e); }
        if (!ov.isConnected) return;
        st.busy = false; st.sol = sol; remember(st.src);
        if (deps.solved) deps.solved(sol.status, q.p.kind);
        if (sol.status === "ok" && !st.pick) next(); else paint();
        const paper = $(".sv-paper"); if (paper) paper.scrollIntoView({ block: "start", behavior: still() ? "auto" : "smooth" });
      }, 40);
    }
    function next(all) {
      const s = st.sol; if (!s || s.status !== "ok") return;
      st.shown = all ? s.lines.length : Math.min(s.lines.length, st.shown + 1); st.fresh = all ? -1 : st.shown - 1; st.openWhy = all ? -1 : st.shown - 1; st.wrong = [];
      paint();
      const ln = ov.querySelector(`[data-sv-ln="${st.shown - 1}"]`); if (ln && !all && st.shown > 1) { const r = ln.getBoundingClientRect(); if (r.bottom > window.innerHeight - 90) ov.scrollBy({ top: r.bottom - window.innerHeight + 170, behavior: still() ? "auto" : "smooth" }); }
    }
    function lineHtml(l, i) {
      const why = st.openWhy === i;
      return `<div class="sv-ln${i === st.fresh ? " is-new" : ""}" data-sv-ln="${i}"><i>${i + 1}</i><button type="button" class="sv-h" data-sv-why="${i}" aria-expanded="${why}">${esc(l.title)}${l.ok === true ? `<em title="${tr("這一行用數值方法跟原題比對過", "Checked numerically against the problem")}">✓ ${tr("驗過", "checked")}</em>` : ""}<u>${why ? "▾" : `▸ ${tr("為什麼", "why")}`}</u></button>
        ${why ? `<div class="sv-w">${l.why ? `<p>${esc(l.why)}</p>` : ""}${(l.aside || []).map((a) => `<div>${K(a)}</div>`).join("")}</div>` : ""}<div class="sv-t">${K(l.tex, false)}</div></div>`;
    }
    function paint() {
      const body = $("[data-sv-body]"); const s = st.sol;
      if (st.busy) { body.innerHTML = `<div class="sv-paper"><p class="sv-wait">${tr("在算，也在一行一行驗…", "Working, and checking every line…")}</p></div>`; return; }
      if (!s) {
        const h = load();
        body.innerHTML = `<div class="sv-eg">${h.length ? `<section><h3>${tr("最近解過", "Recent")}</h3>${h.slice(0, 5).map((x) => `<button type="button" data-sv-eg="${esc(x)}">${egTex(x)}</button>`).join("")}</section>` : ""}${EXAMPLES().map(([t, l]) => `<section><h3>${t}</h3>${l.map((x) => `<button type="button" data-sv-eg="${esc(x)}">${egTex(x)}</button>`).join("")}</section>`).join("")}</div>`;
        return;
      }
      if (s.status !== "ok") { body.innerHTML = `<div class="sv-main"><div class="sv-paper"><div class="sv-q">${K(s.tex, true)}</div>${noneHtml(s)}</div><div class="sv-side">${sidePlot(s)}${shareCard()}</div></div>`; bindPlot(); return; }
      const done = st.shown >= s.lines.length; const nx = s.lines[st.shown];
      const ask = st.pick && !done && !AUTO.has(nx.rule) && POOL;
      body.innerHTML = `<div class="sv-main"><div class="sv-paper"><div class="sv-q">${K(s.tex, true)}</div>${s.lines.slice(0, st.shown).map(lineHtml).join("")}
        ${done ? doneHtml(s) : ask ? `<div class="sv-pick" role="group"><p>${tr("下一步用哪一招？", "Which move comes next?")}</p><div>${optionsFor(s, st.shown).map((o) => `<button type="button" data-sv-opt="${esc(o)}" class="${st.wrong.includes(o) ? "is-no" : ""}" ${st.wrong.includes(o) ? "disabled" : ""}>${esc(o)}</button>`).join("")}</div>${st.wrong.length ? `<small role="status">${tr("這裡用這招走不到，再看一次式子的形狀。", "That move doesn't lead anywhere here. Look at the shape again.")}</small>` : ""}</div>` : ""}
        <div class="sv-go">${done ? "" : ask ? `<button type="button" class="button secondary" data-sv="next">${tr("直接看這一步", "Show this step")}</button>` : `<button type="button" class="button home-primary" data-sv="next">${tr("下一步", "Next step")}</button>`}${done ? "" : `<button type="button" class="button secondary" data-sv="all">${tr("全部寫出來", "Write it all")}</button>`}
        <button type="button" class="button secondary" data-sv="pick" aria-pressed="${st.pick}">${st.pick ? tr("改成直接看", "Just show me") : tr("換我選下一步", "Let me pick the steps")}</button>${done ? `<button type="button" class="button secondary" data-sv="again">${tr("再走一次", "Replay")}</button>` : ""}</div></div>
        <div class="sv-side">${done ? sidePlot(s) : ""}${judgeCard(s)}${done ? practiceCard(s) : ""}${shareCard()}</div></div>`;
      const t = ov.querySelector(".sv-ln.is-new .sv-t"); if (t) { const kx = t.querySelector(".katex"); const w = kx ? kx.getBoundingClientRect().width : 300; t.style.setProperty("--w", `${Math.max(0.45, Math.min(1.8, w / 360)).toFixed(2)}s`); t.style.setProperty("--x", `${Math.min(w, t.clientWidth - 30)}px`); }
      fit(); bindPlot();
    }
    // 太寬的行先縮到七成，再不夠才橫捲
    function fit() { ov.querySelectorAll(".sv-t,.sv-q,.sv-done>div,.sv-w>div").forEach((n) => { const k = n.querySelector(".katex"); if (!k || n.scrollWidth <= n.clientWidth + 1) return; const size = parseFloat(getComputedStyle(k).fontSize); k.style.fontSize = `${Math.max(size * 0.68, size * (n.clientWidth - 4) / n.scrollWidth)}px`; }); }
    function egTex(x) { try { return K(S.problemTex(S.read(x))); } catch (_e) { return esc(x); } }
    function doneHtml(s) {
      const num = s.p.kind === "di" && !s.diverges && Number.isFinite(s.numeric) ? `<small>≈ ${Number(s.numeric.toPrecision(8))}</small>` : "";
      const note = s.dne ? `<p style="margin:4px 0 0">${esc(s.note || "")}</p>${s.noteTex ? `<div>${K(s.noteTex)}</div>` : ""}` : "";
      return `<div class="sv-done">${s.answerTex ? `<div>${K(s.answerTex)}</div>` : ""}${num}${note}${s.verified ? `<small> ✓ ${tr("跟獨立的數值計算一致", "Agrees with an independent numeric check")}</small>` : ""}${st.asked ? `<p style="margin:6px 0 0">${tr(`你選的 ${st.asked} 步裡，${st.first} 步第一次就對。`, `You got ${st.first} of ${st.asked} moves right on the first try.`)}</p>` : ""}</div>`;
    }
    function noneHtml(s) {
      const n = s.status === "numeric";
      return `<div class="sv-none"><h3>${n ? tr("只能給數值", "Numeric value only") : tr("這題我解不出來", "I can't solve this one")}</h3>${n ? `<div class="sv-t">${K(`\\approx ${Number(s.numeric.toPrecision(10))}`)}</div>` : ""}<p>${s.nonel ? tr("這個函數的反導函數不能用初等函數寫出來，不是你的問題。", "This function has no elementary antiderivative. It isn't you.") : n ? tr("數值積分收斂，但我找不到一步一步的寫法。可能要用特殊技巧（參數微分、級數、複變）。", "The numeric integral converges, but I found no step-by-step route. It may need a special trick.") : tr("我會的方法都試過了，或走到一半有一行驗不過。寧可不給，也不給錯的。", "I tried every method I know, or a line failed its check. No answer beats a wrong one.")}</p></div>`;
    }
    function sidePlot(s) { try { st.G = plotOf(s); } catch (_e) { st.G = null; } if (!st.G) return ""; const k = s.p.kind; const cap = k === "i" ? tr("藍線是被積函數，紅線是反導函數。紅線的斜率就是藍線的高度。", "Blue is the integrand, red an antiderivative. Red's slope is blue's height.") : k === "d" ? (st.G.h ? tr("藍線是 f，紅線是 f′。拖著看，切線的斜率就是紅線的高度。", "Blue is f, red is f′. Drag: the tangent's slope is red's height.") : tr("藍線是 f。", "Blue is f.")) : k === "di" ? tr("黃色那塊就是這個定積分。", "The shaded region is the integral.") : k === "l" ? tr("拖著靠近看看。", "Drag closer and watch.") : k === "curve" ? tr("紅點極大、藍點極小、紫方塊反曲點。", "Red max, blue min, purple inflection.") : tr("虛線是近似。", "Dashed is the approximation."); return `<div class="sv-card"><h3>${tr("圖", "Graph")}</h3>${plotSvg(st.G)}<div class="sv-read" data-sv-read></div><p>${cap}</p></div>`; }
    function bindPlot() {
      const svg = ov.querySelector("[data-sv-plot]"); if (!svg || !st.G) return; const G = st.G, read = ov.querySelector("[data-sv-read]");
      const mv = (e) => { const r = svg.getBoundingClientRect(); probe(G, svg, read, Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))); };
      svg.addEventListener("pointerdown", (e) => { try { svg.setPointerCapture(e.pointerId); } catch (_e) { /* 無 */ } mv(e); }); svg.addEventListener("pointermove", mv);
      probe(G, svg, read, G.p.kind === "l" ? 0.56 : 0.64);
    }
    function judgeCard(s) { if (!s.answer && !s.dne && !s.diverges) return ""; return `<div class="sv-card"><h3>${tr("我的答案對嗎？", "Is my answer right?")}</h3><form data-sv-judge><input data-sv-mine autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${tr("打你算的", "Type yours")}" aria-label="${tr("我的答案", "My answer")}" value="${esc(st.mine ? st.mine.src : "")}"><button class="button secondary">${tr("對答案", "Check")}</button></form>${st.mine ? `<div class="sv-res ${st.mine.ok ? "is-ok" : "is-no"}" role="status">${st.mine.ok ? tr("對。", "Correct.") : st.mine.err ? "" : tr("還不對。", "Not yet.")} ${esc(st.mine.err || st.mine.hint || "")}</div>` : `<p>${tr("寫法不同沒關係，會自己比。", "Equivalent forms count.")}</p>`}</div>`; }
    function practiceCard(s) { if (!s.skill || !deps.practiceCount || deps.practiceCount(s.skill) < 3) return ""; return `<div class="sv-card"><h3>${tr("同型練三題", "Three more like this")}</h3><p>${tr("這題的關鍵是", "The key move here is ")}${esc(deps.skillLabel(s.skill))}${tr("。", ".")}</p><button type="button" class="button home-primary" data-sv="practice">${tr("練三題", "Practice")}</button></div>`; }
    function shareCard() { return `<div class="sv-card"><div class="sv-chips"><button type="button" data-sv="link">${tr("複製這題的連結", "Copy link")}</button><button type="button" data-sv="tex">${tr("複製 LaTeX", "Copy LaTeX")}</button><button type="button" data-sv="print">${tr("列印／存 PDF", "Print / PDF")}</button><button type="button" data-sv="new">${tr("換一題", "New problem")}</button></div><p data-sv-note role="status"></p></div>`; }
    const note = (m) => { const n = $("[data-sv-note]"); if (n) n.textContent = m; };
    const copy = (text, ok) => { const p = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(text) : Promise.reject(new Error("no")); p.then(() => note(ok), () => note(text)); };

    // ── 事件 ──
    ov.addEventListener("input", (e) => {
      const a = e.target.closest("[data-sv-arg]"); if (a) { st.args[a.dataset.svArg] = a.value; paintIn(); return; }
      if (e.target === input) { st.src = input.value; paintIn(); }
    });
    ov.addEventListener("submit", (e) => {
      e.preventDefault(); e.stopPropagation();
      if (e.target.matches("[data-sv-form]")) { st.src = input.value; if (st.src.trim()) { input.blur(); run(); } return; }
      const m = $("[data-sv-mine]").value.trim(); if (!m || !st.sol) return;
      try { st.mine = { src: m, ...S.judge(st.sol, m) }; } catch (err) { st.mine = { src: m, ok: false, err: err.message }; }
      st.fresh = -1; paint(); const f = $("[data-sv-mine]"); if (f) f.focus();
    });
    ov.addEventListener("pointerdown", (e) => { if (e.target.closest("[data-sv-key]")) e.preventDefault(); });
    ov.addEventListener("click", (e) => {
      e.stopPropagation();
      const hit = (q) => e.target.closest(q); let b;
      if ((b = hit("[data-sv-key]"))) { const ins = b.dataset.svKey; const s = input.selectionStart == null ? input.value.length : input.selectionStart, t = input.selectionEnd == null ? s : input.selectionEnd; const sel = input.value.slice(s, t); const txt = ins.includes("|") ? ins.replace("|", sel) : ins; const cur = s + (ins.includes("|") ? ins.indexOf("|") + sel.length : ins.length); input.value = input.value.slice(0, s) + txt + input.value.slice(t); input.focus(); input.setSelectionRange(cur, cur); st.src = input.value; paintIn(); return; }
      if ((b = hit("[data-sv-mode]"))) { st.mode = b.dataset.svMode; paintIn(); return; }
      if ((b = hit("[data-sv-eg]"))) { st.src = b.dataset.svEg; input.value = st.src; st.mode = "auto"; paintIn(); run(); return; }
      if ((b = hit("[data-sv-why]"))) { const i = Number(b.dataset.svWhy); st.openWhy = st.openWhy === i ? -1 : i; st.fresh = -1; paint(); return; }
      if ((b = hit("[data-sv-opt]"))) { const right = st.sol.lines[st.shown].title; if (!st.wrong.length) st.asked += 1; if (b.dataset.svOpt === right) { if (!st.wrong.length) st.first += 1; next(); } else { st.wrong.push(b.dataset.svOpt); st.fresh = -1; paint(); } return; }
      b = hit("[data-sv]"); if (!b) return;
      const k = b.dataset.sv;
      if (k === "close") close();
      if (k === "next") next();
      if (k === "all") next(true);
      if (k === "pick") { st.pick = !st.pick; st.wrong = []; st.fresh = -1; if (st.pick && st.shown >= st.sol.lines.length) { st.shown = 0; st.first = 0; st.asked = 0; } paint(); }
      if (k === "again") { Object.assign(st, { shown: 0, first: 0, asked: 0, wrong: [], openWhy: -1 }); if (st.pick) paint(); else next(); }
      if (k === "practice") { const id = st.sol.skill; close(); deps.practice(id); }
      if (k === "link") copy(`${window.location.origin}${window.location.pathname}#solve=${encodeURIComponent(st.src)}${st.mode === "auto" ? "" : `&m=${st.mode}`}`, tr("連結複製好了。", "Link copied."));
      if (k === "tex") { const s = st.sol; copy(s.status === "ok" ? `\\begin{aligned}\n${s.tex}\\\\\n${s.lines.map((l) => `&${l.tex}`).join("\\\\\n")}\n\\end{aligned}` : s.tex, tr("LaTeX 複製好了。", "LaTeX copied.")); }
      if (k === "print") { const was = st.shown, sol = st.sol; if (sol.status === "ok") { st.shown = sol.lines.length; st.fresh = -1; paint(); } document.body.classList.add("sv-print"); window.print(); document.body.classList.remove("sv-print"); if (sol.status === "ok") { st.shown = was; paint(); } }
      if (k === "new") { st.sol = null; st.src = ""; input.value = ""; st.mode = "auto"; paintIn(); paint(); ov.scrollTo(0, 0); input.focus(); }
    });
    paintIn(); paint();
    if (st.src.trim()) run(); else input.focus();
    return { close };
  }
  // 首頁那張卡的即時預覽
  function preview(src) { try { return { html: K(S.problemTex(readProblem({ src, mode: "auto", args: {} }).p)) }; } catch (e) { return { err: e.message }; } }
  window.BuzzSolvePage = { open, preview };
})();
