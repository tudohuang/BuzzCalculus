// ── 解題機：微分、積分、極限、泰勒、切線、曲線分析，一行一行（data-lazy="solver"）──
// 每一行都是一個「等於原題」的式子，裡面可以夾著還沒做完的 D／I／L 節點；寫出來之前先用跟推導無關的數值方法驗：
//   微分那一行 → 跟原函數的 Richardson 差分比；積分那一行 → 同一段區間上跟原被積函數的高斯積分比（換元的 u 也照實換區間）；
//   極限 → 逼近序列外插。驗不過的答案不給（status:"none"），驗不動的行不打勾（ok:null）。
// 純函式、不碰 DOM。tools/validate_solver.js 拿題庫自己的題目來考它。
(function (root) {
  "use strict";
  const C = root.BuzzCAS || (typeof require === "function" ? require("./cas.js") : null);
  const { rat, ZERO, ONE, NEG, TWO, HALF, E, PI, INF, sym, add, mul, pow, fn, neg, sub, div, sqrt, I, D, L, isN, isInt, is, num, eq, split, hasSym, map, subst, substVar, walk, size, ev, quad, tanhSinh, close, diff, outer, expand, poly, unpoly, ratPoly, pdiv, factor, numden, cancel, content, recontent, tex } = C;
  const zh = () => !(root.BuzzI18n && root.BuzzI18n.lang === "en");
  const tr = (a, b) => (zh() ? a : b);
  const V = (v) => sym(v);
  const T = (x) => tex(x);
  const dT = (v) => (v === "theta" ? "\\theta" : v);

  // 挑最短的寫法
  function tidy(x, v) {
    const opts = [x];
    const tryIt = (f) => { try { const r = f(); if (r) opts.push(r); } catch (_e) { /* 這個寫法不適用 */ } };
    tryIt(() => expand(x));
    tryIt(() => cancel(x, v));
    tryIt(() => { const [n, d] = numden(x); return div(recontent(expand(n)), recontent(d)); });
    tryIt(() => { const r = cancel(x, v); const [n, d] = numden(r); return div(recontent(n), recontent(d)); });
    tryIt(() => content(x));
    tryIt(() => pythag(expand(x)));
    const cost = (y) => T(y).replace(/\\(?:left|right|frac|,|cdot)/g, "").replace(/\\[a-z]+/g, "f").length;
    return opts.reduce((a, b) => (cost(b) < cost(a) - 0 ? b : a));
  }
  // c·sin²+c·cos² → c
  function pythag(x) {
    if (x.k !== "+") return x;
    const ts = x.a.slice();
    for (let i = 0; i < ts.length; i += 1) for (let j = 0; j < ts.length; j += 1) {
      if (i === j) continue;
      let hit = null;
      walk(ts[i], (n) => { if (!hit && n.k === "^" && n.b.k === "f" && n.b.f === "sin" && isInt(n.e) && n.e.n >= 2n) hit = n; });
      if (!hit) continue;
      const s2 = pow(hit.b, TWO), c2 = pow(fn("cos", hit.b.a), TWO);
      const r = div(ts[i], s2);
      if (eq(mul(r, c2), ts[j])) return pythag(add(ts.filter((_, k) => k !== i && k !== j).concat([r])));
    }
    return x;
  }

  // ═══ 微分 ═══
  function trivial(g, v) {
    if (!hasSym(g, v) || (g.k === "s")) return true;
    if (g.k === "+") return g.a.every((t) => trivial(t, v) && t.k !== "f");
    if (g.k === "*") { const fs = g.a.filter((t) => hasSym(t, v)); return fs.length === 1 && trivial(fs[0], v); }
    if (g.k === "^") return (g.b.k === "s" && !hasSym(g.e, v)) || (!hasSym(g.b, v) && g.e.k === "s");
    return g.k === "f" && g.a.k === "s" && g.f !== "abs";
  }
  function dStep(g, v) {
    const d = (x) => D(x, v);
    if (g.k === "+") return { e: add(g.a.map(d)), rule: "d.sum", title: tr("一項一項微", "Term by term"), why: tr("和的導數＝導數的和。", "The derivative of a sum is the sum of the derivatives.") };
    if (g.k === "*") {
      const c = g.a.filter((t) => !hasSym(t, v)), f = g.a.filter((t) => hasSym(t, v));
      if (c.length) return { e: mul(...c, d(mul(f))), rule: "d.const", title: tr("常數提出來", "Pull out the constant"), why: tr("常數倍不受微分影響。", "A constant factor passes through the derivative.") };
      const [n, m] = numden(g);
      if (hasSym(m, v) && !trigInv(g)) return { e: div(sub(mul(d(n), m), mul(n, d(m))), pow(m, TWO)), rule: "d.quot", title: tr("商法則", "Quotient rule"), why: tr("下乘上微，減上乘下微，除以下的平方。", "Low d-high minus high d-low, over low squared."), aside: [`f=${T(n)},\\quad g=${T(m)}`, "\\left(\\frac{f}{g}\\right)'=\\frac{f'g-fg'}{g^2}"] };
      const a = f[0], b = mul(f.slice(1));
      return { e: add(mul(d(a), b), mul(a, d(b))), rule: "d.prod", title: tr("乘法法則", "Product rule"), why: tr("前微後不微，加前不微後微。", "Differentiate one factor at a time and add."), aside: [`f=${T(a)},\\quad g=${T(b)}`, "(fg)'=f'g+fg'"] };
    }
    if (g.k === "^") {
      if (g.b.k === "f" && is(g.e, -1) && g.b.f === "cos") return chain(g, g.b.a, mul(g, fn("tan", g.b.a)), v);
      if (!hasSym(g.e, v)) { const o = mul(g.e, pow(g.b, sub(g.e, ONE))); return { e: mul(o, d(g.b)), rule: "d.chain", title: tr("冪次＋連鎖律", "Power rule with the chain rule"), why: tr("外層是次方：指數拿下來、次方減一，再乘裡面的導數。", "Bring the exponent down, lower it by one, then multiply by the inside derivative."), aside: [`u=${T(g.b)},\\quad \\frac{d}{d${v}}u^{n}=n\\,u^{n-1}\\,u'`] }; }
      if (!hasSym(g.b, v)) return { e: mul(g, fn("ln", g.b), d(g.e)), rule: "d.chain", title: tr("指數＋連鎖律", "Exponential with the chain rule"), why: eq(g.b, E) ? tr("e 的次方微完還是自己，再乘指數的導數。", "e^u stays itself, times the derivative of the exponent.") : tr("a 的次方微完多一個 ln a，再乘指數的導數。", "a^u picks up ln a, times the derivative of the exponent."), aside: [`u=${T(g.e)}`] };
      return { e: mul(g, d(mul(g.e, fn("ln", g.b)))), rule: "d.log", title: tr("對數微分", "Logarithmic differentiation"), why: tr("底跟指數都有變數，先取 ln：y′ = y·(ln y)′。", "Base and exponent both vary, so take ln: y′ = y·(ln y)′."), aside: [`\\ln y=${T(mul(g.e, fn("ln", g.b)))}`] };
    }
    if (g.k === "f") return chain(g, g.a, outer(g.f, g.a), v);
    if (g.k === "I" && g.lo && !hasSym(g.g, v)) return { e: sub(mul(substVar(g.g, g.v, g.hi), D(g.hi, v)), mul(substVar(g.g, g.v, g.lo), D(g.lo, v))), rule: "d.ftc", title: tr("微積分基本定理＋連鎖律", "FTC with the chain rule"), why: tr("被積函數代上限，乘上限的導數；再減掉下限那邊的。", "Integrand at the upper limit times its derivative, minus the same for the lower limit."), aside: [] };
    return null;
  }
  const trigInv = (g) => g.a.every((t) => t.k !== "^" || !isN(t.e) || t.e.n > 0n || (t.b.k === "f" && ["sin", "cos", "tan"].includes(t.b.f)) );
  const chain = (g, u, o, v) => ({ e: mul(o, D(u, v)), rule: "d.chain", title: tr("連鎖律", "Chain rule"), why: tr("外層照公式微、裡面不動，再乘裡面的導數。", "Differentiate the outside, keep the inside, then multiply by the inside derivative."), aside: [`u=${T(u)}`, `\\frac{d}{d${v}}${T(subst(g, u, V("u")))}=${T(subst(o, u, V("u")))}\\cdot u'`] });
  const firstOf = (x, k) => { let r = null; walk(x, (n) => { if (!r && n.k === k) r = n; }); return r; };
  function derivative(f, v, n) {
    const lines = []; let cur = f;
    for (let i = 0; i < n; i += 1) {
      const ref = cur; const label = n > 1 ? `f${i < 3 ? "'".repeat(i + 1) : `^{(${i + 1})}`}=` : "=";
      const check = (e) => checkDeriv(ref, e, v);
      let e = D(ref, v); let first = true;
      const push = (x, s) => { const last = lines[lines.length - 1]; if (last && T(x) === last.raw) return; lines.push({ tex: (first ? label : "=") + T(x), raw: T(x), title: s.title, why: s.why, aside: s.aside || [], rule: s.rule, ok: check(x), head: first && n > 1 }); first = false; };
      if (trivial(ref, v)) { e = diff(ref, v); push(e, { rule: "d.basic", title: tr("直接套公式", "Straight from the table"), why: tr("每一項都是基本導數。", "Every term is a basic derivative.") }); } else {
        for (let k = 0; k < 40; k += 1) {
          const p = firstOf(e, "D"); if (!p) break;
          if (trivial(p.g, v)) { e = resolve(e, v); continue; }
          const s = dStep(p.g, v); if (!s) return null;
          const raw = subst(e, p, s.e);
          e = resolve(raw, v);
          // 還有沒微的先留著寫一行，再代進去
          if (T(raw) !== T(e) && k === 0) push(raw, s);
          push(e, T(raw) !== T(e) && k === 0 ? { rule: "d.basic", title: tr("把會微的微掉", "Differentiate the pieces"), why: tr("剩下的都是基本導數。", "The remaining pieces are basic derivatives.") } : s);
        }
        if (firstOf(e, "D")) return null;
      }
      const t = tidy(e, v);
      if (T(t) !== T(e)) push(t, { rule: "d.tidy", title: tr("整理", "Simplify"), why: tr("同類項合併、約分、提公因式。", "Combine, cancel and factor.") });
      cur = t;
    }
    return { lines, F: cur };
  }
  const resolve = (e, v) => map(e, (n) => (n.k === "D" && n.v === v && trivial(n.g, v) ? diff(n.g, v) : null));
  function checkDeriv(f, e, v) {
    let n = 0;
    for (const p of C.PTS) {
      const g = (t) => ev(f, { [v]: t });
      const a = C.derivAt(g, p), b = (g(p + 1e-4) - g(p - 1e-4)) / 2e-4;
      if (!close(a, b, 1e-4) || Math.abs(a) > 1e9) continue;
      const y = ev(e, { [v]: p });
      if (!Number.isFinite(y)) continue;
      if (!close(a, y, 1e-5)) return false;
      n += 1;
    }
    return n >= 2 ? true : null;
  }

  // ═══ 積分 ═══
  const lin = (u, v) => { const p = poly(u, v, 3); return p && p.length === 2 ? p : null; };
  const quadr = (u, v) => { const p = poly(u, v, 3); return p && p.length === 3 ? p : null; };
  const ln = (x) => fn("ln", fn("abs", x));
  const posC = (x) => { const y = ev(x, {}); return Number.isFinite(y) && y > 0; };
  const proof = (g, v, F, rule, title, why, o = {}) => ({ g, v, F, rule, title, why, aside: [], kids: [], parts: F, ...o });

  function table(g, v) {
    const ok = (F, name) => proof(g, v, F, "i.table", tr("基本積分公式", "Table integral"), name || tr("這一型直接有公式。", "This one is in the table."), { direct: true });
    if (!hasSym(g, v)) return ok(mul(g, V(v)), tr("常數積出來乘上變數。", "A constant integrates to constant times the variable."));
    if (g.k === "s") return ok(mul(HALF, pow(g, TWO)), tr("冪次加一、除以新的冪次。", "Raise the power by one and divide by it."));
    if (g.k === "^") {
      const p = !hasSym(g.e, v) ? lin(g.b, v) : null;
      if (p) {
        if (is(g.e, -1)) return ok(div(ln(g.b), p[1]), tr("1/u 積出 ln|u|，除以裡面一次項的係數。", "1/u gives ln|u|, divided by the inner slope."));
        const e = add(g.e, ONE); return ok(div(pow(g.b, e), mul(p[1], e)), tr("冪次加一、除以新的冪次（裡面是一次式就再除以它的係數）。", "Raise the power, divide by it (and by the inner slope)."));
      }
      if (!hasSym(g.b, v)) { const q = lin(g.e, v); if (q) return ok(div(g, mul(q[1], fn("ln", g.b))), tr("指數函數積完還是自己，除以係數與 ln 底。", "An exponential integrates to itself over slope times ln(base).")); }
      if (g.b.k === "f" && isInt(g.e)) {
        const q = lin(g.b.a, v); const u = g.b.a, f = g.b.f, e = g.e.n;
        if (q) {
          if (f === "cos" && e === -2n) return ok(div(fn("tan", u), q[1]), tr("sec² 是 tan 的導數。", "sec² is the derivative of tan."));
          if (f === "sin" && e === -2n) return ok(neg(div(pow(fn("tan", u), NEG), q[1])), tr("csc² 是 −cot 的導數。", "csc² is the derivative of −cot."));
          if (f === "cos" && e === -1n) return ok(div(ln(add(pow(fn("cos", u), NEG), fn("tan", u))), q[1]), tr("∫sec u = ln|sec u + tan u|。", "∫sec u = ln|sec u + tan u|."));
          if (f === "sin" && e === -1n) return ok(div(ln(sub(pow(fn("sin", u), NEG), pow(fn("tan", u), NEG))), q[1]), tr("∫csc u = ln|csc u − cot u|。", "∫csc u = ln|csc u − cot u|."));
          if (f === "tan" && e === -1n) return ok(div(ln(fn("sin", u)), q[1]), tr("cot 積出 ln|sin|。", "cot integrates to ln|sin|."));
          if (f === "cosh" && e === -2n) return ok(div(fn("tanh", u), q[1]));
        }
      }
      const r = quadr(g.b, v);
      if (r && isN(g.e)) {
        const [c0, b0, a0] = r; const h = div(b0, mul(TWO, a0)); const k = sub(c0, div(pow(b0, TWO), mul(rat(4), a0))); const y = add(V(v), h);
        const sq = !is(b0, 0) ? tr("先配方成平方加常數，再套公式。", "Complete the square, then use the table.") : null;
        const asd = !is(b0, 0) ? [`${T(g.b)}=${is(a0, 1) ? "" : T(a0)}\\left(${T(y)}\\right)^2${C.negative(k) ? "" : "+"}${T(k)}`] : [];
        const done = (F, w) => { const pr = ok(F, sq || w); pr.aside = asd; return pr; };
        const pa = posC(a0), pk = posC(k);
        if (is(k, 0)) return null;
        if (is(g.e, -1)) {
          if (pa === pk) { const s = sqrt(div(a0, k)); const A = pa ? ONE : NEG; const c = sqrt(mul(a0, k)); return done(mul(A, div(fn("atan", mul(s, y)), c)), tr("分母是平方加正的常數 → arctan。", "Square plus a positive constant → arctan.")); }
          const m = sqrt(neg(div(k, a0))); // a(y²−m²)
          return done(mul(div(ONE, mul(TWO, a0, m)), sub(ln(sub(y, m)), ln(add(y, m)))), tr("y² − m² 的倒數 → ln 的差。", "1/(y² − m²) gives a difference of logs."));
        }
        if (g.e.key === "-1/2") {
          if (!pa && pk) return done(div(fn("asin", mul(sqrt(neg(div(a0, k))), y)), sqrt(neg(a0))), tr("根號裡是常數減平方 → arcsin。", "Root of constant minus square → arcsin."));
          if (pa) return done(div(ln(add(mul(sqrt(a0), y), sqrt(g.b))), sqrt(a0)), tr("根號裡是平方加減常數 → ln|y + √(y² ± c)|。", "Root of square ± constant → ln|y + √(y² ± c)|."));
        }
      }
    }
    if (g.k === "f") {
      const q = lin(g.a, v); const u = g.a;
      if (q) {
        const F = { sin: () => neg(fn("cos", u)), cos: () => fn("sin", u), tan: () => neg(ln(fn("cos", u))), sinh: () => fn("cosh", u), cosh: () => fn("sinh", u), tanh: () => fn("ln", fn("cosh", u)) }[g.f];
        if (F) return ok(div(F(), q[1]), is(q[1], 1) ? undefined : tr("裡面是一次式，多除一個係數。", "The inside is linear, so divide by its slope."));
      }
    }
    if (g.k === "*" && g.a.length === 2) { // sec tan、csc cot
      const c = g.a.find((t) => t.k === "^" && is(t.e, -1) && t.b.k === "f"); const t = g.a.find((x) => x !== c && ((x.k === "f" && x.f === "tan") || (x.k === "^" && is(x.e, -1) && x.b.k === "f" && x.b.f === "tan")));
      if (c && t) { const q = lin(c.b.a, v); const ta = t.k === "f" ? t.a : t.b.a; if (q && eq(ta, c.b.a)) { if (c.b.f === "cos" && t.k === "f") return ok(div(c, q[1]), tr("sec·tan 是 sec 的導數。", "sec·tan is the derivative of sec.")); if (c.b.f === "sin" && t.k === "^") return ok(neg(div(c, q[1]))); } }
    }
    return null;
  }

  const NONEL = [(g, v) => g.k === "^" && eq(g.b, E) && (poly(g.e, v) || []).length >= 3,
    (g, v) => g.k === "f" && ["sin", "cos"].includes(g.f) && (poly(g.a, v) || []).length >= 3,
    (g, v) => g.k === "*" && g.a.length === 2 && g.a.some((t) => t.key === `(^${v} -1/1)`) && g.a.some((t) => (t.k === "f" && ["sin", "cos"].includes(t.f) && lin(t.a, v)) || (t.k === "^" && eq(t.b, E) && lin(t.e, v))),
    (g, v) => g.k === "^" && is(g.e, -1) && g.b.k === "f" && g.b.f === "ln" && lin(g.b.a, v)];
  const nonElementary = (g, v) => NONEL.some((f) => { const r = split(g)[1]; return f(r, v); });

  class Search {
    constructor(v) { this.memo = new Map(); this.budget = 2600; this.used = new Set([v]); this.deadline = Date.now() + 2500; }
    fresh(pref) { const list = [pref, "u", "w", "s", "p", "q", "z"].filter(Boolean); const r = list.find((n) => !this.used.has(n)) || `u${this.used.size}`; return r; }
    go(g, v, depth) {
      const id = `${g.key}|${v}`;
      const m = this.memo.get(id);
      if (m && (m.p || m.depth <= depth || m.busy)) return m.busy ? null : m.p;
      this.budget -= 1;
      if (this.budget < 0 || depth > 11 || size(g) > 120 || Date.now() > this.deadline) return null;
      this.memo.set(id, { busy: true });
      let p = null;
      const keep = new Set(this.used); this.used.add(v);
      for (const r of RULES) { try { p = r(this, g, v, depth); } catch (e) { if (!(e instanceof C.Undefined)) throw e; p = null; } if (p) break; }
      this.used = keep;
      this.memo.set(id, { p, depth });
      return p;
    }
    kid(g, v, depth, nv) { const keep = new Set(this.used); if (nv) this.used.add(nv); const p = this.go(g, v, depth + 1); this.used = keep; return p; }
  }

  const ruleTable = (S, g, v) => table(g, v);
  function ruleConst(S, g, v, d) {
    if (g.k !== "*") return null;
    const c = g.a.filter((t) => !hasSym(t, v)); if (!c.length) return null;
    const r = mul(g.a.filter((t) => hasSym(t, v))); const k = S.go(r, v, d); if (!k) return null;
    return proof(g, v, mul(...c, k.F), "i.const", tr("常數提到外面", "Pull out the constant"), tr("常數倍可以移到積分外。", "A constant factor moves outside."), { parts: mul(...c, I(r, v)), kids: [k], quiet: true, direct: k.direct });
  }
  function ruleSum(S, g, v, d) {
    if (g.k !== "+") return null;
    const ks = []; for (const t of g.a) { const k = S.kid(t, v, d); if (!k) return null; ks.push(k); }
    return proof(g, v, add(ks.map((k) => k.F)), "i.sum", tr("一項一項積", "Term by term"), tr("和的積分＝積分的和。", "Integrate each term."), { parts: add(g.a.map((t) => I(t, v))), kids: ks, direct: ks.every((k) => k.direct) });
  }
  // (…)^n、n ≥ 3：硬乘開會爆成一長串，先看把括號換成 u 之後是不是只剩一兩項
  function rulePowSub(S, g, v, d) {
    const bs = new Map(); walk(g, (n) => { if (n.k === "^" && isN(n.e) && (n.e.d === 1n ? n.e.n >= 3n || n.e.n <= -2n : true) && n.b.k === "+" && hasSym(n.b, v)) bs.set(n.b.key, n); });
    if (!bs.size || bs.size > 2 || table(g, v)) return null;
    for (const n of bs.values()) {
      const most = n.e.d === 1n && n.e.n >= 3n ? 3 : 1;
      const p = subProof(S, g, v, d, n.b, false, (h, u) => { let e; try { e = expand(h); } catch (_e) { return false; } const ts = e.k === "+" ? e.a : [e]; return ts.length <= most && ts.every((t) => { const r = split2(t, u); return r.k === "s" || isN(r) || (r.k === "^" && r.b.k === "s" && isN(r.e)); }); });
      if (p) return p;
    }
    return null;
  }
  function ruleAlgebra(S, g, v, d) { // 乘開或拆分子後每一項都是公式
    if (g.k !== "*" && g.k !== "^") return null;
    const e = expand(g); if (eq(e, g) || e.k !== "+" || e.a.length > 8) return null;
    if (!e.a.every((t) => table(split2(t, v), v))) return null;
    const k = S.go(e, v, d); if (!k) return null;
    return proof(g, v, k.F, "i.algebra", tr("先乘開", "Expand first"), tr("乘開、拆項之後每一項都有公式。", "Expanded, every term is in the table."), { parts: I(e, v), kids: [k] });
  }
  const split2 = (t, v) => (t.k === "*" ? mul(t.a.filter((x) => hasSym(x, v))) : t);

  // 換元
  function cands(g, v) {
    const out = new Map(); const put = (x) => { if (hasSym(x, v) && x.k !== "s" && x.k !== "n" && !out.has(x.key)) out.set(x.key, x); };
    walk(g, (n) => {
      if (n.k === "^") { if (n.b.k === "+" || n.b.k === "f" || n.b.k === "^" || n.b.k === "*") put(n.b); if (hasSym(n.e, v)) { put(n.e); put(n); if (eq(n.b, E)) put(pow(E, V(v))); } if (n.b.k === "f" && n.b.f === "cos" && isN(n.e) && n.e.n < 0n) put(pow(n.b, NEG)); if (n.b.k === "s" && isN(n.e) && n.e.d !== 1n) put(pow(n.b, rat(1, n.e.d))); else if (n.b.k === "s" && isInt(n.e) && n.e.n > 1n) { put(n); if (n.e.n % 2n === 0n && n.e.n > 2n) put(pow(n.b, rat(n.e.n / 2n))); } if (isN(n.e) && n.e.d === 2n) put(n.e.n < 0n ? pow(n.b, HALF) : n); }
      if (n.k === "f") { put(n); put(n.a); }
      if (n.k === "+" && n !== g) put(n);
    });
    // x dx 這種：被積函數有 x^k，試 x^(k+1)
    walk(g, (n) => { if (n.k === "^" && n.b.k === "s" && n.b.v === v && isInt(n.e) && n.e.n > 0n && n.e.n < 7n) put(pow(V(v), rat(n.e.n + 1n))); });
    if (g.k === "*" && g.a.some((t) => t.k === "s" && t.v === v)) put(pow(V(v), TWO));
    walk(g, (n) => { if (n.k === "^" && n.b.k === "f" && (n.b.f === "sin" || n.b.f === "cos") && isInt(n.e) && n.e.n % 2n !== 0n && n.e.n > 1n) put(fn(n.b.f === "sin" ? "cos" : "sin", n.b.a)); if (n.k === "f" && n.f === "tan") { put(fn("cos", n.a)); put(pow(fn("cos", n.a), NEG)); } if (n.k === "^" && n.b.k === "f" && n.b.f === "cos" && isInt(n.e) && n.e.n < 0n && n.e.n % 2n === 0n) put(fn("tan", n.b.a)); });
    return [...out.values()].slice(0, 26);
  }
  function inU(q, phi, v, u) { // 把 q 裡的 v 全換成 u；換不掉回 null
    const U = V(u);
    const rep = (x) => map(x, (n) => {
      if (n.key === phi.key) return U;
      if (n.k === "^" && isN(n.e)) {
        if (n.b.key === phi.key) return pow(U, n.e);
        if (phi.k === "^" && n.b.key === phi.b.key && isN(phi.e)) { const r = div(n.e, phi.e); if (isInt(r) || phi.e.n === 1n) return pow(U, r); }
      }
      if (n.k === "^" && phi.k === "^" && n.b.key === phi.b.key && !isN(phi.e)) { const r = div(n.e, phi.e); if (isN(r)) return pow(U, r); if (n.e.k === "+") { /* e^{2x+1} */ const p = poly(n.e, v, 2), w = poly(phi.e, v, 2); if (p && w && p.length === 2 && w.length === 2 && isN(p[1]) && isN(w[1]) && is(w[0], 0)) return mul(pow(U, div(p[1], w[1])), pow(n.b, p[0])); } }
      if (n.k === "f" && phi.k === "f" && n.a.key === phi.a.key) {
        if (phi.f === "sin" && n.f === "cos" || phi.f === "cos" && n.f === "sin") return null;
      }
      return null;
    });
    let r = rep(q);
    if (!hasSym(r, v)) return r;
    // 三角恆等式
    if (phi.k === "^" && isN(phi.e) && phi.b.k === "f" && phi.b.f === "tan") { const tu = pow(U, div(ONE, phi.e)); r = map(r, (n) => (n.k === "^" && isInt(n.e) && n.e.n % 2n === 0n && n.b.k === "f" && n.b.f === "cos" && eq(n.b.a, phi.b.a) ? pow(add(ONE, pow(tu, TWO)), rat(-n.e.n / 2n)) : n.key === phi.b.key ? tu : null)); if (!hasSym(r, v)) return r; }
    const trig = phi.k === "f" ? [phi.f, phi.a] : phi.k === "^" && is(phi.e, -1) && phi.b.k === "f" && phi.b.f === "cos" ? ["sec", phi.b.a] : null;
    if (trig) {
      const even = (n, f) => n.k === "^" && isInt(n.e) && n.e.n % 2n === 0n && n.b.k === "f" && n.b.f === f && eq(n.b.a, trig[1]);
      const half = (n) => rat(n.e.n / 2n); const u2 = pow(U, TWO);
      const base = trig[0] === "sin" || trig[0] === "cos" ? map(r, (n) => (n.k === "f" && n.f === "tan" && eq(n.a, trig[1]) ? div(fn("sin", n.a), fn("cos", n.a)) : null)) : r;
      r = rep(map(base, (n) => {
        if (trig[0] === "sin" && even(n, "cos")) return pow(sub(ONE, u2), half(n));
        if (trig[0] === "cos" && even(n, "sin")) return pow(sub(ONE, u2), half(n));
        if (trig[0] === "tan" && even(n, "cos")) return pow(add(ONE, u2), neg(half(n)));
        if (trig[0] === "tan" && even(n, "sin")) return mul(pow(u2, half(n)), pow(add(ONE, u2), neg(half(n))));
        if (trig[0] === "sec" && even(n, "tan")) return pow(sub(u2, ONE), half(n));
        if (trig[0] === "sec" && n.k === "^" && isInt(n.e) && n.b.k === "f" && n.b.f === "cos" && eq(n.b.a, trig[1])) return pow(U, neg(n.e));
        return null;
      }));
      if (!hasSym(r, v)) return r;
    }
    if (phi.k === "f" && (phi.f === "ln" || phi.f === "asin")) { const q0 = poly(phi.a, v, 2); if (q0 && q0.length === 2) { const w = phi.f === "ln" ? pow(E, U) : fn("sin", U); r = substVar(r, v, div(sub(w, q0[0]), q0[1])); if (phi.f === "asin") r = map(r, (n) => (n.k === "+" && C.same(n, pow(fn("cos", U), TWO), u) ? pow(fn("cos", U), TWO) : null)); if (phi.f === "asin") r = map(r, (n) => (n.k === "f" && n.f === "abs" && n.a.k === "f" && n.a.f === "cos" ? n.a : null)); if (!hasSym(r, v)) return r; } }
    // 反解 v：一次式、或 c·v^n + 常數
    let inner = phi, rhs = U;
    if (phi.k === "^" && isN(phi.e) && phi.b.k === "+") { inner = phi.b; rhs = pow(U, div(ONE, phi.e)); }
    const p = poly(inner, v, 12);
    if (p) {
      const nz = p.map((c, i) => (i && !is(c, 0) ? i : 0)).filter(Boolean);
      if (nz.length === 1) {
        const n = nz[0]; const xn = div(sub(rhs, p[0]), p[n]);
        r = map(r, (t) => {
          if (n === 1 && t.k === "s" && t.v === v) return xn;
          if (t.k === "^" && t.b.k === "s" && t.b.v === v && isInt(t.e) && t.e.n % BigInt(n) === 0n) return pow(xn, rat(t.e.n / BigInt(n)));
          return null;
        });
        if (!hasSym(r, v)) return r;
      }
    }
    return null;
  }
  function subProof(S, g, v, d, phi, strict, accept) {
    const dp = diff(phi, v); if (is(dp, 0)) return null;
    const u = S.fresh(phi.k === "f" && phi.f === "tan" && phi.a.k === "*" ? "t" : "u");
    let best = null;
    const num0 = recontent(g), den0 = recontent(tidyQ(dp, v));
    for (const q of [div(g, dp), div(num0, den0), () => cancel(div(g, dp), v), () => cancel(expand(div(expand(g), dp)), v)]) {
      let qq; try { qq = typeof q === "function" ? q() : q; } catch (e) { if (e instanceof C.Undefined) continue; throw e; }
      const r = inU(qq, phi, v, u); if (r) { best = r; break; }
    }
    if (!best) return null;
    if (strict && size(best) > size(g)) return null;
    if (best.key === subst(g, V(v), V(u)).key) return null;
    let h = best;
    try { const t2 = expand(h); if (size(t2) < size(h)) h = t2; } catch (_e) { /* 維持 */ }
    if (accept && !accept(h, u)) return null;
    const k = S.kid(h, u, d, u); if (!k) return null;
    const F = back(k.F, u, phi, v);
    return proof(g, v, F, "i.usub", tr("變數變換（換元）", "Substitution"), tr("被積函數裡看得到某個東西，跟它的導數 —— 把它整個換成新變數。", "A piece of the integrand appears together with its derivative, so rename it."), {
      aside: [`${dT(u)}=${T(phi)}`, `d${dT(u)}=${is(dp, 1) ? "" : dp.k === "+" ? `\\left(${T(dp)}\\right)` : T(dp)}\\,d${dT(v)}`], parts: I(h, u), kids: [k], sub: { u, phi }, post: tr("換回原來的變數", "Substitute back") });
  }
  const tidyQ = (x, v) => { try { return tidy(x, v); } catch (_e) { return x; } };
  const back = (F, u, phi, v) => substVar(F, u, phi);
  function ruleUsub(S, g, v, d) {
    if (g.k === "+" && g.a.length > 3) return null;
    for (const phi of cands(g, v)) { if (lin(phi, v)) continue; const p = subProof(S, g, v, d, phi, true); if (p) return p; }
    return null;
  }
  function ruleUsubLoose(S, g, v, d) {
    for (const phi of cands(g, v)) { const p = subProof(S, g, v, d, phi, false); if (p) return p; }
    return null;
  }
  // 根號一次式：u = (ax+b)^(1/q)
  function ruleRoot(S, g, v, d) {
    const bases = new Map();
    walk(g, (n) => { if (n.k === "^" && isN(n.e) && n.e.d !== 1n && hasSym(n.b, v)) { const o = bases.get(n.b.key); const q = n.e.d; bases.set(n.b.key, [n.b, o ? (o[1] * q) / gcdB(o[1], q) : q]); } });
    if (bases.size !== 1) return null;
    const [b, q] = [...bases.values()][0]; const p = lin(b, v); if (!p) return null;
    const u = S.fresh("u"), U = V(u); const x = div(sub(pow(U, rat(q)), p[0]), p[1]); const dx = div(mul(rat(q), pow(U, rat(q - 1n))), p[1]);
    const h0 = map(g, (n) => (n.k === "^" && isN(n.e) && n.b.key === b.key ? pow(U, rat(n.e.n * q, n.e.d)) : n.key === b.key ? pow(U, rat(q)) : n.k === "s" && n.v === v ? x : null));
    const h = cancel(mul(h0, dx), u);
    const k = S.kid(h, u, d, u); if (!k) return null;
    const phi = pow(b, rat(1, q));
    return proof(g, v, substVar(k.F, u, phi), "i.usub", tr("把根號整個換掉", "Rationalize the root"), tr("根號裡是一次式：整個根號設成新變數，根號就消失了。", "The radicand is linear: rename the whole root and it disappears."), { aside: [`${u}=${T(phi)}`, `${dT(v)}=${T(x)},\\quad d${dT(v)}=${T(dx)}\\,d${u}`], parts: I(h, u), kids: [k], sub: { u, phi }, post: tr("換回原來的變數", "Substitute back") });
  }
  const gcdB = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };
  // e^x 的有理式
  function ruleExp(S, g, v, d) {
    let ok = true, any = false; let unit = null;
    walk(g, (n) => { if (n.k === "^" && eq(n.b, E) && hasSym(n.e, v)) { const p = lin(n.e, v); if (!p || !isN(p[1])) ok = false; else { any = true; const a = p[1].n < 0n ? neg(p[1]) : p[1]; unit = unit ? rat(gcdB(unit.n * a.d, a.n * unit.d), unit.d * a.d) : a; } } if (n.k === "f") ok = ok && !hasSym(n, v); });
    if (!ok || !any) return null;
    const u = S.fresh("u"), U = V(u), phi = pow(E, mul(unit, V(v)));
    const r = map(g, (n) => { if (n.k === "^" && eq(n.b, E) && hasSym(n.e, v)) { const p = lin(n.e, v); return mul(pow(U, div(p[1], unit)), pow(E, p[0])); } return null; });
    if (hasSym(r, v)) return null;
    const h = cancel(div(r, mul(unit, U)), u);
    const k = S.kid(h, u, d, u); if (!k) return null;
    return proof(g, v, substVar(k.F, u, phi), "i.usub", tr("令 u = 指數函數", "Let u be the exponential"), tr("整條式子都是同一個指數函數組成的：換成 u 就變成有理函數。", "Everything is built from one exponential, so it becomes a rational function."), { aside: [`${u}=${T(phi)}`, `d${dT(v)}=${T(div(ONE, mul(unit, U)))}\\,d${u}`], parts: I(h, u), kids: [k], sub: { u, phi }, post: tr("換回原來的變數", "Substitute back") });
  }
  // 三角：偶次半角、積化和差、tan²=sec²−1、sec 奇次的遞推
  function ruleTrig(S, g, v, d) {
    const re = (h, title, why, aside, rule = "i.trig") => { const k = S.kid(h, v, d); return k ? proof(g, v, k.F, rule, title, why, { aside, parts: I(h, v), kids: [k] }) : null; };
    const fs = (g.k === "*" ? g.a : [g]);
    const part = fs.map((f) => (f.k === "f" ? { f: f.f, a: f.a, e: 1n } : f.k === "^" && f.b.k === "f" && isInt(f.e) ? { f: f.b.f, a: f.b.a, e: f.e.n } : null));
    if (part.some((p) => !p || !["sin", "cos", "tan"].includes(p.f) || !lin(p.a, v))) {
      // 多項式×sin² 之類：先降次
      const sq = fs.find((f) => f.k === "^" && is(f.e, 2) && f.b.k === "f" && (f.b.f === "sin" || f.b.f === "cos") && lin(f.b.a, v));
      if (sq) { const c2 = fn("cos", expand(mul(TWO, sq.b.a))); const r = mul(HALF, sq.b.f === "sin" ? sub(ONE, c2) : add(ONE, c2)); return re(expand(subst(g, sq, r)), tr("半角公式降次", "Half-angle identity"), tr("平方的三角函數先降成一次。", "Lower the square to a first power."), [`${T(sq)}=${T(r)}`]); }
      return null;
    }
    const args = new Set(part.map((p) => p.a.key));
    if (args.size === 2 && part.length === 2 && part.every((p) => p.e === 1n && p.f !== "tan")) {
      const [p, q] = part; const s = expand(add(p.a, q.a)), m = expand(sub(p.a, q.a));
      const r = p.f === "sin" && q.f === "sin" ? mul(HALF, sub(fn("cos", m), fn("cos", s))) : p.f === "cos" && q.f === "cos" ? mul(HALF, add(fn("cos", m), fn("cos", s))) : p.f === "sin" ? mul(HALF, add(fn("sin", s), fn("sin", m))) : mul(HALF, sub(fn("sin", s), fn("sin", m)));
      return re(r, tr("積化和差", "Product to sum"), tr("兩個不同角度的三角函數相乘，拆成和就好積。", "A product of different angles becomes a sum."), [`${T(g)}=${T(r)}`]);
    }
    if (args.size !== 1) return null;
    const a = part[0].a; const get = (f) => (part.find((p) => p.f === f) || { e: 0n }).e;
    const s = get("sin"), c = get("cos"), t = get("tan");
    if (t === 0n && s >= 0n && c >= 0n && s % 2n === 0n && c % 2n === 0n && s + c > 0n) {
      const c2 = fn("cos", expand(mul(TWO, a))); const S2 = mul(HALF, sub(ONE, c2)), C2 = mul(HALF, add(ONE, c2));
      return re(expand(mul(powE(S2, s / 2n), powE(C2, c / 2n))), tr("半角公式降次", "Half-angle identity"), tr("sin、cos 都是偶次，用半角公式把次數降下來。", "Both powers are even: use half-angle identities."), [`\\sin^2 ${T(a)}=${T(S2)},\\quad \\cos^2 ${T(a)}=${T(C2)}`]);
    }
    const sec2 = pow(fn("cos", a), rat(-2)), tan = fn("tan", a);
    if (s === 0n && c === 0n && t >= 2n) return re(expand(sub(mul(pow(tan, rat(t - 2n)), sec2), pow(tan, rat(t - 2n)))), "tan² = sec² − 1", tr("抽一個 tan² 出來換成 sec² − 1。", "Trade one tan² for sec² − 1."), [`${T(g)}=${T(pow(tan, rat(t - 2n)))}\\left(\\sec^2 ${T(a)}-1\\right)`]);
    if (s === 0n && c === 0n && t <= -2n) return re(expand(sub(mul(pow(tan, rat(t + 2n)), pow(fn("sin", a), rat(-2))), pow(tan, rat(t + 2n)))), "cot² = csc² − 1", tr("抽一個 cot² 出來換成 csc² − 1。", "Trade one cot² for csc² − 1."), []);
    if (s === 0n && t > 0n && t % 2n === 0n && c < 0n && c % 2n !== 0n) return re(expand(mul(powE(sub(sec2, ONE), t / 2n), pow(fn("cos", a), rat(c)))), "tan² = sec² − 1", tr("全部換成 sec 的次方。", "Write everything in sec."), []);
    if (c < 0n && s > 0n && s % 2n === 0n && t === 0n && (-c) % 2n === 1n) return re(expand(mul(powE(sub(ONE, pow(fn("cos", a), TWO)), s / 2n), pow(fn("cos", a), rat(c)))), "sin² = 1 − cos²", tr("偶次的 sin 換成 cos。", "Trade even sin for cos."), []);
    if (s === 0n && t === 0n && c <= -3n && (-c) % 2n === 1n) { // ∫sec^n
      const n = rat(-c); const q = lin(a, v)[1]; const n1 = sub(n, ONE), n2 = sub(n, TWO); const low = pow(fn("cos", a), neg(n2));
      const k = S.kid(low, v, d); if (!k) return null;
      const A = div(mul(low, tan), mul(q, n1)), B = div(n2, n1);
      return proof(g, v, add(A, mul(B, k.F)), "i.parts", tr("sec 的遞推公式（分部＋移項）", "Reduction formula for sec"), tr("拆成 sec^{n−2}·sec²，分部一次，再把原積分移到同一邊。", "Split off sec², integrate by parts, and move the original integral over."), { aside: [`\\int\\sec^{n}u\\,du=\\frac{\\sec^{n-2}u\\tan u}{n-1}+\\frac{n-2}{n-1}\\int\\sec^{n-2}u\\,du`], parts: add(A, mul(B, I(low, v))), kids: [k] });
    }
    return null;
  }
  const powE = (b, n) => (n === 0n ? ONE : pow(b, rat(n)));
  // 有理函數
  function ruleRational(S, g, v, d) {
    const [n, m] = numden(g); if (!hasSym(m, v)) return null;
    const p0 = poly(n, v), q0 = poly(m, v); if (!ratPoly(p0) || !ratPoly(q0)) return null;
    const re = (h, rule, title, why, aside) => { if (h.key === g.key) return null; const k = S.kid(h, v, d); return k ? proof(g, v, k.F, rule, title, why, { aside, parts: I(h, v), kids: [k] }) : null; };
    const c = cancel(g, v); if (c.key !== g.key && size(c) < size(g)) return re(c, "i.algebra", tr("先約分", "Cancel first"), tr("分子分母有公因式。", "Numerator and denominator share a factor."), []);
    if (p0.length >= q0.length) {
      const [q, r] = pdiv(p0, q0); const h = add(unpoly(q, v), div(unpoly(r, v), m));
      return re(h, "i.division", tr("長除法", "Long division"), tr("分子次數不比分母低，先除出商來。", "The numerator's degree is too high: divide first."), [`${T(div(n, m))}=${T(h)}`]);
    }
    const f = factor(q0); const tot = f.fs.reduce((s, [x, e]) => s + (x.length - 1) * e, 0);
    if (f.fs.some(([x]) => x.length > 3) || tot !== q0.length - 1) return null;
    if (f.fs.length === 1) {
      const [x, e] = f.fs[0];
      if (x.length === 3) { // (Ax+B)/quad^e
        const A = p0[1] || ZERO, B = p0[0]; const Q = unpoly(x, v); const pw = pow(Q, rat(-e)); const cc = pow(f.c, NEG);
        if (p0.length > 2) { /* 部分分式往下走 */ } else {
          if (is(A, 0)) return null;
          if (is(B, 0) && is(x[1], 0)) return null; // u 代換會吃
          const a = div(A, TWO); const b = sub(B, mul(a, x[1]));
          const t1 = mul(cc, a, add(mul(TWO, V(v)), x[1]), pw), t2 = mul(cc, b, pw);
          const k1 = S.kid(C.mk2(ONE, mul(add(mul(TWO, V(v)), x[1]), pw)), v, d), k2 = is(b, 0) ? null : S.kid(pw, v, d);
          if (!k1 || (!is(b, 0) && !k2)) return null;
          const i1 = mul(cc, a, I(mul(add(mul(TWO, V(v)), x[1]), pw), v)), i2 = mul(cc, b, I(pw, v));
          if (is(b, 0)) return null;
          return proof(g, v, add(mul(cc, a, k1.F), mul(cc, b, k2.F)), "i.partial", tr("拆成「分母的導數」＋常數", "Split off the derivative of the denominator"), tr("一塊湊成 分母′/分母（積出 ln），剩下常數那塊配方（積出 arctan）。", "One piece is denominator′/denominator (a log); the rest is an arctan."), { aside: [`${T(div(n, m))}=${T(t1)}${C.negative(t2) ? "" : "+"}${T(t2)}`], parts: add(i1, i2), kids: [k1, k2] });
        }
      }
    }
    if (f.fs.length === 1 && f.fs[0][0].length === 3 && f.fs[0][1] === 1) return null;
    if (f.fs.length === 1 && f.fs[0][0].length === 2 && p0.length === 1) return re(mul(p0[0], pow(f.c, NEG), pow(unpoly(f.fs[0][0], v), rat(-f.fs[0][1]))), "i.algebra", tr("分母是完全次方", "The denominator is a perfect power"), tr("先因式分解。", "Factor it first."), []);
    // 未知數
    const un = []; f.fs.forEach(([x, e]) => { for (let i = 1; i <= e; i += 1) for (let j = 0; j < x.length - 1; j += 1) un.push({ x, i, j }); });
    if (un.length > 8) return null;
    const N = q0.length - 1; const full = f.fs.reduce((acc, [x, e]) => { for (let i = 0; i < e; i += 1) acc = C.pmul(acc, x); return acc; }, [ONE]);
    const cols = un.map((w) => { let den = [ONE]; for (let i = 0; i < w.i; i += 1) den = C.pmul(den, w.x); let col = pdiv(full, den)[0]; for (let j = 0; j < w.j; j += 1) col = [ZERO].concat(col); return col; });
    const M = Array.from({ length: N }, (_, r) => cols.map((c0) => c0[r] || ZERO).concat([div(p0[r] || ZERO, f.c)]));
    const sol = gauss(M); if (!sol) return null;
    const groups = []; un.forEach((w, i) => { let o = groups.find((z) => z.x === w.x && z.i === w.i); if (!o) { o = { x: w.x, i: w.i, c: [] }; groups.push(o); } o.c[w.j] = sol[i]; });
    const ts = groups.filter((o) => o.c.some((z) => !is(z, 0))).map((o) => mul(unpoly(o.c, v), pow(unpoly(o.x, v), rat(-o.i))));
    const h = add(ts); if (ts.length < 2 && h.key === g.key) return null;
    const fac = mul(f.c, ...f.fs.map(([x, e]) => pow(unpoly(x, v), rat(e))));
    const L0 = "ABCDEFGHJ"; let li = 0;
    const form = groups.map((o) => `\\frac{${o.x.length === 2 ? L0[li++] : `${L0[li++]}${v}+${L0[li++]}`}}{${T(pow(unpoly(o.x, v), rat(o.i)))}}`).join("+");
    return re(h, "i.partial", tr("部分分式", "Partial fractions"), tr("分母因式分解，拆成簡單分式的和，係數比對出來。", "Factor the denominator and split into simple fractions."), [`${T(m)}=${T(fac)}`, form]);
  }
  function gauss(M) {
    const n = M.length;
    for (let i = 0; i < n; i += 1) { let p = i; while (p < n && is(M[p][i], 0)) p += 1; if (p === n) return null; [M[i], M[p]] = [M[p], M[i]]; const c = M[i][i]; M[i] = M[i].map((x) => div(x, c)); for (let r = 0; r < n; r += 1) if (r !== i && !is(M[r][i], 0)) { const k = M[r][i]; M[r] = M[r].map((x, j) => sub(x, mul(k, M[i][j]))); } }
    return M.map((r) => r[n]);
  }
  // 分部
  function ruleCyclic(S, g, v) {
    if (g.k !== "*" || g.a.length !== 2) return null;
    const e = g.a.find((t) => t.k === "^" && !hasSym(t.b, v) && lin(t.e, v)), t = g.a.find((x) => x.k === "f" && (x.f === "sin" || x.f === "cos") && lin(x.a, v));
    if (!e || !t) return null;
    const a = mul(lin(e.e, v)[1], fn("ln", e.b)), b = lin(t.a, v)[1]; const o = fn(t.f === "sin" ? "cos" : "sin", t.a); const sg = t.f === "sin" ? ONE : NEG;
    const l1 = sub(div(mul(e, t), a), mul(sg, div(b, a), I(mul(e, o), v)));
    const l2 = add(div(mul(e, t), a), neg(mul(sg, div(b, pow(a, TWO)), e, o)), neg(mul(div(pow(b, TWO), pow(a, TWO)), I(g, v))));
    const F = div(mul(e, C.mk2(ONE, sub(mul(a, t), mul(sg, b, o)))), add(pow(a, TWO), pow(b, TWO)));
    return proof(g, v, F, "i.cyclic", tr("循環分部", "Cyclic integration by parts"), tr("指數乘三角：分部兩次，原積分會自己跑回來。", "Exponential times trig: after two rounds the original integral returns."), {
      chain: [{ e: l1, title: tr("第一次分部", "First round of parts"), why: tr("指數當 dv，三角當 u。", "Let dv be the exponential and u the trig."), aside: [`u=${T(t)},\\quad dv=${T(e)}\\,d${v}`], rule: "i.parts" }, { e: l2, title: tr("再分部一次：原積分回來了", "Again, and the original integral returns"), why: tr("選法要一樣（指數當 dv），不然會退回原點。", "Keep the same choice or you undo the first round."), aside: [`u=${T(o)},\\quad dv=${T(e)}\\,d${v}`], rule: "i.cyclic" }, { e: F, title: tr("移項解出來", "Solve for the integral"), why: tr("把右邊的原積分移到左邊、除以係數。", "Move it to the left and divide."), aside: [], rule: "i.cyclic" }], parts: F });
  }
  function ruleParts(S, g, v, d) {
    const fs = g.k === "*" ? g.a : [g]; const opts = [];
    const isLog = (f) => { const b = f.k === "^" && isInt(f.e) && f.e.n > 0n ? f.b : f; return b.k === "f" && ["ln", "asin", "acos", "atan", "asinh"].includes(b.f); };
    const L1 = fs.filter(isLog); if (L1.length === 1) opts.push(L1[0]);
    const P = fs.filter((f) => poly(f, v, 8)); const rest = fs.filter((f) => !poly(f, v, 8));
    if (P.length && rest.length === 1 && !L1.length) opts.push(mul(P));
    // x/(…)^n 配 x^k：x·[x/(x²+1)²]
    if (P.length && rest.length && !opts.length) { const p = poly(mul(P), v); if (p.length === 2 && is(p[0], 0)) opts.push(mul(P)); }
    for (const u of opts) {
      const dv = mul(fs.length === 1 ? [] : fs.filter((f) => !(u.k === "*" ? u.a : [u]).some((x) => x.key === f.key)));
      const kv = S.kid(dv, v, d + 1); if (!kv) continue;
      let V1 = kv.F;
      // ∫ ln(x+1)：V 取 x+1 比較好
      const du = diff(u, v);
      if (is(dv, 1) && u.k === "f" && u.f === "ln") { const p = lin(u.a, v); if (p && !is(p[0], 0)) V1 = add(V(v), div(p[0], p[1])); }
      if (u.k === "f" && u.f === "atan" && eq(dv, V(v)) && u.a.k === "s") V1 = mul(HALF, add(pow(V(v), TWO), ONE));
      let r; try { r = cancel(mul(V1, du), v); const x = expand(r); if (size(x) <= size(r)) r = x; } catch (e) { if (e instanceof C.Undefined) continue; throw e; }
      if (r.key === g.key) continue;
      const [c, rr] = split(r); const k = is(r, 0) ? null : S.kid(rr, v, d + 1); if (!k) continue;
      return proof(g, v, sub(mul(u, V1), mul(c, k.F)), "i.parts", tr("分部積分", "Integration by parts"), tr("兩種不同類的東西相乘：挑微了會變簡單的當 u，其他當 dv。", "A product of different types: let u be what simplifies when differentiated."), {
        aside: (([nu, nv]) => [`${nu}=${T(u)},\\quad d${nv}=${is(dv, 1) ? "" : `${T(dv)}\\,`}d${dT(v)}`, `d${nu}=${is(du, 1) ? "" : `${T(du)}\\,`}d${dT(v)},\\quad ${nv}=${T(V1)}`, `\\int ${nu}\\,d${nv}=${nu}${nv}-\\int ${nv}\\,d${nu}`])(v === "u" ? ["f", "g"] : ["u", "v"]), parts: sub(mul(u, V1), mul(c, I(rr, v))), kids: [k] });
    }
    return null;
  }
  // 三角代換
  function ruleTrigSub(S, g, v, d) {
    let q = null; walk(g, (n) => { if (!q && n.k === "^" && isN(n.e) && (n.e.d === 2n || (isInt(n.e) && n.e.n <= -2n)) && quadr(n.b, v)) q = n.b; });
    if (!q) return null;
    const [c0, b0, a0] = quadr(q, v); if (![c0, b0, a0].every((x) => !hasSym(x) || true)) return null;
    const h = div(b0, mul(TWO, a0)), k = sub(c0, div(pow(b0, TWO), mul(rat(4), a0)));
    if (is(k, 0)) return null;
    const pa = posC(a0), pk = posC(k); if (!pa && !pk) return null;
    const th = S.fresh("theta"), TH = V(th); const m = sqrt(pa === pk ? div(k, a0) : neg(div(k, a0)));
    const s = fn("sin", TH), c = fn("cos", TH), t = fn("tan", TH); const y0 = add(V(v), h);
    let y, dy, root, phi, S0, C0, T0; const r0 = sqrt(q), rk = sqrt(pk ? k : neg(k));
    if (!pa && pk) { y = mul(m, s); dy = mul(m, c); root = c; phi = fn("asin", div(y0, m)); S0 = div(y0, m); C0 = div(r0, rk); T0 = div(S0, C0); }
    else if (pa && pk) { y = mul(m, t); dy = mul(m, pow(c, rat(-2))); root = pow(c, NEG); phi = fn("atan", div(y0, m)); T0 = div(y0, m); C0 = div(rk, r0); S0 = mul(T0, C0); }
    else { y = mul(m, pow(c, NEG)); dy = mul(m, pow(c, NEG), t); root = t; phi = fn("acos", div(m, y0)); C0 = div(m, y0); T0 = div(r0, rk); S0 = mul(T0, C0); }
    const x = sub(y, h); const kk = pk ? k : neg(k);
    const only = !pk ? y0 : null;
    const g1 = map(g, (n) => (n.k === "^" && isN(n.e) && n.b.key === q.key ? mul(pow(sqrt(kk), mul(TWO, n.e)), pow(root, mul(TWO, n.e))) : n.key === q.key ? mul(kk, pow(root, TWO)) : n.k === "s" && n.v === v ? x : null));
    const h1 = mul(g1, dy);
    if (size(h1) > 40) return null;
    const kid = S.kid(h1, th, d, th); if (!kid) return null;
    const un = (e) => { // θ 的倍角拆開、換回 x
      let z = e;
      for (let i = 0; i < 4; i += 1) z = map(z, (n) => { if (n.k === "f" && (n.f === "sin" || n.f === "cos") && n.a.k === "*" && n.a.a.length === 2 && isInt(n.a.a[0]) && n.a.a[0].n % 2n === 0n && eq(n.a.a[1], TH)) { const half = mul(rat(n.a.a[0].n / 2n), TH); return n.f === "sin" ? mul(TWO, fn("sin", half), fn("cos", half)) : sub(ONE, mul(TWO, pow(fn("sin", half), TWO))); } return null; });
      return map(z, (n) => { if (n.k === "f" && eq(n.a, TH)) { if (n.f === "sin") return S0; if (n.f === "cos") return C0; if (n.f === "tan") return T0; } if (n.k === "s" && n.v === th) return phi; return null; });
    };
    const F = un(kid.F); if (hasSym(F, th)) return null;
    return proof(g, v, F, "i.trigsub", tr("三角代換", "Trigonometric substitution"), tr("根號裡（或分母）是平方加減常數：用三角恆等式把它變成一個平方。", "Square ± constant: a trig identity turns it into a perfect square."), { aside: [`${T(y0)}=${T(y)},\\quad d${dT(v)}=${T(dy)}\\,d\\theta`, `${T(q)}=${T(mul(kk, pow(root, TWO)))}`], parts: I(h1, th), kids: [kid], sub: { u: th, phi, only }, post: tr("畫直角三角形換回來", "Back-substitute with a right triangle") });
  }
  function ruleExpand(S, g, v, d) {
    if (g.k !== "*" && g.k !== "^") return null;
    const e = expand(g); if (e.key === g.key || e.k !== "+" || e.a.length > 12) return null;
    const k = S.kid(e, v, d); if (!k) return null;
    return proof(g, v, k.F, "i.algebra", tr("先乘開", "Expand first"), tr("乘開之後一項一項處理。", "Expand, then go term by term."), { parts: I(e, v), kids: [k] });
  }
  // 萬能代換 t = tan(x/2)
  function ruleWeier(S, g, v, d) {
    if (d > 6) return null;
    const pre = map(g, (n) => (n.k === "f" && n.f === "tan" ? div(fn("sin", n.a), fn("cos", n.a)) : null));
    const a = new Set(); let ok = true; walk(pre, (n) => { if (n.k === "f") { if (n.f !== "sin" && n.f !== "cos") ok = ok && !hasSym(n, v); else a.add(n.a.key); } });
    if (!ok || a.size !== 1) return null;
    let arg = null; walk(pre, (n) => { if (n.k === "f" && (n.f === "sin" || n.f === "cos")) arg = n.a; });
    const q = lin(arg, v); if (!q || !is(q[0], 0)) return null;
    const t = S.fresh("t"), U = V(t), u2 = pow(U, TWO), w = add(ONE, u2);
    const r = map(pre, (n) => (n.k === "f" && n.f === "sin" ? div(mul(TWO, U), w) : n.k === "f" && n.f === "cos" ? div(sub(ONE, u2), w) : null));
    if (hasSym(r, v)) return null;
    const h = cancel(mul(r, div(TWO, mul(q[1], w))), t);
    if (size(h) > 60) return null;
    const k = S.kid(h, t, d, t); if (!k) return null;
    const phi = fn("tan", mul(HALF, arg));
    return proof(g, v, substVar(k.F, t, phi), "i.weier", tr("萬能代換 t = tan(x/2)", "Half-angle tangent substitution"), tr("sin、cos 的有理式沒有更省力的路時，這招一定變成有理函數。", "Any rational expression in sin and cos becomes rational in t."), { aside: [`${t}=${T(phi)}`, "\\sin=\\frac{2t}{1+t^2},\\ \\cos=\\frac{1-t^2}{1+t^2}"], parts: I(h, t), kids: [k], sub: { u: t, phi }, post: tr("換回原來的變數", "Substitute back") });
  }
  // 分母是根號的和差：乘共軛
  function ruleConj(S, g, v, d) {
    if (d > 5) return null; const [n, m] = numden(g); const b = m.k === "^" && isInt(m.e) ? m.b : m; if (b.k !== "+" || b.a.length !== 2) return null;
    const rt = b.a.find((t) => (t.k === "*" ? t.a : [t]).some((y) => y.k === "^" && isN(y.e) && y.e.d === 2n && hasSym(y, v))); if (!rt) return null; const o = b.a.find((t) => t !== rt);
    const cj = sub(rt, o), p = expand(sub(expand(pow(rt, TWO)), expand(pow(o, TWO)))); if (is(p, 0)) return null; let rootLeft = false; walk(p, (y) => { if (y.k === "^" && isN(y.e) && y.e.d !== 1n && hasSym(y, v)) rootLeft = true; }); if (rootLeft) return null;
    const e = m.k === "^" ? m.e : ONE; const h = expand(mul(n, expand(pow(div(cj, p), e)))); if (h.key === g.key || size(h) > 60) return null; const k = S.kid(h, v, d); if (!k) return null;
    return proof(g, v, k.F, "i.algebra", tr("乘共軛", "Multiply by the conjugate"), tr("分母的根號用共軛消掉。", "Clear the root from the denominator."), { aside: [`\\times\\frac{${T(cj)}}{${T(cj)}}`], parts: I(h, v), kids: [k] });
  }
  // 雙曲函數 → 指數
  function ruleHyp(S, g, v, d) {
    let any = false; const h0 = map(g, (n) => { if (n.k === "f" && ["sinh", "cosh", "tanh"].includes(n.f) && hasSym(n, v)) { any = true; const p = pow(E, n.a), q = pow(E, neg(n.a)); const s = mul(HALF, sub(p, q)), c = mul(HALF, add(p, q)); return n.f === "sinh" ? s : n.f === "cosh" ? c : div(s, c); } return null; });
    if (!any || h0.key === g.key) return null; const k = S.kid(h0, v, d); return k ? proof(g, v, k.F, "i.algebra", tr("雙曲函數寫成指數", "Write hyperbolics as exponentials"), tr("sinh、cosh 都是 eˣ 的組合。", "sinh and cosh are built from eˣ."), { parts: I(h0, v), kids: [k] }) : null;
  }
  const XI = root.BuzzSolverInt || (typeof require === "function" ? require("./solver_int.js") : null);
  const X = XI.rules({ proof, gauss });
  const RULES = [ruleTable, X.expProd, X.rootTrig, X.xn, ruleConst, ruleSum, rulePowSub, ruleAlgebra, ruleUsub, ruleCyclic, ruleTrig, X.trigNeg, ruleRational, X.biquad, X.powFactor, ruleParts, ruleRoot, X.rootFrac, ruleConj, ruleExp, X.prodSum, ruleUsubLoose, ruleTrigSub, X.euler, X.angles, X.tanSub, X.ansatz, ruleExpand, ruleWeier, ruleHyp];

  // 兩個兄弟積分用了同一個換元字母但定義不同：後面那個改名
  function rename(p, a, b) { const s = (x) => (x && x.k ? map(x, (n) => (n.k === "s" && n.v === a ? V(b) : n.k === "I" && n.v === a ? I(s(n.g), b, n.lo, n.hi) : null)) : x); const st = (z) => z.replace(new RegExp(`(^|[^a-zA-Z\\\\])${a}(?![a-zA-Z])|d${a}(?![a-zA-Z])`, "g"), (m, q) => (m[0] === "d" ? `d${b}` : `${q || ""}${b}`)); return { ...p, g: s(p.g), v: p.v === a ? b : p.v, F: s(p.F), parts: s(p.parts), aside: p.aside.map(st), kids: p.kids.map((k) => k && rename(k, a, b)), chain: p.chain && p.chain.map((c) => ({ ...c, e: s(c.e), aside: c.aside.map(st) })), sub: p.sub && { u: p.sub.u === a ? b : p.sub.u, phi: s(p.sub.phi), only: s(p.sub.only) } }; }
  function renameTop(p, a, b) { const F = p.F, g = p.g, v = p.v; const q = rename(p, a, b); return { ...q, F, g, v }; }
  // 證明樹 → 一行一行。每行 { e, title, why, aside, rule }
  function emit(p, ctx, out, defs) {
    const say = (e, s) => out.push({ e: ctx(e), title: s.title, why: s.why, aside: s.aside || [], rule: s.rule });
    if (p.chain) { p.chain.forEach((c) => say(c.e, c)); return; }
    if (p.direct) { say(p.F, p.kids.length ? { title: p.rule === "i.sum" ? tr("一項一項積", "Term by term") : tr("套公式", "Use the table"), why: p.kids.length > 1 ? tr("每一項都有現成公式。", "Each term is in the table.") : p.kids[0].why, aside: p.kids.flatMap((k) => k.aside).slice(0, 2), rule: "i.table" } : p); return; }
    if (p.sub) { const clash = defs.find((d) => d.u === p.sub.u && d.phi.key !== p.sub.phi.key); if (clash) { const nv = ["u", "w", "s", "p", "q", "r", "z"].find((n) => !defs.some((d) => d.u === n) && n !== p.v && n !== p.sub.u) || `u${defs.length}`; p = renameTop(p, p.sub.u, nv); } defs.push(p.sub); }
    let body = p.parts;
    // 一項一項積：有現成公式的那幾項當場寫出來，不先抄一遍積分符號
    const late = p.rule === "i.sum" ? p.kids.filter((k) => !k.direct) : p.kids.filter(Boolean);
    if (p.rule === "i.sum") body = add(p.kids.map((k) => (k.direct ? k.F : I(k.g, k.v))));
    if (!p.quiet) say(body, p);
    late.forEach((k) => {
      const node = I(k.g, k.v); const b = body;
      emit(k, (e) => ctx(subst(b, node, e)), out, defs);
      body = subst(body, node, k.F);
    });
    if (p.post) say(p.F, { title: p.post, why: tr("答案要用題目的變數寫。", "Answer in the original variable."), aside: p.sub ? [`${dT(p.sub.u)}=${T(p.sub.phi)}`] : [], rule: "i.back" });
  }
  // 一行在 [x0, x1] 上的變化量（I 節點用高斯積分，換元的變數照定義換上下限）
  function delta(e, v, defs, x0, x1) {
    const envAt = (x) => { const env = { [v]: x }; defs.forEach((d) => { env[d.u] = ev(d.phi, env); }); return env; };
    const a = envAt(x0), b = envAt(x1);
    const at = (env, full) => ev(map2(e, (n) => (n.k === "I" && !n.lo ? (full ? quad((s) => ev(n.g, { ...b, [n.v]: s }), a[n.v], b[n.v]) : 0) : null)), env);
    return at(b, true) - at(a, false);
  }
  // I → 數值（用一個臨時符號帶進 ev）
  function map2(e, f) { const r = f(e); if (r !== null) return { k: "v", val: r }; if (e.a && Array.isArray(e.a)) return { ...e, a: e.a.map((t) => map2(t, f)) }; if (e.k === "^") return { ...e, b: map2(e.b, f), e: e.e }; return e; }
  const ev0 = ev; // ev 不認得 v 節點，包一層
  function evv(x, env) { if (x.k === "v") return x.val; if (x.k === "+") return x.a.reduce((s, t) => s + evv(t, env), 0); if (x.k === "*") return x.a.reduce((s, t) => s * evv(t, env), 1); return ev0(x, env); }
  function spans(g, v) {
    const out = [];
    for (const c of [0.31, 0.62, 1.23, 1.87, 2.71, 4.4, -0.33, -0.81, -1.64, -2.6, 0.12, 7.3, 11.1]) {
      const a = c, b = c + 0.21; let ok = true, mx = 0;
      for (let i = 0; i <= 24; i += 1) { const y = ev(g, { [v]: a + (b - a) * i / 24 }); if (!Number.isFinite(y) || Math.abs(y) > 1e6) { ok = false; break; } mx = Math.max(mx, Math.abs(y)); }
      if (ok) { const q1 = quad((x) => ev(g, { [v]: x }), a, b, 4), q2 = quad((x) => ev(g, { [v]: x }), a, b, 9); if (close(q1, q2, 1e-9) && mx > 1e-9) out.push([a, b, q2]); }
      if (out.length >= 5) break;
    }
    return out;
  }
  function deltaOK(e, v, defs, sp) {
    let n = 0;
    for (const [a, b, want] of sp) {
      const envAt = (x) => { const env = { [v]: x }; defs.forEach((d) => { env[d.u] = ev(d.phi, env); }); return env; };
      const A = envAt(a), B = envAt(b);
      if (defs.some((d) => d.only && ev(d.only, A) < 0)) continue;
      const at = (env, full) => evv(map2(e, (t) => (t.k === "I" && !t.lo ? (full ? quad((s) => ev(t.g, { ...B, [t.v]: s }), A[t.v], B[t.v]) : 0) : null)), env);
      const got = at(B, true) - at(A, false);
      if (!Number.isFinite(got)) continue;
      // 換元之後的區間可能橫跨好幾個數量級：段數加多結果就變 → 這一段不算
      const fine = evv(map2(e, (t) => (t.k === "I" && !t.lo ? quad((s) => ev(t.g, { ...B, [t.v]: s }), A[t.v], B[t.v], 30) : null)), B) - at(A, false);
      if (!close(got, fine, 1e-8)) continue;
      // 一點點擾動就大變 → 這一段的數值不可靠，不拿來判對錯
      if (Math.abs(got - want) > 1e-6 * Math.max(1e-3, Math.abs(want)) + 1e-9) { const w2 = { ...A }, b2 = { ...B }; defs.forEach((d) => { w2[d.u] *= 1 + 3e-14; b2[d.u] *= 1 - 3e-14; }); const g2 = evv(map2(e, (t) => (t.k === "I" && !t.lo ? quad((s) => ev(t.g, { ...B, [t.v]: s }), w2[t.v] === undefined ? a : w2[t.v], b2[t.v] === undefined ? b : b2[t.v]) : null)), b2) - evv(map2(e, (t) => (t.k === "I" && !t.lo ? 0 : null)), w2); if (!(Math.abs(g2 - got) < 1e-2 * Math.abs(got - want))) continue; }
      if (Math.abs(got - want) > 1e-6 * Math.max(1e-3, Math.abs(want)) + 1e-9) return false;
      n += 1;
    }
    return n ? true : null;
  }
  function antiderivative(g, v) {
    const S = new Search(v);
    let p = null;
    const g0 = tidyIntegrand(g, v);
    for (const x of [g, g0]) { p = S.go(x, v, 0); if (p) { if (x !== g) p = proof(g, v, p.F, "i.algebra", tr("先整理", "Tidy up first"), tr("先把被積函數化簡。", "Simplify the integrand."), { parts: I(x, v), kids: [p] }); break; } if (g0.key === g.key) break; }
    if (!p) return { none: true, nonel: nonElementary(g, v) };
    const raw = [], defs = []; emit(p, (e) => e, raw, defs);
    const sp = spans(g, v);
    const F = p.F; if (deltaOK(F, v, [], sp) !== true) return { none: true, bad: true };
    const Ft = [tidyF(F, v)].find((x) => deltaOK(x, v, [], sp) === true) || F;
    const lines = []; let last = T(I(g, v));
    raw.forEach((r) => { const s = T(r.e); if (s === last) return; last = s; lines.push({ tex: `=${s}`, raw: s, title: r.title, why: r.why, aside: r.aside, rule: r.rule, ok: deltaOK(r.e, v, defs, sp) }); });
    if (T(Ft) !== last) lines.push({ tex: `=${T(Ft)}`, raw: T(Ft), title: tr("整理", "Simplify"), why: tr("合併、化簡。", "Combine and simplify."), aside: [], rule: "i.tidy", ok: true });
    lines[lines.length - 1].tex += "+C";
    return { lines, F: Ft };
  }
  function tidyIntegrand(g, v) { try { const r = tidy(g, v); return r; } catch (_e) { return g; } }
  function tidyF(F, v) { // 丟掉常數、展開係數
    F = map(F, (n) => (n.k === "f" && n.f === "atan" && n.a.k === "f" && n.a.f === "tan" && lin(n.a.a, v) ? n.a.a : null)); // 差一個分段常數，導數一樣，而且連續
    const x = F.k === "+" ? add(F.a.filter((t) => hasSym(t, v))) : F;
    const y = expand(x); const z = y.k === "+" ? add(y.a.filter((t) => hasSym(t, v))) : y;
    const c = (t) => T(t).length;
    const cand = [x, z];
    return cand.reduce((a, b) => (c(b) < c(a) ? b : a));
  }

  // ═══ 極限 ═══
  const isInf = (a) => a.key === "oo" || a.key === mul(NEG, INF).key;
  const infSign = (a) => (a.key === "oo" ? 1 : -1);
  const near = (a, dir, k) => (isInf(a) ? infSign(a) * 10 ** (1 + k * 0.75) : ev(a, {}) + dir * 0.06 * 4 ** -k);
  function signNear(x, v, a, dir) { // a 附近的正負：穩定才算
    let s = 0; for (let k = 2; k < 7; k += 1) { const y = ev(x, { [v]: near(a, dir, k) }); const t = Math.sign(y); if (!t || !Number.isFinite(y) && Number.isNaN(y)) return 0; if (s && t !== s) return 0; s = t; } return s;
  }
  const FIN = (e) => ({ t: "fin", e }), INFV = (s) => ({ t: "inf", s }), IND = (form) => ({ t: "ind", form });
  let quiet = 0;
  // 裡面那一層是不定型時，安靜地把它算出來（外層才看得出是 0·∞ 還是別的）
  function deep(r, x, v, a, dir) { if (r.t !== "ind" || quiet > 2) return r; quiet += 1; try { const l = limit(x, v, a, dir); return l.val && l.ok !== false ? (isInf(l.val) ? INFV(infSign(l.val)) : FIN(l.val)) : r; } finally { quiet -= 1; } }
  // 上下限會動的定積分：兩端的極限一樣 → 0；一端衝到無窮 → 看被積函數有沒有往 0 掉
  function extI(x, v, a, dir) {
    if (!x.lo) return { t: "unk" };
    const A = hasSym(x.lo, v) ? ext(x.lo, v, a, dir) : FIN(x.lo), B = hasSym(x.hi, v) ? ext(x.hi, v, a, dir) : FIN(x.hi);
    if (hasSym(x.g, v) && isInf(a)) return { t: "unk" };
    if (A.t === "fin" && B.t === "fin" && !isInf(A.e) && !isInf(B.e)) {
      let g; try { g = hasSym(x.g, v) ? substVar(x.g, v, a) : x.g; } catch (e) { if (e instanceof C.Undefined) return { t: "unk" }; throw e; }
      if (is(g, 0)) return FIN(ZERO);
      const p = ev(A.e, {}), q = ev(B.e, {}); if (!Number.isFinite(p) || !Number.isFinite(q)) return { t: "unk" };
      if (zero(sub(A.e, B.e))) { const y = [-1, 1].map((s) => ev(g, { [x.v]: p + s * 1e-4 })); return Number.isFinite(ev(g, { [x.v]: p })) || y.every((z) => Number.isFinite(z) && Math.abs(z) < 30) ? FIN(ZERO) : { t: "unk" }; }
      const n = XI.numeric(g, x.v, A.e, B.e); if (!(n.err < 1e-6 * Math.max(1, Math.abs(n.v)))) return { t: "unk" };
      const e = ftcOf(g, x.v, A.e, B.e); return FIN(e && close(ev(e.val, {}), n.v, 1e-6) ? e.val : I(g, x.v, A.e, B.e));
    }
    if (A.t === "fin" && B.t === "inf" && !hasSym(x.g, v)) { const l = ext(x.g, x.v, infT(B.s), 0); if (l.t === "inf") return INFV(l.s * B.s); if (l.t === "fin" && !zero(l.e)) return INFV(Math.sign(ev(l.e, {})) * B.s); }
    return { t: "unk" };
  }
  function ext(x, v, a, dir) {
    if (!hasSym(x, v)) return FIN(x);
    if (x.k === "s") return isInf(a) ? INFV(infSign(a)) : FIN(a);
    if (x.k === "I") return extI(x, v, a, dir);
    if (C.hasPending(x)) { let unk = false; walk(x, (t) => { if (t.k === "I" && hasSym(t, v) && extI(t, v, a, dir).t === "unk") unk = true; }); if (unk) return { t: "unk" }; } // 看不出積分往哪走：不能當成有界
    if (x.k === "+") {
      if (isInf(a)) { const p = poly(x, v); if (p && p.length > 1) return ext(mul(p[p.length - 1], pow(sym(v), rat(p.length - 1))), v, a, dir); }
      const rs = x.a.map((t) => { const r = ext(t, v, a, dir); return r.t === "ind" ? deep(r, t, v, a, dir) : r; });
      if (rs.some((r) => r.t === "ind")) return rs.find((r) => r.t === "ind");
      if (rs.some((r) => r.t === "dne")) return { t: "dne" };
      if (rs.filter((r) => r.t === "sides").length > 1) return IND("∞−∞");
      if (rs.some((r) => r.t === "sides")) return rs.some((r) => r.t === "inf") ? IND("∞−∞") : rs.find((r) => r.t === "sides");
      const inf = rs.filter((r) => r.t === "inf");
      if (inf.length) return inf.every((r) => r.s === inf[0].s) ? inf[0] : IND("∞−∞");
      if (rs.filter((r) => r.t === "bdd").length > 1) return { t: "unk" };
      if (rs.some((r) => r.t === "unk")) return { t: "unk" };
      if (rs.some((r) => r.t === "bdd")) return { t: "bdd" };
      return FIN(add(rs.map((r) => r.e)));
    }
    if (x.k === "*") {
      const ds = x.a.map((t) => ((t.k === "^" && hasSym(t.e, v) && hasSym(t.b, v)) || t.k === "+" ? deep(ext(t, v, a, dir), t, v, a, dir) : ext(t, v, a, dir)));
      if (ds.every((r) => r.t === "fin" || r.t === "inf") && !(ds.some((r) => r.t === "inf") && ds.some((r) => r.t === "fin" && zero(r.e)))) return ds.some((r) => r.t === "inf") ? INFV(ds.reduce((s, r) => s * (r.t === "inf" ? r.s : Math.sign(ev(r.e, {}))), 1)) : FIN(mul(ds.map((r) => r.e)));
      const [n, d] = numden(x);
      if (hasSym(d, v) && d.k !== "n") {
        const N = ext(n, v, a, dir), M = ext(d, v, a, dir);
        if (N.t === "ind" || M.t === "ind") return N.t === "ind" ? N : M;
        const zN = N.t === "fin" && zero(N.e), zM = M.t === "fin" && zero(M.e);
        if (zN && zM) return IND("0/0");
        if (N.t === "inf" && M.t === "inf") return IND("∞/∞");
        if (zM) { if (N.t === "bdd") return { t: "dne" }; return poleSign(x, v, a, dir); }
        if (M.t === "inf") return N.t === "dne" ? N : FIN(ZERO);
        if (N.t === "inf") return M.t === "fin" ? INFV(N.s * Math.sign(ev(M.e, {}))) : { t: "dne" };
        if (N.t === "fin" && M.t === "fin") return FIN(div(N.e, M.e));
        return N.t === "bdd" && M.t === "fin" ? { t: "bdd" } : { t: "dne" };
      }
      const rs = ds;
      if (rs.some((r) => r.t === "ind")) return rs.find((r) => r.t === "ind");
      if (rs.some((r) => r.t === "sides")) return rs.some((r) => r.t === "fin" && zero(r.e)) ? IND("0·∞") : { t: "dne" };
      const z = rs.some((r) => r.t === "fin" && zero(r.e));
      const inf = rs.filter((r) => r.t === "inf");
      if (z && inf.length) return IND("0·∞");
      if (rs.some((r) => r.t === "dne")) return { t: "dne" };
      if (z) return FIN(ZERO);
      if (rs.some((r) => r.t === "unk") || rs.filter((r) => r.t === "bdd").length > 1) return { t: "unk" };
      if (rs.some((r) => r.t === "bdd")) return inf.length ? { t: "unk" } : { t: "bdd" };
      if (inf.length) return INFV(rs.reduce((s, r) => s * (r.t === "inf" ? r.s : Math.sign(ev(r.e, {}))), 1));
      return FIN(mul(rs.map((r) => r.e)));
    }
    if (x.k === "^") {
      if (!hasSym(x.e, v)) {
        const B = deep(ext(x.b, v, a, dir), x.b, v, a, dir); const e = ev(x.e, {});
        if (B.t === "fin") { if (zero(B.e) && e < 0) return poleSign(x, v, a, dir); if (ev(B.e, {}) < 0 && isN(x.e) && x.e.d % 2n === 0n) return { t: "dne" }; return FIN(pow(B.e, x.e)); }
        if (B.t === "inf") { if (e < 0) return FIN(ZERO); return B.s > 0 ? INFV(1) : isInt(x.e) ? INFV(x.e.n % 2n === 0n ? 1 : -1) : isN(x.e) && x.e.d % 2n === 1n ? INFV(x.e.n % 2n === 0n ? 1 : -1) : { t: "dne" }; }
          if (B.t === "sides") { if (isInt(x.e) && x.e.n % 2n === 0n) return INFV(1); return e < 0 ? FIN(ZERO) : { t: "unk" }; }
        return B.t === "bdd" ? (is(x.e, 2) ? B : { t: "unk" }) : B;
      }
      const B = deep(ext(x.b, v, a, dir), x.b, v, a, dir), X = deep(ext(x.e, v, a, dir), x.e, v, a, dir);
      if (X.t === "sides" && B.t === "fin" && close(ev(B.e, {}), 1, 1e-12)) return IND("1^∞");
      if (B.t === "ind" || X.t === "ind") return B.t === "ind" ? B : X;
      if (B.t === "fin" && X.t === "fin") { if (zero(B.e)) return zero(X.e) ? IND("0^0") : ev(X.e, {}) > 0 ? FIN(ZERO) : INFV(1); return FIN(pow(B.e, X.e)); }
      if (B.t === "fin" && X.t === "inf") { const b = ev(B.e, {}); if (close(b, 1, 1e-12)) return IND("1^∞"); if (b < 0) return { t: "dne" }; return (b > 1) === (X.s > 0) ? INFV(1) : FIN(ZERO); }
      if (B.t === "inf" && X.t === "fin") { if (zero(X.e)) return IND("∞^0"); return ev(X.e, {}) > 0 ? INFV(1) : FIN(ZERO); }
      if (B.t === "inf" && X.t === "inf") return X.s > 0 ? INFV(1) : FIN(ZERO);
      return X.t === "bdd" && B.t === "fin" ? { t: "bdd" } : { t: "dne" };
    }
    if (x.k === "f") {
      const A = deep(ext(x.a, v, a, dir), x.a, v, a, dir);
      if (A.t === "unk") return A;
      if (A.t === "sides") return x.f === "sin" || x.f === "cos" ? { t: "bdd" } : x.f === "abs" ? INFV(1) : { t: "dne" };
      if (A.t === "ind" || A.t === "dne") return A;
      if (A.t === "inf") {
        if (x.f === "sin" || x.f === "cos") return { t: "bdd" };
        if (x.f === "atan") return FIN(mul(rat(A.s, 2), PI));
        if (x.f === "tanh") return FIN(rat(A.s));
        if (x.f === "ln") return A.s > 0 ? INFV(1) : { t: "dne" };
        if (x.f === "abs" || x.f === "cosh") return INFV(1);
        if (x.f === "sinh" || x.f === "asinh") return INFV(A.s);
        return { t: "dne" };
      }
      if (A.t === "bdd") return ["sin", "cos", "atan", "abs", "tanh"].includes(x.f) ? A : { t: "dne" };
      if (x.f === "ln" && zero(A.e)) return INFV(-1);
      if (x.f === "ln" && ev(A.e, {}) < 0) return { t: "dne" };
      try { return FIN(fn(x.f, A.e)); } catch (e) { if (e instanceof C.Undefined) return x.f === "tan" ? poleSign(x, v, a, dir) : { t: "dne" }; throw e; }
    }
    return { t: "dne" };
  }
  const zero = (e) => is(e, 0) || Math.abs(ev(e, {})) < 1e-13;
  function poleSign(x, v, a, dir) {
    if (dir) { const s = signNear(x, v, a, dir); return s ? INFV(s) : { t: "dne" }; }
    const l = signNear(x, v, a, -1), r = signNear(x, v, a, 1);
    if (isInf(a)) { const s = signNear(x, v, a, 0); return s ? INFV(s) : { t: "dne" }; }
    return l && l === r ? INFV(l) : { t: "sides", l, r };
  }
  const infT = (s) => (s > 0 ? INF : neg(INF));
  const EQUIV = (f, v) => { // a = 0 的等價無窮小；回 [等價式, 說明] 或 null
    const small = (u) => { const p = poly(u, v, 6); return p && is(p[0], 0) && p.filter((c) => !is(c, 0)).length === 1 ? u : null; };
    if (f.k === "f" && ["sin", "tan", "asin", "atan", "sinh"].includes(f.f) && small(f.a)) return f.a;
    if (f.k === "f" && f.f === "ln" && f.a.k === "+" && is(f.a.a[0], 1)) { const u = sub(f.a, ONE); if (small(u)) return u; }
    if (f.k === "+" && f.a.length === 2) {
      const n = f.a.find(isN), t = f.a.find((x) => !isN(x)); if (!n) return null; const [c, r] = split(t);
      if (!is(add(n, c), 0)) return null;
      if (r.k === "f" && r.f === "cos" && small(r.a)) return mul(n, HALF, pow(r.a, TWO));
      if (r.k === "^" && eq(r.b, E) && small(r.e)) return mul(c, r.e);
    }
    return null;
  };
  function lead(x, v, a, maxN) { // 在 a 的泰勒第一個非零項 [次數, 係數]
    let f = x; for (let n = 0; n <= maxN; n += 1) { let c; try { c = substVar(f, v, a); } catch (e) { if (e instanceof C.Undefined) return null; throw e; } const y = ev(c, {}); if (!Number.isFinite(y)) return null; if (!zero(c)) return [n, div(c, rat(fact(n))), x]; if (size(f) > 260) return null; f = diff(f, v); try { const t = expand(f); if (size(t) < size(f)) f = t; } catch (_e) { /* 維持 */ } } return null;
  }
  // 冪級數（Laurent）：{ o: 最低次, c: 係數 }，在 a 展開到 N 項
  const SN = 12;
  function ser(x, v, a) {
    const norm = (o, c) => { let i = 0; while (i < c.length && zero(c[i])) i += 1; return i === c.length ? { o: o + c.length, c: [] } : { o: o + i, c: c.slice(i) }; };
    if (!hasSym(x, v)) return is(x, 0) ? { o: SN, c: [] } : { o: 0, c: [x].concat(Array(SN - 1).fill(ZERO)) };
    if (x.k === "s") return is(a, 0) ? { o: 1, c: [ONE].concat(Array(SN - 1).fill(ZERO)) } : { o: 0, c: [a, ONE].concat(Array(SN - 2).fill(ZERO)) };
    const plus = (p, q) => { const o = Math.min(p.o, q.o), end = Math.min(p.o + p.c.length, q.o + q.c.length); const c = []; for (let i = o; i < end; i += 1) c.push(add(p.c[i - p.o] || ZERO, q.c[i - q.o] || ZERO)); return c.length ? norm(o, c.map(expand)) : { o: end, c: [] }; };
    const times = (p, q) => { const n = Math.min(p.c.length, q.c.length); const c = []; for (let i = 0; i < n; i += 1) { const t = []; for (let j = 0; j <= i; j += 1) if (!is(p.c[j], 0) && !is(q.c[i - j], 0)) t.push(mul(p.c[j], q.c[i - j])); c.push(expand(add(t))); } return { o: p.o + q.o, c }; };
    if (x.k === "+") return x.a.map((t) => ser(t, v, a)).reduce(plus);
    if (x.k === "*") return x.a.map((t) => ser(t, v, a)).reduce(times);
    // f(c0 + w)：f 在 c0 的泰勒係數代 w（w 的最低次 ≥ 1）
    const compose = (f, c0, w) => { const t = []; let g = f; for (let k = 0; k < SN; k += 1) { t.push(div(substVar(g, "z_", c0), rat(fact(k)))); if (k < SN - 1) { g = diff(g, "z_"); if (size(g) > 160) { try { g = expand(g); } catch (_e) { /* 維持 */ } } if (size(g) > 600) throw new C.Undefined("太大"); } } let acc = { o: 0, c: [t[SN - 1]].concat(Array(SN - 1).fill(ZERO)) }; for (let k = SN - 2; k >= 0; k -= 1) { acc = times(full(acc), full(w)); acc = plus({ o: 0, c: Array(acc.o).fill(ZERO).concat(acc.c).slice(0, SN) }, { o: 0, c: [t[k]].concat(Array(SN - 1).fill(ZERO)) }); } return acc; };
    const full = (p) => (p.o >= 0 && p.c.length + p.o <= SN + p.o ? p : p);
    if (x.k === "^") {
      if (eq(x.b, E)) { const s = ser(x.e, v, a); if (s.o < 0) throw new C.Undefined("極點"); const c0 = s.o === 0 ? s.c[0] : ZERO; const w = s.o === 0 ? norm(1, s.c.slice(1)) : s; if (!w.c.length) return { o: 0, c: [pow(E, c0)].concat(Array(SN - 1).fill(ZERO)) }; const r = compose(pow(E, V("z_")), ZERO, w); return { o: r.o, c: r.c.map((q) => mul(pow(E, c0), q)) }; }
      if (hasSym(x.e, v)) return ser(mk_exp(x), v, a);
      const s = ser(x.b, v, a); if (!s.c.length || !isN(x.e)) throw new C.Undefined("展不開"); const oo = num(x.e) * s.o; if (!Number.isInteger(oo)) throw new C.Undefined("分數次");
      const c0 = s.c[0]; const w = norm(1, s.c.slice(1).map((q) => div(q, c0))); const lead0 = pow(c0, x.e); if (!w.c.length) return { o: oo, c: [lead0].concat(Array(Math.max(0, s.c.length - 1)).fill(ZERO)) };
      const r = compose(pow(add(ONE, V("z_")), x.e), ZERO, w); return { o: oo + r.o, c: r.c.slice(0, s.c.length).map((q) => expand(mul(lead0, q))) };
    }
    if (x.k === "f") {
      const s = ser(x.a, v, a); if (s.o < 0) throw new C.Undefined("極點"); const c0 = s.o === 0 ? s.c[0] : ZERO; const w = s.o === 0 ? norm(1, s.c.slice(1)) : s; if (x.f === "abs" || (x.f === "ln" && zero(c0))) throw new C.Undefined("展不開"); if (!w.c.length) return { o: 0, c: [fn(x.f, c0)].concat(Array(SN - 1).fill(ZERO)) };
      const r = x.f === "tan" ? times(ser(fn("sin", x.a), v, a), ser(pow(mk_cos(x.a), NEG), v, a)) : compose(fn(x.f, V("z_")), c0, w); return r;
    }
    throw new C.Undefined("展不開");
  }
  const mk_exp = (x) => pow(E, mul(x.e, fn("ln", x.b)));
  const mk_cos = (u) => fn("cos", u);
  function leadS(x, v, a) { try { const s = ser(x, v, a); if (!s.c.length) return null; const c = s.c[0]; if (!Number.isFinite(ev(c, {}))) return null; return [s.o, c]; } catch (e) { if (e instanceof C.Undefined || e instanceof RangeError) return null; throw e; } }
  const fact = (n) => { let r = 1n; for (let i = 2n; i <= BigInt(n); i += 1n) r *= i; return r; };
  let limitEnd = 0;
  function limit(g, v, a, dir) {
    if (!limitEnd) { limitEnd = Date.now() + 2500; try { return limit0(g, v, a, dir); } finally { limitEnd = 0; } }
    return Date.now() > limitEnd ? { none: true } : limit0(g, v, a, dir);
  }
  function limit0(g, v, a, dir) {
    // 絕對值的裡面在 a 變號：左右分開做
    const absN = []; walk(g, (n) => { if (n.k === "f" && n.f === "abs" && hasSym(n.a, v)) { const r = ext(n.a, v, a, dir); if (r.t === "fin" && zero(r.e) || isInf(a)) absN.push(n); } });
    if (absN.length) {
      const one = (d) => { let h = g; for (const n of absN) { const s = signNear(n.a, v, a, d); if (!s) return null; h = subst(h, n, s > 0 ? n.a : neg(n.a)); } const r = limit(h, v, a, d); if (r.none) return null; return { h, r }; };
      const head = (o, d) => [{ tex: `${T(L(g, v, a, d))}=${T(L(o.h, v, a, d))}`, raw: `abs${d}`, title: d ? (d > 0 ? tr("從右邊看", "From the right") : tr("從左邊看", "From the left")) : tr("拆絕對值", "Resolve the absolute value"), why: tr("先看絕對值裡面是正是負，把絕對值拆掉。", "Check the sign inside, then drop the bars."), aside: [], rule: "l.direct", ok: null }].concat(o.r.lines || []);
      if (isInf(a) || dir) { const o = one(isInf(a) ? 0 : dir); return o ? { ...o.r, lines: head(o, isInf(a) ? 0 : dir) } : { none: true }; }
      const lft = one(-1), rgt = one(1); if (!lft || !rgt) return { none: true };
      const lines = head(lft, -1).concat(head(rgt, 1));
      if (lft.r.val && rgt.r.val && eq(lft.r.val, rgt.r.val)) return { val: lft.r.val, ok: lft.r.ok && rgt.r.ok, lines };
      return { dne: true, why: tr("左右兩邊趨勢不同", "The two sides disagree"), dneTex: lft.r.val && rgt.r.val ? `${T(lft.r.val)}\\ne ${T(rgt.r.val)}` : "", lines };
    }
    const raw = []; let budget = 26;
    const say = (e, s) => raw.push({ e, ...s });
    const R = (t, o = {}) => ({ val: t, ...o });
    // ctx：外面包的式子（例如 e^{…}）；回傳 { val: 節點或 ±oo 節點, dne }
    function go(x, ctx, depth) {
      budget -= 1; if (budget < 0 || Date.now() > limitEnd || depth > 12 || size(x) > 220) return null;
      let r = ext(x, v, a, dir);
      // 外層連續、裡面是不定型：那一步要寫出來，不要一句「直接代入」帶過
      if (r.t === "fin" || r.t === "inf") { const q0 = quiet; quiet = 9; let s; try { s = ext(x, v, a, dir); } finally { quiet = q0; } if (s.t === "ind" && (x.k === "f" || x.k === "^")) r = s; else if (s.t === "ind" && quiet === 0) { const c = cancel(x, v); if (c.key === x.key && x.k === "*") r = s; } }
      const lim = (e) => ctx(L(e, v, a, dir));
      if (r.t === "fin") { const e = r.e; say(ctx(e), { title: raw.length && raw[raw.length - 1].rule !== "l.direct" ? tr("代進去", "Substitute") : tr("直接代入", "Direct substitution"), why: tr("這裡連續（或趨勢已經確定），直接代。", "Continuous here, so plug in."), rule: "l.direct", aside: [] }); return R(e); }
      if (r.t === "inf") { say(ctx(infT(r.s)), { title: tr("看趨勢", "Read the trend"), why: tr("分母趨近 0 或主導項衝到無窮。", "A vanishing denominator or a dominating term."), rule: "l.direct", aside: [] }); return R(infT(r.s)); }
      if (r.t === "sides") { const n = (s) => (s > 0 ? "+\\infty" : s < 0 ? "-\\infty" : "?"); return { dne: true, why: tr("左右兩邊趨勢不同", "The two sides disagree"), tex: `\\lim_{${v}\\to ${T(a)}^{-}}=${n(r.l)},\\quad \\lim_{${v}\\to ${T(a)}^{+}}=${n(r.r)}` }; }
      if (r.t === "dne" || r.t === "bdd" || r.t === "unk") {
        if (r.t === "bdd" && !/^[nkm]$/.test(v)) return { dne: true, osc: true, why: tr("一直來回振盪，不會靠近任何一個數", "It keeps oscillating"), tex: "" };
        return null;
      }
      const form = r.form.replace("∞/∞", "\\tfrac{\\infty}{\\infty}").replace("0/0", "\\tfrac{0}{0}").replace("0·∞", "0\\cdot\\infty").replace("∞−∞", "\\infty-\\infty").replace("1^∞", "1^{\\infty}").replace("∞^0", "\\infty^{0}");
      const tag = [`\\text{${tr("不定型", "Form")}：}${form}`.replace("：", zh() ? "：" : ": ")];
      const next = (e, s, c2 = ctx) => { const mark = raw.length; say(c2(L(e, v, a, dir)), { aside: tag.concat(s.aside || []), title: s.title, why: s.why, rule: s.rule }); const q = go(e, c2, depth + 1); if (!q) raw.length = mark; return q; };
      let q;
      // f^g
      const pw = x.k === "^" && hasSym(x.e, v) && hasSym(x.b, v) ? x : null;
      if (pw) {
        const inner = mul(pw.e, fn("ln", pw.b)); const c2 = (e) => ctx(e.key === "oo" ? INF : e.key === neg(INF).key ? ZERO : pow(E, e));
        q = next(inner, { title: tr("取 ln，寫成 e 的次方", "Rewrite as e to a power"), why: tr("底和指數都在動：f^g = e^{g ln f}，先算指數的極限。", "f^g = e^{g ln f}, so find the limit of the exponent."), rule: "l.exp" }, c2);
        if (!q) return null; if (q.dne) return q;
        return R(q.val.key === "oo" ? INF : q.val.key === neg(INF).key ? ZERO : pow(E, q.val));
      }
      if (x.k === "*") { // 常數倍、或裡面有 f^g 因子
        const c = x.a.filter((t) => !hasSym(t, v)); if (c.length) { const rest = mul(x.a.filter((t) => hasSym(t, v))); q = go(rest, (e) => ctx(isInf(e) ? infT(infSign(e) * Math.sign(ev(mul(c), {}))) : mul(...c, e)), depth); if (!q || q.dne) return q; return R(isInf(q.val) ? infT(infSign(q.val) * Math.sign(ev(mul(c), {}))) : mul(...c, q.val)); }
      }
      // 外面是連續函數：先算裡面的極限
      if ((x.k === "f" && x.f !== "abs") || (x.k === "^" && !hasSym(x.e, v)) || (x.k === "^" && !hasSym(x.b, v))) {
        const inner = x.k === "f" ? x.a : x.k === "^" && !hasSym(x.e, v) ? x.b : x.e;
        const wrap = (e) => { const w = x.k === "f" ? ext(fn(x.f, V(v)), v, e, 0) : ext(x.k === "^" && !hasSym(x.e, v) ? pow(V(v), x.e) : pow(x.b, V(v)), v, e, 0); return isInf(e) ? (w.t === "fin" ? w.e : w.t === "inf" ? infT(w.s) : null) : x.k === "f" ? fn(x.f, e) : !hasSym(x.e, v) ? pow(e, x.e) : pow(x.b, e); };
        const c2 = (e) => { const z = e.k === "L" ? (x.k === "f" ? fn(x.f, e) : !hasSym(x.e, v) ? pow(e, x.e) : pow(x.b, e)) : wrap(e); return z ? ctx(z) : ctx(x); };
        const mark = raw.length; say(c2(L(inner, v, a, dir)), { title: tr("先算裡面的極限", "Limit of the inside first"), why: tr("外層是連續函數，極限可以搬進去。", "The outside is continuous, so the limit moves in."), rule: "l.direct", aside: tag });
        q = go(inner, c2, depth + 1); if (q && q.val) { const z = wrap(q.val); if (z) return R(z); } raw.length = mark; return null;
      }
      const [n, m] = numden(x);
      const pN = poly(n, v), pM = poly(m, v);
      if (pN && pM && hasSym(m, v)) {
        if (isInf(a)) {
          const k = pM.length - 1; const s = (p) => add(p.map((c, i) => mul(c, pow(V(v), rat(i - k)))));
          q = next(div(s(pN), s(pM)), { title: tr("上下同除最高次", "Divide by the top power"), why: tr("除以分母的最高次，其他項都趨近 0。", "Divide through by the denominator's top power."), rule: "l.inf" }); if (q) return q;
        } else if (r.form === "0/0") {
          const c = cancel(x, v); if (c.key !== x.key) { q = next(c, { title: tr("約掉公因式", "Cancel the common factor"), why: tr("分子分母代進去都是 0，代表有公因式。", "Both vanish, so they share a factor."), rule: "l.factor" }); if (q) return q; }
        }
      }
      if (r.form === "∞−∞" && x.k === "+") {
        const lg = x.a.filter((t) => { const z = split(t)[1]; return z.k === "f" && z.f === "ln" && hasSym(z, v) && ext(z, v, a, dir).t === "inf"; });
        if (lg.length > 1) { const k0 = split(lg[0])[0]; const arg = mul(...lg.map((t) => pow(split(t)[1].a, div(split(t)[0], k0)))); const rest = add(x.a.filter((t) => !lg.includes(t))); const A = limit(arg, v, a, dir); if (A.val && !isInf(A.val) && ev(A.val, {}) > 0) { const g2 = add(mul(k0, fn("ln", arg)), rest); say(lim(g2), { title: tr("把 ln 合併", "Combine the logs"), why: tr("兩個 ln 都衝到無窮，合成一個 ln 再看。", "Both logs blow up; merge them into one."), rule: "l.algebra", aside: tag }); const rl = is(rest, 0) ? { val: ZERO } : limit(rest, v, a, dir); if (rl.val && !isInf(rl.val)) { const z = add(mul(k0, fn("ln", A.val)), rl.val); say(ctx(z), { title: tr("代進去", "Substitute"), why: tr("裡面的極限是有限正數。", "The inside tends to a positive number."), rule: "l.direct", aside: [] }); return R(z); } } }
      }
      if (r.form === "∞−∞" && m.k !== "n" && hasSym(m, v)) { q = next(div(expand(n), m), { title: tr("通分", "Common denominator"), why: tr("兩個無窮相減看不出結果，先合成一個分式。", "Combine into one fraction."), rule: "l.algebra" }); if (q) return q; }
      // 共軛
      const conj = (s) => { if (s.k !== "+" || s.a.length !== 2) { if (s.k === "+" && s.a.length > 2) { const w = s.a.filter((t) => rootIn(t)); if (w.length === 1) return [w[0], add(s.a.filter((t) => t !== w[0]))]; } return null; } return s.a.some(rootIn) ? s.a : null; };
      const rootIn = (t) => hasSym(t, v) && (t.k === "^" ? isN(t.e) && t.e.d === 2n : t.k === "*" && t.a.some((y) => y.k === "^" && isN(y.e) && y.e.d === 2n && hasSym(y.b, v)));
      for (const [which, part] of [["n", n], ["m", m]]) {
        if (raw.some((z) => z.rule === "l.conj")) break;
        const fs = part.k === "*" ? part.a : [part]; const f = fs.find((y) => conj(y)); if (!f) continue;
        const pw2 = conj(f); const rt = pw2.find(rootIn); const ot = pw2.find((y) => y !== rt); const [p, w] = split(rt)[0].n < 0n ? [ot, rt] : [rt, ot]; const cj = sub(p, w); if (zeroAt(cj, v, a)) continue;
        const prodv = expand(sub(expand(pow(p, TWO)), expand(pow(w, TWO)))); const others = mul(fs.filter((y) => y !== f));
        let h = which === "n" ? div(mul(prodv, others), mul(m, cj)) : div(mul(n, cj), mul(prodv, others));
        // 有理部分約分
        try { const top = which === "n" ? div(mul(prodv, others), m) : div(n, mul(prodv, others)); const t2 = cancel(top, v); h = which === "n" ? div(t2, cj) : mul(t2, cj); } catch (_e) { /* 維持 */ }
        q = next(h, { title: tr("乘共軛", "Multiply by the conjugate"), why: tr("根號相減：乘上「相加」的那個，根號就消掉了。", "Multiply by the conjugate to clear the root."), rule: "l.conj", aside: [`\\times\\frac{${T(cj)}}{${T(cj)}}`] }); if (q) return q;
      }
      if (isInf(a) && (r.form === "∞/∞" || r.form === "∞−∞") && hasRoot(x, v)) { q = infRoot(x, n, m, next); if (q) return q; }
      if (is(a, 0) && hasSym(m, v)) {
        const rep = (part) => { let hit = false; const fs = part.k === "*" ? part.a : [part]; const out = fs.map((f) => { const b = f.k === "^" && isInt(f.e) && f.e.n > 0n ? f.b : f; const e = EQUIV(b, v); if (!e) return f; hit = true; aside.push(`${T(b)}\\sim ${T(e)}`); return b === f ? e : pow(e, f.e); }); return [mul(out), hit]; };
        const aside = []; const [n2, h1] = rep(n), [m2, h2] = rep(m);
        if (h1 || h2) { const h = cancel(div(n2, m2), v); q = next(h, { title: tr("等價無窮小", "Equivalent infinitesimals"), why: tr("在乘除裡，趨近 0 的因子可以換成等價的簡單式（加減裡不行）。", "In products and quotients, replace small factors by simpler equivalents (never inside sums)."), rule: "l.equiv", aside }); if (q) return q; }
      }
      // 有界 × 0
      // 泰勒：階數 3 以上比連做羅必達清楚
      if (!isInf(a) && (r.form === "0/0")) {
        const A = leadS(n, v, a), B = A && leadS(m, v, a);
        if (A && B && (Math.min(A[0], B[0]) >= 3 || n.k === "+" && n.a.some((t) => t.k === "^" && hasSym(t.e, v) && hasSym(t.b, v) || t.k === "^" && eq(t.b, E) && numden(t.e)[1].k !== "n" && hasSym(numden(t.e)[1], v)))) {
          const w = is(a, 0) ? V(v) : sub(V(v), a); const term = (z) => mul(z[1], pow(w, rat(z[0])));
          const h = div(term(A), term(B));
          q = next(h, { title: tr("泰勒展開，看第一個非零項", "Taylor: keep the leading terms"), why: tr("前幾階全部抵消了，比連做好幾次羅必達快。", "Low orders cancel; compare leading terms."), rule: "l.taylor", aside: [[n, A], [m, B]].filter(([y, z]) => T(y) !== T(term(z))).map(([y, z]) => `${T(y)}=${T(term(z))}+\\cdots`) }); if (q) return q;
        }
      }
      if (isInf(a) && !isInf0(x)) {
        const t0 = v === "t" ? "s" : "t"; const sg = infSign(a); const h = substVar(x, v, div(rat(sg), V(t0))); const A = leadS(h, t0, ZERO);
        if (A && (n.k === "+" || m.k === "+" || r.form === "∞−∞" || x.k === "*") && depth < 3 && !x.a.every((y) => y.k !== "f" && y.k !== "+" || poly(y, v))) {
          const lt = mul(A[1], pow(V(t0), rat(A[0]))); const val0 = A[0] > 0 ? ZERO : A[0] === 0 ? A[1] : INFV(1);
          say(ctx(L(h, t0, ZERO, 1)), { title: tr("令 t = 1/x", "Let t = 1/x"), why: tr("把無窮遠搬到 0，才好展開。", "Move infinity to 0 so we can expand."), rule: "l.taylor", aside: tag.concat([`${v}=\\frac{${sg}}{${t0}}`]) });
          const z = val0.t ? infT(Math.sign(ev(A[1], {}))) : val0;
          say(ctx(L(lt, t0, ZERO, 1)), { title: tr("泰勒展開，看第一個非零項", "Taylor: keep the leading term"), why: tr("低階全部抵消，剩下的第一項決定極限。", "Low orders cancel; the first surviving term decides."), rule: "l.taylor", aside: [] });
          say(ctx(z), { title: tr("代進去", "Substitute"), why: tr("讓 t → 0。", "Let t → 0."), rule: "l.direct", aside: [] });
          return R(z);
        }
      }
      if (isInf(a) && r.form === "∞/∞" && (n.k === "+" || m.k === "+") && special(x)) {
        const ms = m.k === "+" ? m.a : [m]; const at = (t) => { const w = infSign(a) * 60; return Math.abs(ev(t, { [v]: w })); };
        const fast = ms.filter((t) => Number.isFinite(at(t))).reduce((p, t) => (at(t) > at(p) ? t : p), ms.find((t) => Number.isFinite(at(t))) || ms[0]); const tt = split(fast)[1]; const dv = (s) => add((s.k === "+" ? s.a : [s]).map((t) => powMerge(div(t, tt)))); const h = div(dv(n), dv(m));
        if (h.key !== x.key) { q = next(h, { title: tr("上下同除最大的那一項", "Divide by the dominant term"), why: tr("誰跑得最快就除以誰，其他項都趨近 0。", "Divide by the fastest-growing term; the rest vanish."), rule: "l.inf", aside: [`\\div ${T(tt)}`] }); if (q) return q; }
      }
      if (r.form === "0·∞" && x.k === "*") {
        const lg = x.a.find((t) => t.k === "+" && t.a.length === 2 && t.a.every((y) => { const z = split(y); return z[1].k === "f" && z[1].f === "ln"; }) && is(add(split(t.a[0])[0], split(t.a[1])[0]), 0));
        if (lg) { const p = lg.a.find((y) => split(y)[0].n > 0n), w = lg.a.find((y) => y !== p); const h = mul(x.a.map((t) => (t === lg ? mul(split(p)[0], fn("ln", div(split(p)[1].a, split(w)[1].a))) : t))); q = next(h, { title: tr("把 ln 合併", "Combine the logs"), why: "ln a − ln b = ln(a/b)", rule: "l.algebra" }); if (q) return q; }
      }
      let N = n, M = m;
      if (r.form === "0·∞" || r.form === "∞−∞") {
        if (x.k === "*" && r.form === "0·∞") {
          const z = x.a.filter((t) => { const y = ext(t, v, a, dir); return y.t === "fin" && zero(y.e); }); const o = x.a.filter((t) => !z.includes(t));
          const logs = o.some((t) => hasLn(t)); const top = logs ? mul(o) : mul(z); const bot = logs ? mul(z) : mul(o);
          N = top; M = pow(bot, NEG);
          if (!logs && o.some((t) => t.k === "f")) { N = mul(z); }
          const h = C.mk2(ONE, mul(N, pow(M, NEG)));
          say(lim(h), { texOver: `\\lim_{${v}\\to ${T(a)}${dir > 0 ? "^{+}" : dir < 0 ? "^{-}" : ""}}\\frac{${T(N)}}{${T(M)}}`, title: tr("改寫成分式", "Rewrite as a quotient"), why: tr("0·∞ 先變成 0/0 或 ∞/∞，才用得了羅必達。", "Turn 0·∞ into 0/0 or ∞/∞ first."), rule: "l.algebra", aside: tag });
        } else return null;
      } else if (!hasSym(m, v)) return null;
      // 羅必達
      const dN = diff(N, v), dM = diff(M, v); if (is(dM, 0)) return null;
      let h; try { h = cancel(div(dN, dM), v); const t2 = tidy(div(dN, dM), v); if (size(t2) < size(h)) h = t2; } catch (e) { if (!(e instanceof C.Undefined)) throw e; h = div(dN, dM); }
      const lh = next(h, { title: tr("羅必達", "L'Hôpital's rule"), why: tr("0/0 或 ∞/∞：上下各自微分（不是商法則）。", "0/0 or ∞/∞: differentiate top and bottom separately."), rule: "l.lhopital", aside: [`(${T(N)})'=${T(dN)},\\quad (${T(M)})'=${T(dM)}`] });
      return lh && lh.osc ? null : lh; // 微完振盪不代表原來的極限不存在
    }
    const special = (x) => { let o = false; walk(x, (t) => { if (t.k === "^" && !hasSym(t.b, v) && hasSym(t.e, v)) o = true; if (t.k === "f" && (t.f === "sin" || t.f === "cos")) o = true; }); return o; };
    // 2^n·3^(−n) → (2/3)^n
    const powMerge = (t) => { if (t.k !== "*") return t; const es = t.a.filter((y) => y.k === "^" && isN(y.b) && y.b.n > 0n && lin(y.e, v)); if (es.length < 2) return t; let base = ONE; const rest = t.a.filter((y) => !es.includes(y)); es.forEach((y) => { const p = lin(y.e, v); if (!isInt(p[1])) { rest.push(y); return; } base = mul(base, pow(y.b, p[1])); rest.push(pow(y.b, p[0])); }); return mul(...rest, pow(base, V(v))); };
    const isInf0 = (x) => !x.a || x.k === "f";
    const osc = (x) => { let o = false; walk(x, (t) => { if (t.k === "f" && (t.f === "sin" || t.f === "cos") && ext(t.a, v, a, dir || 1).t === "inf") o = true; }); return o && x.k === "f"; };
    const hasLn = (t) => { let o = false; walk(t, (y) => { if (y.k === "f" && ["ln", "atan", "asin", "acos"].includes(y.f)) o = true; }); return o; };
    const zeroAt = (e, w, p) => { const r = ext(e, w, p, dir); return r.t === "fin" && zero(r.e); };
    const hasRoot = (x, w) => { let o = false; walk(x, (t) => { if (t.k === "^" && isN(t.e) && t.e.d === 2n && poly(t.b, w)) o = true; }); return o; };
    // 根號裡提最高次（x→±∞）
    function infRoot(x, n, m, next) {
      const s = infSign(a); const X = V(v); let top = 0;
      const pullDeg = (t) => { if (!hasSym(t, v)) return 0; if (t.k === "s") return 1; if (t.k === "+") return Math.max(...t.a.map(pullDeg)); if (t.k === "*") return t.a.reduce((z, y) => z + pullDeg(y), 0); if (t.k === "^" && isN(t.e)) return pullDeg(t.b) * num(t.e); return 0; };
      const pm = m.k === "+" || m.k === "s" || m.k === "^" || m.k === "*" ? m : null; if (!pm) return null;
      const term = (t, k) => map(t, (y) => { if (y.k === "^" && isN(y.e) && y.e.d === 2n) { const p = poly(y.b, v); if (p) { const dg = p.length - 1; return mul(pow(s > 0 ? X : neg(X), rat(BigInt(dg) * y.e.n, y.e.d)), pow(add(p.map((c, i) => mul(c, pow(X, rat(i - dg))))), y.e)); } } return null; });
      top = pullDeg(m); if (!Number.isInteger(top) || !top) return null;
      const dv = (t) => { const z = expand(term(t)); return add((z.k === "+" ? z.a : [z]).map((w) => mul(w, pow(X, rat(-top))))); };
      const h = div(dv(n), dv(m)); if (h.key === x.key) return null;
      return next(h, { title: tr("上下同除最高次", "Divide by the top power"), why: tr("根號裡也要提出來；x→−∞ 時 √(x²) = −x。", "Pull it out of the root too; for x→−∞, √(x²) = −x."), rule: "l.inf" });
    }
    let top = squeeze() || go(g, (e) => e, 0);
    if (!top && !dir && !isInf(a)) {
      const l = limit(g, v, a, -1), r = limit(g, v, a, 1);
      if (l.val && r.val) {
        const head = (d, o) => [{ tex: T(L(g, v, a, d)), raw: `side${d}`, title: d > 0 ? tr("從右邊看", "From the right") : tr("從左邊看", "From the left"), why: tr("兩邊的趨勢可能不一樣，分開算。", "The two sides may differ, so do them separately."), aside: [], rule: "l.direct", ok: null }].concat(o.lines);
        const lines = head(-1, l).concat(head(1, r));
        if (eq(l.val, r.val)) return { val: l.val, ok: l.ok && r.ok, lines };
        return { dne: true, why: tr("左右兩邊趨勢不同", "The two sides disagree"), dneTex: `${T(l.val)}\\ne ${T(r.val)}`, lines };
      }
    }
    function squeeze() { // 有界 × 趨近 0
      if (g.k !== "*") return null;
      const b = g.a.filter((t) => { const r = hasSym(t, v) ? bounded(t) : false; return r; }); if (!b.length) return null;
      const rest = mul(g.a.filter((t) => !b.includes(t))); const r = ext(rest, v, a, dir); if (r.t !== "fin" || !zero(r.e)) return null;
      say(ZERO, { title: tr("夾擠定理", "Squeeze theorem"), why: tr("有界的東西乘上趨近 0 的東西，被夾到 0。", "Bounded times something going to 0."), rule: "l.squeeze", aside: [`-\\left|${T(rest)}\\right|\\le ${T(g)}\\le\\left|${T(rest)}\\right|`] });
      return R(ZERO);
    }
    function bounded(t) { const b = t.k === "^" && isInt(t.e) && t.e.n > 0n ? t.b : t; return b.k === "f" && (b.f === "sin" || b.f === "cos") && ["inf", "sides"].includes(ext(b.a, v, a, dir || 0).t); }
    if (!top) return { none: true };
    if (top.dne) return { dne: true, why: top.why, dneTex: top.tex, lines: finish(raw, null) };
    const okAll = numLim(g, v, a, dir, top.val);
    if (okAll === false) return { none: true, bad: true };
    const lines = finish(raw, okAll); if (okAll !== true && C.hasPending(g) && !lines.some((l) => l.ok === true)) return { none: true, bad: true };
    return { val: top.val, ok: okAll, lines };
    function finish(list, ok) { let last = T(L(g, v, a, dir)); const out = []; list.forEach((r) => { const s0 = T(r.e); const s = r.texOver && !C.hasPending(g) && T(L(g, v, a, dir)) === s0 ? r.texOver : s0; if (s === last) return; last = s; out.push({ tex: `=${s}`, raw: s, title: r.title, why: r.why, aside: r.aside || [], rule: r.rule, ok: r.e.k === "L" ? numLim(r.e.g, r.e.v, r.e.to, r.e.dir, null, top.val && C.hasPending(r.e) ? top.val : null) : ok }); }); return out; }
  }
  // 數值逼近：want 給了就比；回 true／false／null（驗不動）
  function numLim(g, v, a, dir, want, want2) {
    const w = want || want2; if (!w) return null;
    const sides = isInf(a) ? [0] : dir ? [dir] : [1, -1]; const res = sides.map((s) => side(g, v, a, s, w));
    if (want && res.some((r) => r === false)) return false;
    return res.every((r) => r === true) ? true : res.some((r) => r === false) && !want ? null : res.some((r) => r === true) ? true : null;
  }
  function side(g, v, a, s, w) {
    const f = (x) => ev(g, { [v]: x });
    const xs = isInf(a) ? Array.from({ length: 12 }, (_, i) => infSign(a) * 4 * 2 ** i) : Array.from({ length: 10 }, (_, i) => ev(a, {}) + s * 0.2 * 2 ** -i);
    const ys = xs.map(f);
    if (isInf(w)) { const fin = ys.filter((y) => !Number.isNaN(y)); if (fin.length < 5) return null; const t = fin.slice(-5); const sg = infSign(w); if (t.some((y) => Math.sign(y) !== sg)) return false; return t.every((y, i) => !i || Math.abs(y) >= Math.abs(t[i - 1]) * 0.999) ? true : null; }
    const W = ev(w, {}); if (!Number.isFinite(W)) return null;
    const er = ys.map((y) => Math.abs(y - W)); const good = er.filter(Number.isFinite); if (good.length < 4) return null;
    const sc = Math.max(1, Math.abs(W));
    if (Math.min(...good.slice(-5)) < 2e-5 * sc) return true;
    // Neville（步長減半）
    const T0 = ys.filter(Number.isFinite).slice(0, 8); let row = T0.slice(); let prev = NaN;
    for (let j = 1; j < T0.length; j += 1) { row = row.slice(1).map((y, i) => y + (y - row[i]) / (2 ** j - 1)); const z = row[row.length - 1]; if (Math.abs(z - W) < 1e-4 * sc && Math.abs(prev - z) < 1e-3 * sc) return true; prev = z; }
    const tail = good.slice(-6); if (tail.every((e, i) => !i || e < tail[i - 1] * 1.0001) && tail[tail.length - 1] < tail[0] * 0.93) return tail[tail.length - 1] < 0.35 * sc ? true : null;
    return ys[ys.length - 1] !== 0 && tail[tail.length - 1] > 0.05 * sc && Math.abs(ys[ys.length - 1] - ys[ys.length - 2]) < 1e-3 * sc ? false : null;
  }

  // ═══ 定積分 ═══
  function definite(g, v, lo, hi) {
    const ab = []; walk(g, (n) => { if (n.k === "f" && n.f === "abs" && hasSym(n.a, v)) ab.push(n); });
    if (ab.length && !isInf(lo) && !isInf(hi) && ev(lo, {}) < ev(hi, {})) return splitAbs(g, v, lo, hi, ab);
    return definite1(g, v, lo, hi);
  }
  function splitAbs(g, v, lo, hi, ab) {
    const A = ev(lo, {}), B = ev(hi, {}); const cut = new Map(); let exact = true;
    ab.forEach((n) => { if (n.a.k === "f" && ["sin", "cos", "tan"].includes(n.a.f) && lin(n.a.a, v)) { const p = lin(n.a.a, v); for (let k = -40; k <= 40; k += 1) { const x = div(sub(mul(add(rat(k), n.a.f === "cos" ? HALF : ZERO), PI), p[0]), p[1]); const y = ev(x, {}); if (y > A + 1e-9 && y < B - 1e-9) cut.set(x.key, x); } } else { const r = roots(n.a, v); if (!r.exact) exact = false; else r.list.forEach((x) => { const y = ev(x, {}); if (y > A + 1e-9 && y < B - 1e-9) cut.set(x.key, x); }); } });
    const pts = [lo, ...[...cut.values()].sort((x, y) => ev(x, {}) - ev(y, {})), hi]; if (!exact || pts.length > 14) return { none: true, numeric: null };
    const lines = []; const vals = []; for (let i = 0; i + 1 < pts.length; i += 1) { const m = (ev(pts[i], {}) + ev(pts[i + 1], {})) / 2; let h = g; ab.forEach((n) => { h = subst(h, n, ev(n.a, { [v]: m }) >= 0 ? n.a : neg(n.a)); }); const r = definite1(h, v, pts[i], pts[i + 1]); if (r.none || r.diverges) return r.diverges ? r : { none: true, numeric: null }; vals.push(r.val); lines.push({ tex: `${T(I(h, v, pts[i], pts[i + 1]))}=${T(r.val)}`, raw: `abs${i}`, title: tr("在變號的地方切開", "Split where the sign changes"), why: tr("每一段上絕對值裡面的正負固定，就能拆掉。", "On each piece the sign inside is fixed."), aside: r.F ? [`F=${T(r.F)}`] : [], rule: "i.ftc", ok: r.ok ? true : null }); }
    const val = expand(add(vals)); let q = 0; for (let i = 0; i + 1 < pts.length; i += 1) q += tanhSinh((x) => ev(g, { [v]: x }), ev(pts[i], {}), ev(pts[i + 1], {})).v; if (!close(q, ev(val, {}), 1e-6)) return { none: true, numeric: q };
    lines.push({ tex: `=${T(val)}`, raw: T(val), title: tr("加起來", "Add up"), why: "", aside: [], rule: "i.ftc", ok: true }); return { lines, F: null, val, numeric: q, ok: true };
  }
  function definite1(g, v, lo, hi) {
    const A = isInf(lo) ? infSign(lo) * Infinity : ev(lo, {}), B = isInf(hi) ? infSign(hi) * Infinity : ev(hi, {});
    const flip = A > B; const f = (x) => ev(g, { [v]: x });
    // 中間的奇點：分母多項式的有理根
    const cuts = [];
    const den = numden(g)[1];
    (den.k === "*" ? den.a : [den]).forEach((d0) => { const d1 = d0.k === "^" ? d0.b : d0; const p = poly(d1, v); if (ratPoly(p) && p.length > 1) { try { factor(p).fs.forEach(([x]) => { if (x.length === 2) { const r = neg(x[0]); const y = num(r); if (y > Math.min(A, B) + 1e-12 && y < Math.max(A, B) - 1e-12) cuts.push(r); } }); } catch (_e) { /* 無 */ } } });
    const an = antiderivative(g, v);
    let nv = null; if (!cuts.length) { const q = flip ? tanhSinh(f, Math.min(A, B), Math.max(A, B)) : XI.numeric(g, v, lo, hi); if (q.err < 1e-6 * Math.max(1, Math.abs(q.v))) nv = flip ? -q.v : q.v; }
    if (!flip && !cuts.length && (an.none || an.lines.length > 9)) { const s = SP.solve(g, v, lo, hi, 0, nv); if (s) return { lines: s.lines.map((l, i) => ({ ...l, ok: i === s.lines.length - 1 ? true : l.ok })), val: s.val, numeric: nv === null ? ev(s.val, {}) : nv, ok: true, F: null }; }
    if (an.none) { const k = king(g, v, lo, hi, nv); return k || { none: true, nonel: an.nonel, numeric: nv }; }
    const r0 = ftc(); if (r0.none && !cuts.length && !flip) { const s = SP.solve(g, v, lo, hi, 0, nv); if (s) return { lines: s.lines.map((l, i) => ({ ...l, ok: i === s.lines.length - 1 ? true : l.ok })), val: s.val, numeric: nv === null ? ev(s.val, {}) : nv, ok: true, F: null }; }
    if ((r0.none || an.lines.length > 8) && !cuts.length) { const k = king(g, v, lo, hi, nv); if (k) return k; }
    return r0;
    function ftc() {
    const F0 = an.F;
    // 反導函數裡有 tan：積分區間跨過 tan 的極點時反導函數會跳，從那裡切開（被積函數本身沒問題）
    const jumps = []; if (!isInf(lo) && !isInf(hi)) walk(F0, (n) => { if (n.k === "f" && n.f === "tan" && lin(n.a, v)) { const p = lin(n.a, v); for (let k = -12; k <= 12; k += 1) { const x = div(sub(mul(add(rat(k), HALF), PI), p[0]), p[1]); const y = ev(x, {}); if (y > Math.min(A, B) + 1e-9 && y < Math.max(A, B) - 1e-9 && !jumps.some((j) => j.key === x.key)) jumps.push(x); } } });
    const pts = [lo, ...cuts.concat(jumps).sort((p, q) => (ev(p, {}) - ev(q, {})) * (flip ? -1 : 1)), hi]; const lines = an.lines.slice(); let sum = []; let diverges = null;
    lines.unshift({ tex: T(I(g, v)), raw: "anti", title: tr("先找反導函數", "Find an antiderivative first"), why: tr("定積分＝反導函數在兩端的差。", "A definite integral is a difference of antiderivative values."), aside: [], rule: "i.ftc", ok: null });
    const F = an.F; const val = (p, side) => {
      if (!isInf(p)) { let e = null; try { e = substVar(F, v, p); } catch (_e) { e = null; } if (e && Number.isFinite(ev(e, {}))) { const c = ev(F, { [v]: ev(p, {}) + side * 1e-9 }); if (close(c, ev(e, {}), 1e-3)) return { e }; } }
      const l = limit(F, v, p, isInf(p) ? 0 : side); if (l.none || l.dne) return l.dne ? { dne: true } : null; return { e: l.val, lim: true };
    };
    const asides = [];
    for (let i = 0; i + 1 < pts.length; i += 1) {
      const up = val(pts[i + 1], flip ? 1 : -1), dn = val(pts[i], flip ? -1 : 1); if (!up || !dn) return { none: true, numeric: nv };
      const U = up.dne ? null : up.e, W = dn.dne ? null : dn.e;
      if (!U || !W || isInf(U) || isInf(W)) { diverges = { U, W, a: pts[i], b: pts[i + 1] }; break; }
      asides.push(`F(${T(pts[i + 1])})=${T(U)},\\quad F(${T(pts[i])})=${T(W)}`);
      sum.push(U, neg(W));
    }
    const ft = `\\Big[${T(F)}\\Big]_{${T(lo)}}^{${T(hi)}}`;
    const imp = isInf(lo) || isInf(hi) || cuts.length || !Number.isFinite(f(A)) || !Number.isFinite(f(B));
    lines.push({ tex: `\\int_{${T(lo)}}^{${T(hi)}}=${ft}`, raw: ft, title: imp ? tr("瑕積分：端點用極限", "Improper: use limits at the ends") : tr("微積分基本定理", "Fundamental theorem of calculus"), why: tr("反導函數上限的值減下限的值。", "Antiderivative at the top minus at the bottom."), aside: asides, rule: imp ? "i.improper" : "i.ftc", ok: null });
    if (diverges && nv !== null) return { none: true, numeric: nv }; // 數值上收斂得好好的：反導函數那邊的極限有問題，不能說發散
    if (diverges) { const e = [diverges.U, diverges.W].find((z) => z && isInf(z)); lines.push({ tex: `\\text{${tr("發散", "Diverges")}}`, raw: "div", title: tr("發散", "Diverges"), why: cuts.length ? tr("中間有一點函數爆掉，而且那一段積不出有限值。", "There is a singularity inside, and that piece is infinite.") : tr("這一端的極限不是有限值。", "The limit at an end is not finite."), aside: e ? [`F\\to ${T(e)}`] : [], rule: "i.improper", ok: null }); return { lines, diverges: true, F }; }
    let R = add(sum); try { const e = expand(R); if (T(e).length < T(R).length) R = e; } catch (_e) { /* 維持 */ }
    const want = ev(R, {});
    if (nv === null && !cuts.length) { let s = 0, ok = Number.isFinite(A) && Number.isFinite(B); if (ok) { for (let i = 0; i < 6; i += 1) { const q = tanhSinh(f, A + (B - A) * i / 6, A + (B - A) * (i + 1) / 6); if (!(q.err < 1e-5 * Math.max(1, Math.abs(q.v)))) ok = false; s += q.v; } } else { const q = tanhSinh(f, Math.min(A, B), Math.max(A, B)); s = flip ? -q.v : q.v; ok = q.err < 1e-3 * Math.max(1, Math.abs(q.v)); } if (!ok) return { none: true, numeric: null }; if (!close(s, want, 1e-3)) return { none: true, numeric: null, bad: true }; nv = want; }
    if (nv !== null && !close(nv, want, 2e-6)) return { none: true, numeric: nv, bad: true };
    if (nv === null && cuts.length) { let s = 0, ok = true; for (let i = 0; i + 1 < pts.length; i += 1) { const q = tanhSinh(f, ev(pts[i], {}), ev(pts[i + 1], {})); if (q.err > 1e-5) ok = false; s += q.v; } if (ok && close(s, want, 1e-4)) nv = s; }
    lines.push({ tex: `=${T(R)}`, raw: T(R), title: tr("算出數值", "Evaluate"), why: tr("代進去、整理。", "Plug in and simplify."), aside: [], rule: "i.ftc", ok: nv !== null ? true : null });
    return { lines, F, val: R, numeric: nv !== null ? nv : want, ok: nv !== null };
    }
  }
  // x → a + b − x 對稱（King's property）：兩個加起來變簡單
  function king(g, v, lo, hi, nv) {
    if (nv === null || isInf(lo) || isInf(hi)) return null;
    const s = add(lo, hi); const shift = (e) => map(e, (n) => {
      if (n.k !== "f" || !["sin", "cos", "tan"].includes(n.f)) return null;
      const a = expand(shift(n.a)); const p = a.k === "+" ? a.a.find((t) => { const z = split(t); return eq(z[1], PI); }) : null; if (!p) return fn(n.f, a);
      const c = split(p)[0]; const u = sub(a, p); const neg1 = C.negative(u); const w = neg1 ? neg(u) : u; const q = ((c.n * 2n / c.d) % 4n + 4n) % 4n; if ((c.n * 2n) % c.d !== 0n) return fn(n.f, a);
      const S = () => (neg1 ? neg(fn("sin", w)) : fn("sin", w)), K = () => fn("cos", w); const sn = [S(), K(), neg(S()), neg(K())][Number(q)], cs = [K(), neg(S()), neg(K()), S()][Number(q)];
      return n.f === "sin" ? sn : n.f === "cos" ? cs : div(sn, cs);
    });
    let g2; try { g2 = shift(substVar(g, v, sub(s, V(v)))); } catch (_e) { return null; }
    let h = add(g, g2); try { const [n, d] = numden(h); h = cancel(div(pythag(expand(n)), d), v); const en = numden(h); const e1 = expand(en[0]), e2 = expand(en[1]); if (eq(e1, e2)) h = ONE; } catch (_e) { /* 維持 */ }
    const fh = fold(add(g, g2), g, v); if (fh && size(fh) <= size(h)) h = fh;
    if (size(h) >= size(g) + 4 || eq(g2, g)) return null;
    let r = definite0(h, v, lo, hi); if (!r) { const s = h.key !== g.key && SP.solve(h, v, lo, hi, 2, null); if (s) r = { val: s.val, val2: ev(s.val, {}), F: null, why: s.lines[0] }; } if (!r || !close(r.val2 / 2, nv, 1e-6)) return null;
    const R = expand(mul(HALF, r.val)); const it = T(I(g, v, lo, hi));
    return { F: null, val: R, numeric: nv, ok: true, lines: [
      { tex: `${it}=${T(I(g2, v, lo, hi))}`, raw: "king1", title: tr("對稱：x 換成 a + b − x", "Symmetry: replace x by a + b − x"), why: tr("直接積很難，但上下限翻過來，積分值不變。", "Hard directly, but flipping the interval leaves the value unchanged."), aside: [`${v}\\to ${T(sub(s, V(v)))}`], rule: "i.king", ok: true },
      { tex: `2I=${T(I(h, v, lo, hi))}`, raw: "king2", title: tr("兩條相加", "Add the two"), why: tr("相加之後難的部分抵消了。", "The hard part cancels."), aside: [], rule: "i.king", ok: true },
      { tex: `2I=${T(r.val)}`, raw: "king3", title: tr("積出來", "Integrate"), why: tr("剩下的用反導函數。", "The rest is elementary."), aside: r.F ? [`F=${T(r.F)}`] : [r.why.tex], rule: "i.ftc", ok: true },
      { tex: `I=${T(R)}`, raw: "king4", title: tr("除以 2", "Halve it"), why: "", aside: [], rule: "i.ftc", ok: true }] };
  }
  function definite0(h, v, lo, hi) { const a = antiderivative(h, v); if (a.none) return null; let z; try { z = expand(sub(substVar(a.F, v, hi), substVar(a.F, v, lo))); } catch (_e) { return null; } return { val: z, val2: ev(z, {}), F: a.F }; }

  // 折起來的和：數值上等於「常數 × 某個簡單因子」就換成它
  function fold(h, g, v) {
    const tests = [ONE]; const fs = (g.k === "*" ? g.a : [g]); for (let m = 1; m < (1 << Math.min(fs.length, 4)); m += 1) tests.push(mul(fs.filter((_, i) => m & (1 << i))));
    tests.sort((a, b) => size(a) - size(b));
    const CS = [[ONE, 1], [PI, Math.PI], [fn("ln", TWO), Math.LN2], [sqrt(TWO), Math.SQRT2]];
    for (const t of tests) { let k = null, n = 0, ok = true; for (const p of [0.21, 0.37, 0.52, 0.64, 0.71, 1.3, 2.2]) { const a = ev(h, { [v]: p }), b = ev(t, { [v]: p }); if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(b) < 1e-9) continue; if (k === null) k = a / b; else if (!close(a / b, k, 1e-9)) { ok = false; break; } n += 1; } if (!ok || n < 4 || Math.abs(k) < 1e-12) continue; for (const [c, y] of CS) { const r = XI.ratOf(k / y, 24); if (r) return mul(r, c, t); } }
    try { const [n, d] = numden(h); const z = cancel(div(pythag(expand(n)), d), v); if (size(z) < size(g)) return z; } catch (_e) { /* 無 */ }
    return null;
  }
  const absC = (x) => (ev(x, {}) < 0 ? neg(x) : x);
  function ftcOf(g, v, lo, hi) { const a = antiderivative(g, v); if (a.none) return null; const end = (p, s) => { if (!isInf(p)) { try { const e = substVar(a.F, v, p); const y = ev(e, {}); if (Number.isFinite(y) && close(y, ev(a.F, { [v]: ev(p, {}) + s * 1e-9 }), 1e-3)) return e; } catch (_e) { /* 用極限 */ } } const l = limit(a.F, v, p, isInf(p) ? 0 : s); return l.val && !isInf(l.val) ? l.val : null; }; const t = end(hi, -1), b = end(lo, 1); if (!t || !b) return null; let val = sub(t, b); try { const e = expand(val); if (T(e).length <= T(val).length) val = e; } catch (_e) { /* 維持 */ } const q = XI.numeric(g, v, lo, hi); if (!(q.err < 1e-6 * Math.max(1, Math.abs(q.v))) || !close(q.v, ev(val, {}), 1e-5)) return null;
    return { val, lines: [{ tex: `\\Big[${T(a.F)}\\Big]_{${T(lo)}}^{${T(hi)}}=${T(val)}`, raw: `ftc${T(a.F)}`, title: tr("反導函數代上下限", "Antiderivative at the ends"), why: tr("這一塊直接積得出來。", "This piece integrates directly."), aside: [], rule: "i.ftc", ok: true }] }; }
  const SP = XI.special({ absC, fold, ftc: ftcOf, lim: (g, v, a, d) => { const l = limit(g, v, a, d); return l.val && !isInf(l.val) ? l.val : null; }, kingOr: (g, v, lo, hi) => { const q = XI.numeric(g, v, lo, hi); if (!(q.err < 1e-6)) return null; return king(g, v, lo, hi, q.v); } });

  // ═══ 泰勒、切線、曲線 ═══
  function taylor(f, v, a, n) {
    const rows = [], cs = []; let g = f; const w = is(a, 0) ? V(v) : sub(V(v), a);
    for (let i = 0; i <= n; i += 1) {
      const c = substVar(g, v, a); if (!Number.isFinite(ev(c, {}))) return null;
      cs.push(div(c, rat(fact(i))));
      const nm = i < 4 ? `f${"'".repeat(i)}` : `f^{(${i})}`;
      rows.push({ tex: `${nm}(${v})=${T(g)},\\quad ${nm}(${T(a)})=${T(c)}`, raw: `${i}${T(g)}`, title: i ? tr(`第 ${i} 階`, `Order ${i}`) : tr("第 0 階：函數值", "Order 0: the value"), why: i ? tr("再微一次，代入中心點。", "Differentiate again and plug in the center.") : tr("先代入中心點。", "Plug in the center."), aside: [`a_{${i}}=\\frac{${nm}(${T(a)})}{${i}!}=${T(cs[i])}`], rule: "s.taylor", ok: i ? checkDeriv(rows.g, g, v) : null });
      rows.g = g; if (i < n) { g = tidy(diff(g, v), v); if (size(g) > 500) return null; }
    }
    const P = add(cs.map((c, i) => mul(c, pow(w, rat(i)))));
    const asc = cs.map((c, i) => [c, i]).filter(([c]) => !is(c, 0)).map(([c, i], k) => { const t = mul(c, pow(w, rat(i))); const s = T(C.negative(t) && k ? neg(t) : t); return (k ? (C.negative(t) ? "-" : "+") : "") + s; }).join("") || "0";
    // 數值核對：f − P 在中心附近縮小得跟 h^{n+1} 一樣快
    const x0 = ev(a, {}); const er = (h) => Math.abs(ev(f, { [v]: x0 + h }) - ev(P, { [v]: x0 + h }));
    const ok = er(0.1) < 1e-9 || er(0.05) / er(0.1) < 2 ** -n * 0.9;
    rows.push({ tex: `P_{${n}}(${v})=${asc}`, raw: asc, title: tr("組起來", "Assemble"), why: tr("係數 = 導數 ÷ 階乘。", "Coefficient = derivative ÷ factorial."), aside: [], rule: "s.taylor", ok });
    return { lines: rows.slice(), P, tex: asc };
  }
  function tangent(f, v, a) {
    const d = derivative(f, v, 1); if (!d) return null;
    const y0 = substVar(f, v, a), m = substVar(d.F, v, a); if (![y0, m].every((z) => Number.isFinite(ev(z, {})))) return null;
    const ok = close(C.derivAt((x) => ev(f, { [v]: x }), ev(a, {})), ev(m, {}), 1e-5); const ln0 = add(mul(m, sub(V(v), a)), y0); const l = expand(ln0);
    return { lines: d.lines.concat([{ tex: `f(${T(a)})=${T(y0)},\\quad f'(${T(a)})=${T(m)}`, raw: "pt", title: tr("代入切點", "Plug in the point"), why: tr("導數在這一點的值就是切線斜率。", "The derivative there is the slope."), aside: [], rule: "d.tangent", ok }, { tex: `y=${T(l)}`, raw: "line", title: tr("點斜式", "Point–slope form"), why: "y − f(a) = f′(a)(x − a)", aside: [`y-${T(y0)}=${T(m)}\\left(${v}-${T(a)}\\right)`], rule: "d.tangent", ok }]), line: l, F: d.F };
  }
  // 零點：分子多項式的精確根（一次、二次），不行就數值找
  function roots(x, v) {
    const n = numden(x)[0]; const out = []; let exact = true;
    for (const f of n.k === "*" ? n.a : [n]) {
      const b = f.k === "^" ? f.b : f; if (!hasSym(b, v) || (b.k === "^" && !hasSym(b.b, v))) continue;
      if (f.k === "^" && !hasSym(f.b, v)) continue;
      const p = poly(b, v);
      if (ratPoly(p) && p.length > 1) { for (const [q] of factor(p).fs) { if (q.length === 2) out.push(neg(q[0])); else if (q.length === 3) { const dd = sub(mul(q[1], q[1]), mul(rat(4), q[0])); if (dd.n >= 0n) { out.push(div(sub(neg(q[1]), sqrt(dd)), TWO), div(add(neg(q[1]), sqrt(dd)), TWO)); } } else exact = false; } } else if (b.k === "f" && b.f === "ln") { const p2 = poly(sub(b.a, ONE), v); if (ratPoly(p2) && p2.length === 2) out.push(div(neg(p2[0]), p2[1])); else exact = false; } else exact = false;
    }
    if (exact) return { list: uniq(out), exact: true };
    const g = (t) => ev(x, { [v]: t }); const r = [];
    for (let i = -1000; i < 1000; i += 1) { const a = i / 100 + 0.00137, b = a + 0.01; let l = a, h = b; const fl = g(l), fh = g(h); if (!(fl * fh < 0)) continue; for (let k = 0; k < 60; k += 1) { const m = (l + h) / 2; if (g(m) * g(l) <= 0) h = m; else l = m; } if (Math.abs(g(l)) < 1e-6) r.push(l); }
    return { list: r, exact: false };
  }
  const uniq = (l) => { const s = new Map(); l.forEach((x) => s.set(x.key, x)); return [...s.values()].sort((a, b) => ev(a, {}) - ev(b, {})); };
  function curve(f, v) {
    const d1 = derivative(f, v, 1); if (!d1) return null; const d2 = derivative(d1.F, v, 1); if (!d2) return null;
    const lines = d1.lines.slice(); const R = roots(d1.F, v), Q = roots(d2.F, v); const pts = [], inf = [];
    const val = (x) => (typeof x === "number" ? x : ev(x, {})); const sh = (x) => (typeof x === "number" ? `\\approx ${x.toFixed(4)}` : `=${T(x)}`);
    const s = (g, x) => Math.sign(ev(g, { [v]: x }));
    R.list.forEach((x) => { const c = val(x); if (!Number.isFinite(ev(f, { [v]: c }))) return; const l = s(d1.F, c - 1e-4), r = s(d1.F, c + 1e-4); const kind = l > 0 && r < 0 ? "max" : l < 0 && r > 0 ? "min" : l && l === r ? "flat" : null; if (kind) { let y = null; if (typeof x !== "number") { try { y = substVar(f, v, x); } catch (_e) { y = null; } } pts.push({ x, kind, y: y || ev(f, { [v]: c }), c }); } });
    lines.push({ tex: pts.length ? `f'(${v})=0:\\quad ${pts.map((p) => `${v}${sh(p.x)}`).join(",\\ ")}` : `\\text{${tr("沒有 f′ = 0 的點", "No point with f′ = 0")}}`, raw: "crit", title: tr("找臨界點", "Critical points"), why: R.exact ? tr("令 f′ = 0 解出來。", "Solve f′ = 0.") : tr("這個方程式沒有漂亮的解，在 [−10, 10] 用數值找。", "No closed form: found numerically on [−10, 10]."), aside: [], rule: "d.curve", ok: pts.length ? pts.every((p) => Math.abs(ev(d1.F, { [v]: p.c })) < 1e-4) : null });
    pts.forEach((p) => lines.push({ tex: `\\left(${typeof p.x === "number" ? p.x.toFixed(4) : T(p.x)},\\ ${typeof p.y === "number" ? p.y.toFixed(4) : T(p.y)}\\right)\\ \\text{${{ max: tr("極大", "local max"), min: tr("極小", "local min"), flat: tr("不是極值", "not an extremum") }[p.kind]}}`, raw: `p${p.c}`, title: tr("看 f′ 變號", "Sign of f′"), why: { max: tr("f′ 由正變負。", "f′ goes + to −."), min: tr("f′ 由負變正。", "f′ goes − to +."), flat: tr("f′ 兩邊同號。", "f′ keeps its sign.") }[p.kind], aside: [], rule: "d.curve", ok: p.kind === "flat" ? true : (() => { const y = ev(f, { [v]: p.c }); const a = ev(f, { [v]: p.c - 1e-3 }), b = ev(f, { [v]: p.c + 1e-3 }); return p.kind === "max" ? y >= a && y >= b : y <= a && y <= b; })() }));
    d2.lines.slice(-1).forEach((l) => lines.push({ ...l, tex: `f''(${v})=${l.raw}`, title: tr("二階導數", "Second derivative"), why: tr("看凹口方向。", "For concavity.") }));
    Q.list.forEach((x) => { const c = val(x); if (!Number.isFinite(ev(f, { [v]: c }))) return; const l = s(d2.F, c - 1e-4), r = s(d2.F, c + 1e-4); if (l && r && l !== r) inf.push({ x, c }); });
    lines.push({ tex: inf.length ? `\\text{${tr("反曲點", "Inflection")}}:\\quad ${inf.map((p) => `${v}${sh(p.x)}`).join(",\\ ")}` : `\\text{${tr("沒有反曲點", "No inflection point")}}`, raw: "infl", title: tr("找反曲點", "Inflection points"), why: tr("f″ 變號的地方。", "Where f″ changes sign."), aside: [], rule: "d.curve", ok: inf.length ? true : null });
    return { lines, F: d1.F, pts, inf };
  }

  // ═══ 讀題 ═══
  // 回 { kind, f, v, lo, hi, to, dir, n }；kind：d i di l tay tan curve
  function read(src, mode) {
    let s = C.plain(src).trim(); if (!s) throw new Error(tr("還沒有式子", "Nothing typed yet"));
    s = s.replace(/\s+/g, " ");
    let m;
    if ((m = /^(?:lim|limit)\s*(?:_)?\s*\(?\s*([a-zA-Z]+)\s*->\s*(.+)$/i.exec(s)) || (m = /^(?:lim|極限)\s*_?\s*\(?\s*([a-zA-Z]+)\s*(?:趨近於?|→)\s*(.+)$/.exec(s))) {
      const v = m[1] === "theta" ? "theta" : m[1][0]; const [to, rest, dir] = limTo(m[2]); return { kind: "l", v, to: C.parse(to), dir, f: C.parse(rest) };
    }
    if (/^(?:∫|int\s*_)/.test(s)) { let x = null; try { x = C.parse(s); } catch (_e) { x = null; } if (x && x.k === "I") return { kind: "di", f: x.g, v: x.v, lo: x.lo, hi: x.hi }; if (x && !hasSym(x, guess(x))) throw new Error(tr("一次放一個積分：這裡有好幾個，拆開來算", "One integral at a time")); if (x) return { kind: mode || "d", f: x, v: guess(x), n: 1 }; }
    s = s.replace(/∫/g, " int ");
    if ((m = /^\s*(?:integrate|int)(?![a-z])\s*(.*)$/i.exec(s))) {
      let b = m[1].trim(); let lo = null, hi = null;
      const take = (t) => { t = t.trim(); if (t[0] === "(") { let d = 0; for (let j = 0; j < t.length; j += 1) { if (t[j] === "(") d += 1; if (t[j] === ")") { d -= 1; if (!d) return [t.slice(1, j), t.slice(j + 1)]; } } } const w = /^(-?\s*(?:oo|pi|sqrt\s*\([^)]*\)|\d+(?:\.\d+)?|[a-zA-Z])(?:\s*\/\s*\d+)?)/.exec(t); if (!w) throw new Error(tr("看不懂上下限", "Can't read the bounds")); return [w[1], t.slice(w[1].length)]; };
      if (b[0] === "_") { const [p, r] = take(b.slice(1)); const r2 = r.trim(); if (r2[0] !== "^") throw new Error(tr("少了上限", "Missing upper bound")); const [q, r3] = take(r2.slice(1)); lo = p; hi = q; b = r3; }
      let v = "x"; const dm = /\*?\s*d\s*(theta|[a-zA-Z])\s*\.?$/.exec(b); const inl = dm ? null : /^(\(*\s*)d\s*(x|t|u|y|theta)\s*\/(.*)$/.exec(b) || null;
      if (dm) { v = dm[1]; b = b.slice(0, dm.index).trim() || "1"; } else if (inl) { v = inl[2]; b = `${inl[1]}1/${inl[3]}`; } else { const k = /\(\s*d\s*(x|t|u|y|theta)\s*\)\s*\//.exec(b); if (k) { v = k[1]; b = b.replace(k[0], "1/"); } else { const k2 = /([^a-z(]|^|\()\s*d(x|t|u|theta)\s*\)/.exec(b); if (k2 && /\//.test(b)) { v = k2[2]; b = b.replace(/(\S)?\s*d(x|t|u|theta)\s*\)/, (z, p) => `${p && p !== "(" ? p : `${p || ""}1`})`); } else v = guess(C.parse(b)); } }
      const f = C.parse(b);
      return lo !== null ? { kind: "di", f, v, lo: C.parse(lo), hi: C.parse(hi) } : { kind: "i", f, v };
    }
    let at = null; if ((m = /\|\s*_\s*\(\s*[a-z]\s*=\s*(.+)\)\s*$/.exec(s)) && (s.match(/\|/g) || []).length % 2 === 1) { at = C.parse(m[1]); s = s.slice(0, m.index); }
    if ((m = /^\(?\(?\s*d\s*(?:\^\s*\(?(\d)\)?)?\s*\)?\s*\/\s*\(?\s*d\s*([a-z])\s*(?:\^\s*\(?\d\)?)?\s*\)?\)?\s*(.+)$/i.exec(s))) return { kind: "d", v: m[2], n: m[1] ? Number(m[1]) : 1, f: integrandOf(m[3]), at };
    if ((m = /^\((.+)\)\s*('{1,4})$/.exec(s))) { const f = C.parse(m[1]); return { kind: "d", v: guess(f), n: m[2].length, f }; }
    s = s.replace(/^(?:f\s*\(\s*[a-z]\s*\)|y)\s*=\s*/i, "");
    const f = C.parse(s); return { kind: mode || "i", f, v: guess(f), n: 1 };
  }
  // d/dx 後面可以是「上下限有變數的積分」
  function integrandOf(t) {
    let s = t.trim(); for (let d = 0; s[0] === "(" && /int|∫/.test(s); ) { let j = 0; for (; j < s.length; j += 1) { if (s[j] === "(") d += 1; if (s[j] === ")") { d -= 1; if (!d) break; } } if (j !== s.length - 1) break; s = s.slice(1, -1).trim(); }
    if (!/^(?:int|∫)/.test(s)) return C.parse(t);
    try { return C.parse(t); } catch (_e) { /* 用整題的讀法 */ }
    const q = read(s); if (q.kind !== "di") throw new Error(tr("這裡要有上下限", "Needs bounds"));
    return I(q.f, q.v, q.lo, q.hi);
  }
  function limTo(t) { // "0) sin x / x"、"0 sin(x)/x"、"oo (1+1/x)^x"、"0^+ ..."
    let s = t.trim(); let to = "", i = 0;
    const m = /^([-+]?\s*(?:oo|pi|e(?![a-z(^])|sqrt\s*\(\s*\d+\s*\)|\d+(?:\.\d+)?)(?:\s*\/\s*\d+(?![a-z]))?)/.exec(s) || /^(\([^()]*\))/.exec(s) || /^(\(\(?-?\s*(?:pi|\d+)\)?\s*\/\s*\(?\d+\)?\))/.exec(s) || /^([a-z](?![a-z]))/.exec(s);
    if (!m) throw new Error(tr("看不懂趨近到哪裡", "Can't read what it approaches"));
    to = m[1]; i = m[0].length; s = s.slice(i);
    let dir = 0; const d = /^\s*(?:\^\s*\(?\s*([+-])\s*\)?|([+-])(?=\s*\)|\s+\S))/.exec(s); if (d) { dir = (d[1] || d[2]) === "+" ? 1 : -1; s = s.slice(d[0].length); }
    s = s.trim(); if (s[0] === ")") s = s.slice(1); if (s[0] === ",") s = s.slice(1);
    return [to.replace(/^\+/, ""), s.trim(), dir];
  }
  function guess(f) { const vs = new Set(); walk(f, (n) => { if (n.k === "s" && !["e", "pi", "oo"].includes(n.v)) vs.add(n.v); }); return ["x", "t", "theta", "u", "y", "s", "z", "r"].find((v) => vs.has(v)) || [...vs][0] || "x"; }

  function problemTex(p) {
    if (p.kind === "d") return `\\frac{d${p.n > 1 ? `^{${p.n}}` : ""}}{d${dT(p.v)}${p.n > 1 ? `^{${p.n}}` : ""}}\\left[${T(p.f)}\\right]`;
    if (p.kind === "i") return T(I(p.f, p.v));
    if (p.kind === "di") return T(I(p.f, p.v, p.lo, p.hi));
    if (p.kind === "l") return T(L(p.f, p.v, p.to, p.dir));
    return `f(${dT(p.v)})=${T(p.f)}`;
  }
  // 規則 → 同型練習要練的技巧（skill_graph 的 id）
  const SKILL = { "d.chain": "diff.chain", "d.prod": "diff.basic", "d.quot": "diff.basic", "d.sum": "diff.basic", "d.basic": "diff.basic", "d.log": "diff.log", "d.ftc": "integral.ftc", "d.tangent": "diff.approx", "d.curve": "diff.shape", "i.usub": "integral.usub", "i.parts": "integral.ibp", "i.cyclic": "integral.ibp.cyclic", "i.partial": "integral.partialfrac", "i.trigsub": "integral.trigsub", "i.trig": "integral.trig", "i.weier": "integral.trig", "i.table": "integral.basic", "i.algebra": "integral.basic", "i.division": "integral.partialfrac", "i.improper": "integral.improper", "i.king": "integral.kings", "i.special": "integral.special", "i.biquad": "integral.partialfrac", "i.ansatz": "integral.ibp", "i.ftc": "integral.ftc", "l.direct": "limit.direct", "l.factor": "limit.direct", "l.conj": "limit.rationalize", "l.equiv": "limit.trig", "l.lhopital": "limit.lhopital", "l.taylor": "limit.taylor", "l.exp": "limit.exponential", "l.squeeze": "limit.squeeze", "l.inf": "limit.direct", "s.taylor": "series.taylor.coeff" };
  const WEIGHT = ["i.king", "i.special", "i.biquad", "i.cyclic", "i.trigsub", "i.weier", "i.partial", "i.parts", "i.trig", "i.improper", "i.usub", "i.division", "l.taylor", "l.exp", "l.conj", "l.lhopital", "l.equiv", "l.squeeze", "l.factor", "l.inf", "d.log", "d.ftc", "d.curve", "d.tangent", "s.taylor", "d.chain", "d.quot", "d.prod", "i.ftc", "i.algebra", "i.table", "d.sum", "d.basic", "l.direct"];
  const mainRule = (lines) => WEIGHT.find((r) => lines.some((l) => l.rule === r)) || null;

  function solve(p) {
    let r = null; const out = { p, tex: problemTex(p), status: "none", lines: [], answer: null };
    try {
      if (p.kind === "d") { r = derivative(p.f, p.v, p.n || 1); if (r && p.at) { const w = substVar(r.F, p.v, p.at); r.lines.push({ tex: `=${T(w)}`, raw: T(w), title: tr("代入", "Plug in"), why: tr("最後才代數字。", "Plug the number in last."), aside: [`${p.v}=${T(p.at)}`], rule: "d.basic", ok: (p.n || 1) === 1 ? close(C.derivAt((x) => ev(p.f, { [p.v]: x }), ev(p.at, {})), ev(w, {}), 1e-5) : null }); r.F = w; }
      if (r && r.lines.length && r.lines[r.lines.length - 1].ok !== false) Object.assign(out, { status: "ok", lines: r.lines, answer: r.F, answerTex: T(r.F), verified: r.lines[r.lines.length - 1].ok === true }); }
      else if (p.kind === "i") { r = antiderivative(p.f, p.v); if (!r.none) Object.assign(out, { status: "ok", lines: r.lines, answer: r.F, answerTex: `${T(r.F)}+C`, verified: true }); else out.nonel = r.nonel; }
      else if (p.kind === "di") { r = definite(p.f, p.v, p.lo, p.hi); if (!r.none) Object.assign(out, { status: "ok", lines: r.lines.filter((l) => !l.skip), answer: r.val || null, answerTex: r.diverges ? `\\text{${tr("發散", "Diverges")}}` : T(r.val), numeric: r.numeric, verified: Boolean(r.ok), diverges: r.diverges, F: r.F }); else { out.nonel = r.nonel; if (r.numeric !== null && r.numeric !== undefined) Object.assign(out, { status: "numeric", numeric: r.numeric }); } }
      else if (p.kind === "l") { r = limit(p.f, p.v, p.to, p.dir || 0); if (!r.none) Object.assign(out, { status: "ok", lines: r.lines, answer: r.val || null, answerTex: r.dne ? `\\text{${tr("極限不存在", "Does not exist")}}` : T(r.val), verified: r.ok === true, dne: r.dne, note: r.why, noteTex: r.dneTex }); }
      else if (p.kind === "tay") { r = taylor(p.f, p.v, p.to || ZERO, Math.min(8, p.n || 4)); if (r) Object.assign(out, { status: "ok", lines: r.lines, answer: r.P, answerTex: r.tex, verified: r.lines[r.lines.length - 1].ok === true }); }
      else if (p.kind === "tan") { r = tangent(p.f, p.v, p.to || ZERO); if (r) Object.assign(out, { status: "ok", lines: r.lines, answer: r.line, answerTex: `y=${T(r.line)}`, verified: r.lines[r.lines.length - 1].ok === true }); }
      else if (p.kind === "curve") { r = curve(p.f, p.v); if (r) Object.assign(out, { status: "ok", lines: r.lines, answer: null, answerTex: "", pts: r.pts, inf: r.inf, F: r.F, verified: true }); }
    } catch (e) { if (!(e instanceof C.Undefined) && !(e instanceof RangeError)) throw e; out.status = "none"; out.err = e.message; if (root.SOLVER_DEBUG) console.log(String(e.stack).slice(0, 1500)); }
    // 有一行驗不過（跟原題不相等）→ 整題不給，寧可說不會
    if (out.status === "ok" && out.lines.some((l) => l.ok === false)) { out.status = "none"; out.bad = out.lines.filter((l) => l.ok === false).map((l) => l.tex); out.lines = []; out.answer = null; }
    out.rule = mainRule(out.lines); out.skill = SKILL[out.rule] || null;
    return out;
  }

  // 「我的答案對不對」：回 { ok, hint }
  function judge(sol, src) {
    const p = sol.p; let x; const s = String(src).replace(/\+\s*[Cc]\s*$/, "").replace(/^\s*(?:y|f'?\(x\))\s*=\s*/, "");
    if (p.kind === "di" || p.kind === "l") {
      if (/發散|diverge|不存在|dne/i.test(src)) return { ok: Boolean(sol.diverges || sol.dne) };
      x = C.parse(s); if (sol.diverges || sol.dne) return { ok: false, hint: sol.diverges ? tr("這個積分不收斂。", "This integral doesn't converge.") : tr("這個極限不存在。", "This limit doesn't exist.") };
      const a = ev(x, {}), b = ev(sol.answer, {}); if (a === b || close(a, b, 1e-6)) return { ok: true };
      return { ok: false, hint: close(a, -b, 1e-6) ? tr("差一個負號。", "Off by a sign.") : ratio(a / b) };
    }
    x = C.parse(s);
    if (p.kind === "i") {
      const d = diff(x, p.v); if (C.same(d, p.f, p.v, 1e-6)) return { ok: true, hint: /[cC]\s*$/.test(String(src).trim()) ? "" : tr("對了，別忘了 + C。", "Correct. Don't forget + C.") };
      return { ok: false, hint: sameHint(d, p.f, p.v) || tr("把你的答案微分一次，看看有沒有回到題目。", "Differentiate your answer and compare with the integrand.") };
    }
    if (!sol.answer) return { ok: false };
    if (C.same(x, sol.answer, p.v, 1e-6)) return { ok: true };
    if (p.kind === "d") { const miss = p.f.k === "f" ? outer(p.f.f, p.f.a) : p.f.k === "^" && !hasSym(p.f.e, p.v) ? mul(p.f.e, pow(p.f.b, sub(p.f.e, ONE))) : p.f.k === "^" && eq(p.f.b, E) ? p.f : null; if (miss && C.same(x, miss, p.v, 1e-6)) return { ok: false, hint: tr("外層微對了，少乘裡面的導數（連鎖律）。", "Outside is right; multiply by the inside derivative.") };
      if (p.f.k === "*" && p.f.a.length === 2 && C.same(x, mul(p.f.a.map((t) => diff(t, p.v))), p.v, 1e-6)) return { ok: false, hint: tr("乘積的導數不是導數的乘積：要用乘法法則。", "The derivative of a product isn't the product of derivatives.") }; }
    return { ok: false, hint: sameHint(x, sol.answer, p.v) };
  }
  const ratio = (k) => { for (const [n, d] of [[2, 1], [1, 2], [3, 1], [1, 3], [4, 1], [1, 4], [2, 3], [3, 2], [6, 1], [1, 6]]) for (const s of [1, -1]) if (Math.abs(k - s * n / d) < 1e-6) return tr(`跟正確答案差 ${s < 0 ? "−" : ""}${d === 1 ? n : `${n}/${d}`} 倍，檢查係數。`, `Off by a factor of ${s * n}${d === 1 ? "" : `/${d}`}.`); return ""; };
  function sameHint(a, b, v) {
    let k = null; let n = 0;
    for (const p of C.PTS) { const x = ev(a, { [v]: p }), y = ev(b, { [v]: p }); if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(y) < 1e-9) continue; const r = x / y; if (k === null) k = r; else if (!close(k, r, 1e-6)) return ""; n += 1; }
    return n >= 3 && k !== null ? (close(k, -1) ? tr("只差一個負號。", "Only the sign is off.") : ratio(k)) : "";
  }

  const api = { read, solve, judge, problemTex, derivative, antiderivative, definite, limit, taylor, tangent, curve, SKILL, RULE_NAMES: null };
  root.BuzzSolver = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
