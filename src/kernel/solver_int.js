// ── 解題機的積分進階（data-lazy="solver"，在 solver.js 之前載）──
// rules(H)：不定積分的進階招（雙二次分母、Euler 代換、一次分式的根號、角度統一、tan 代換、待定係數）。
// special(H)：定積分的經典技巧（對稱、倒代換、換成角度、Gamma／Beta、Dirichlet、Frullani、Laplace、ζ 型…）。
// 這裡只負責「想到」；對不對由 solver.js 用數值積分驗，驗不過就不給。
(function (root) {
  "use strict";
  const C = root.BuzzCAS || (typeof require === "function" ? require("./cas.js") : null);
  const { rat, ZERO, ONE, NEG, TWO, HALF, E, PI, INF, sym, add, mul, pow, fn, neg, sub, div, sqrt, I, isN, isInt, is, num, eq, split, hasSym, map, subst, substVar, walk, size, ev, close, diff, expand, poly, unpoly, ratPoly, numden, cancel, tex } = C;
  const T = tex;
  const tr = (a, b) => (root.BuzzI18n && root.BuzzI18n.lang === "en" ? b : a);
  const V = sym;
  const lin = (u, v) => { const p = poly(u, v, 3); return p && p.length === 2 ? p : null; };
  const lin0 = (u, v) => { const p = lin(u, v); return p && is(p[0], 0) ? p[1] : null; };
  const gcdB = (a, b) => { while (b) [a, b] = [b, a % b]; return a < 0n ? -a : a; };
  const posC = (x) => { const y = ev(x, {}); return Number.isFinite(y) && y > 1e-12; };
  const facs = (g) => (g.k === "*" ? g.a : [g]);
  const terms = (g) => (g.k === "+" ? g.a : [g]);
  // 浮點數認回有理數
  function ratOf(x, max = 240) { for (let d = 1; d <= max; d += 1) { const n = Math.round(x * d); if (Math.abs(x - n / d) < 1e-7 * Math.max(1, Math.abs(x)) / d * 4) return rat(BigInt(n), BigInt(d)); } return null; }

  function rules(H) {
    const { proof } = H;
    const ln = (x) => fn("ln", fn("abs", x));
    const re = (S, g, v, d, h, rule, title, why, aside = []) => { if (h.key === g.key) return null; const k = S.kid(h, v, d); return k ? proof(g, v, k.F, rule, title, why, { aside, parts: I(h, v), kids: [k] }) : null; };

    // a^x·b^x
    function expProd(S, g, v) {
      const fs = facs(g).filter((t) => hasSym(t, v)); if (fs.length < 2 || !fs.every((t) => t.k === "^" && !hasSym(t.b, v) && lin(t.e, v))) return null;
      const k = add(fs.map((t) => mul(lin(t.e, v)[1], fn("ln", t.b)))); if (is(k, 0)) return null;
      return proof(g, v, div(g, k), "i.table", tr("指數函數相乘", "Product of exponentials"), tr("合成一個指數函數，積完除以 ln 底。", "Combine into one exponential and divide by ln(base)."), { direct: true });
    }
    // (Ax³+Bx²+Cx+D)/(a x⁴+b x²+c)，有理數上拆不開的四次
    function biquad(S, g, v, d) {
      const [n, m] = numden(g); const q = poly(m, v, 4), p = poly(n, v, 3);
      if (!q || q.length !== 5 || !p || !ratPoly(q) || !is(q[1], 0) || !is(q[3], 0) || is(q[0], 0)) return null;
      const P = div(q[2], q[4]), Q = div(q[0], q[4]); const dsc = sub(mul(P, P), mul(rat(4), Q)); if (dsc.n >= 0n && isInt(sqrt(dsc)) && Q.n < 0n) return null;
      if (Q.n < 0n || (dsc.n > 0n && P.n < 0n && num(dsc) > 0)) { /* x² 有正根：對 x² 拆 */
        const s = sqrt(dsc), y1 = div(sub(s, P), TWO), y2 = div(sub(neg(s), P), TWO); const A = div(p[2] || ZERO, q[4]), B = div(p[0] || ZERO, q[4]); if (p[1] && !is(p[1], 0) || p[3] && !is(p[3], 0)) return null;
        const c1 = div(add(mul(A, y1), B), s), c2 = neg(div(add(mul(A, y2), B), s)); const X2 = pow(V(v), TWO);
        return re(S, g, v, d, add(mul(c1, pow(sub(X2, y1), NEG)), mul(c2, pow(sub(X2, y2), NEG))), "i.partial", tr("把 x² 當變數拆部分分式", "Partial fractions in x²"), tr("分母是 x² 的二次式。", "The denominator is a quadratic in x²."));
      }
      const r = sqrt(Q), m2 = sub(mul(TWO, r), P), n2 = add(mul(TWO, r), P);
      if (!posC(n2)) return null;
      const A = div(p[2] || ZERO, q[4]), B = div(p[0] || ZERO, q[4]); const odd = add(mul(p[1] || ZERO, V(v)), mul(p[3] || ZERO, pow(V(v), rat(3))));
      if (is(A, 0) && is(B, 0)) return null;
      const al = expand(mul(HALF, add(A, div(B, r)))), be = expand(mul(HALF, sub(A, div(B, r)))); const x = V(v), X2 = pow(x, TWO); const kn = sqrt(n2);
      let F1, F2; const den = unpoly([Q, ZERO, P, ZERO, ONE], v);
      if (posC(m2)) { const km = sqrt(m2); F1 = div(add(fn("atan", div(add(mul(TWO, x), km), kn)), fn("atan", div(sub(mul(TWO, x), km), kn))), kn); F2 = div(sub(ln(add(X2, neg(mul(km, x)), r)), ln(add(X2, mul(km, x), r))), mul(TWO, km)); }
      else { const kk = sqrt(neg(m2)); F1 = div(add(fn("atan", div(mul(TWO, x), add(kn, kk))), fn("atan", div(mul(TWO, x), sub(kn, kk)))), kn); F2 = is(m2, 0) ? neg(div(x, add(X2, r))) : div(sub(fn("atan", div(mul(TWO, x), sub(kn, kk))), fn("atan", div(mul(TWO, x), add(kn, kk)))), neg(kk)); }
      const g1 = div(add(X2, r), den), g2 = div(sub(X2, r), den);
      let F = add(mul(al, F1), mul(be, F2)); const parts = [mul(al, I(g1, v)), mul(be, I(g2, v))];
      const kd = (gg, FF, w) => proof(gg, v, FF, "i.biquad", tr("除以 x²，湊成平方", "Divide by x² and complete a square"), tr("上下同除 x²，分子正好是 x ± r/x 的導數。", "After dividing by x², the numerator is the derivative of x ± r/x."), { direct: true, aside: [w] });
      const kids = []; if (!is(al, 0)) kids.push(kd(g1, F1, `\\left(x-\\tfrac{${T(r)}}{x}\\right)'=1+\\tfrac{${T(r)}}{x^2}`.replace(/x/g, v === "x" ? "x" : v))); if (!is(be, 0)) kids.push(kd(g2, F2, `\\left(x+\\tfrac{${T(r)}}{x}\\right)'=1-\\tfrac{${T(r)}}{x^2}`.replace(/x/g, v === "x" ? "x" : v)));
      if (!is(odd, 0)) { const go = div(odd, m); const k = S.kid(go, v, d); if (!k) return null; kids.push(k); parts.push(I(go, v)); F = add(F, k.F); }
      return proof(g, v, F, "i.biquad", tr("分子拆成 x²＋r 與 x²－r", "Split the numerator into x²+r and x²−r"), tr("分母是 x⁴＋px²＋q：有理數上拆不開，改把分子拆成兩塊好湊的。", "x⁴+px²+q doesn't factor over the rationals, so split the numerator instead."), { aside: [`r=${T(r)}`], parts: add(parts), kids });
    }
    // 高次偶（或 3 的倍數）次分母：先對 y = x^k 分解
    function powFactor(S, g, v, d) {
      const [n, m] = numden(g); const q = poly(m, v, 12), p = poly(n, v, 12); if (!q || !p || !ratPoly(q) || !ratPoly(p) || q.length < 6 || p.length >= q.length) return null;
      const f0 = C.factor(q); const fs = [];
      let hit = false;
      f0.fs.forEach(([x, e]) => {
        if (x.length < 6) { fs.push([x, e]); return; }
        for (const k of [2, 3, 4]) { if (!x.every((c, i) => i % k === 0 || is(c, 0))) continue; const y = x.filter((_, i) => i % k === 0); const fy = C.factor(y); if (fy.fs.length > 1 || fy.fs[0][1] > 1) { hit = true; fy.fs.forEach(([z, ez]) => { const big = []; z.forEach((c, i) => { big[i * k] = c; }); for (let i = 0; i < big.length; i += 1) if (!big[i]) big[i] = ZERO; C.factor(big).fs.forEach(([w, ew]) => fs.push([w, ew * ez * e])); }); return; } }
        fs.push([x, e]);
      });
      if (!hit && f0.fs.length < 2) return null;
      if (fs.some(([x, e]) => x.length > 5 || (x.length === 5 && e > 1) || x.length === 4)) return null;
      const un = []; fs.forEach(([x, e], fi) => { for (let i = 1; i <= e; i += 1) for (let j = 0; j < x.length - 1; j += 1) un.push({ x, i, j, fi }); });
      if (un.length > 12) return null;
      const N = q.length - 1; if (un.length !== N) return null;
      const full = fs.reduce((acc, [x, e]) => { for (let i = 0; i < e; i += 1) acc = C.pmul(acc, x); return acc; }, [ONE]);
      const cols = un.map((w) => { let den = [ONE]; for (let i = 0; i < w.i; i += 1) den = C.pmul(den, w.x); let col = C.pdiv(full, den)[0]; for (let j = 0; j < w.j; j += 1) col = [ZERO].concat(col); return col; });
      const sol = H.gauss(Array.from({ length: N }, (_, r) => cols.map((c0) => c0[r] || ZERO).concat([div(p[r] || ZERO, f0.c)]))); if (!sol) return null;
      const gr = new Map(); un.forEach((w, i) => { const k = `${w.fi}/${w.i}`; if (!gr.has(k)) gr.set(k, { x: w.x, i: w.i, c: [] }); gr.get(k).c[w.j] = sol[i]; });
      const h = add([...gr.values()].map((o) => mul(unpoly(o.c, v), pow(unpoly(o.x, v), rat(-o.i)))));
      return re(S, g, v, d, h, "i.partial", tr("部分分式", "Partial fractions"), tr("分母先對 x 的次方分解，再拆。", "Factor the denominator (in a power of x), then split."), [`${T(m)}=${T(mul(f0.c, ...fs.map(([x, e]) => pow(unpoly(x, v), rat(e)))))}`]);
    }
    // 1/(x(xⁿ+c))：上下同乘 x^{n−1}
    function xn(S, g, v, d) {
      const [n, m] = numden(g); const q = poly(m, v, 24); if (!q || !ratPoly(q) || hasSym(n, v)) return null;
      const nz = q.map((c, i) => (is(c, 0) ? -1 : i)).filter((i) => i >= 0); if (nz.length !== 2 || nz[0] < 1) return null; const k = nz[1] - nz[0]; if (k < 3) return null; if ((nz[0] - 1) % k !== 0) return null;
      const u = S.fresh("u"), U = V(u); const h = mul(n, pow(mul(rat(k), pow(U, rat((nz[0] - 1) / k + 1)), add(mul(q[nz[1]], U), q[nz[0]])), NEG)); const kid = S.kid(h, u, d, u); if (!kid) return null; const phi = pow(V(v), rat(k));
      return proof(g, v, substVar(kid.F, u, phi), "i.usub", tr("上下同乘，湊出 xⁿ 的導數", "Multiply to create the derivative of xⁿ"), tr("分母缺一個 x 的次方：補上去之後整條都是 xⁿ 的式子。", "Supply the missing power; everything is then a function of xⁿ."), { aside: [`${u}=${T(phi)}`, `d${u}=${T(diff(phi, v))}\\,d${v}`], parts: I(h, u), kids: [kid], sub: { u, phi }, post: tr("換回原來的變數", "Substitute back") });
    }
    // √((ax+b)/(cx+d))
    function rootFrac(S, g, v, d) {
      let b = null, many = false; walk(g, (n) => { if (n.k === "^" && isN(n.e) && n.e.d === 2n && n.b.k === "*" && hasSym(n.b, v)) { if (b && b.key !== n.b.key) many = true; b = n.b; } });
      // 兩個一次式的根號各自出現：√(x)/√(1−x)
      let g0 = g; if (!b) { const rs = facs(g).filter((t) => t.k === "^" && isN(t.e) && t.e.d === 2n && lin(t.b, v)); if (rs.length === 2 && rs[0].e.n * rs[1].e.n === -1n) { const up = rs[0].e.n > 0n ? rs[0] : rs[1], dn = up === rs[0] ? rs[1] : rs[0]; b = div(up.b, dn.b); g0 = null; const rest = mul(facs(g).filter((t) => t !== up && t !== dn)); g0 = { rest }; } }
      if (!b || many) return null; const [n, m] = numden(b); const p = poly(n, v, 2), q = poly(m, v, 2); if (!p || !q || p.length > 2 || q.length > 2 || p.length + q.length < 3) return null;
      const t = S.fresh("t"), U = V(t), t2 = pow(U, TWO); const a1 = p[1] || ZERO, b1 = p[0], c1 = q[1] || ZERO, d1 = q[0];
      const x = div(sub(mul(d1, t2), b1), sub(a1, mul(c1, t2))); const dx = cancel(diff(x, t), t);
      const body = g0.rest ? mul(substVar(g0.rest, v, x), U) : map(g, (y) => (y.k === "^" && isN(y.e) && y.b.key === b.key ? pow(U, mul(TWO, y.e)) : y.k === "s" && y.v === v ? x : null));
      const h = cancel(mul(body, dx), t); const k = S.kid(h, t, d, t); if (!k) return null; const phi = sqrt(b);
      return proof(g, v, substVar(k.F, t, phi), "i.usub", tr("整個根號設成 t", "Let t be the whole root"), tr("根號裡是一次式相除：設成 t 就變有理函數。", "A ratio of linear terms under the root: setting it to t gives a rational function."), { aside: [`t=${T(phi)}`, `${v}=${T(x)}`], parts: I(h, t), kids: [k], sub: { u: t, phi }, post: tr("換回原來的變數", "Substitute back") });
    }
    // Euler 代換：√(ax²+bx+c)
    function euler(S, g, v, d) {
      if (d > 5) return null; let q = null, many = false; walk(g, (n) => { if (n.k === "^" && isN(n.e) && n.e.d === 2n && hasSym(n.b, v)) { const p = poly(n.b, v, 3); if (!p || p.length !== 3 || !ratPoly(p) || (q && q.key !== n.b.key)) many = true; else q = n.b; } }); if (!q || many) return null;
      const [c, b, a] = poly(q, v, 3); const t = S.fresh("t"), U = V(t), t2 = pow(U, TWO); let x, rt, phi, txt;
      if (a.n > 0n && isN(sqrt(a))) { const s = sqrt(a); x = div(sub(t2, c), add(mul(TWO, s, U), b)); rt = sub(U, mul(s, x)); phi = add(sqrt(q), mul(s, V(v))); txt = `${T(sqrt(q))}=t-${is(s, 1) ? "" : T(s)}${v}`; }
      else if (c.n > 0n && isN(sqrt(c))) { const s = sqrt(c); x = div(sub(mul(TWO, s, U), b), sub(a, t2)); rt = add(mul(x, U), s); phi = div(sub(sqrt(q), s), V(v)); txt = `${T(sqrt(q))}=${v}t+${T(s)}`; } else return null;
      const R = cancel(rt, t); const dx = cancel(diff(x, t), t); const body = map(g, (y) => (y.k === "^" && isN(y.e) && y.b.key === q.key ? pow(R, mul(TWO, y.e)) : y.key === q.key ? pow(R, TWO) : y.k === "s" && y.v === v ? x : null));
      const h = cancel(mul(body, dx), t); if (hasSym(h, v) || size(h) > 90) return null; const k = S.kid(h, t, d, t); if (!k) return null;
      return proof(g, v, substVar(k.F, t, phi), "i.usub", tr("Euler 代換", "Euler substitution"), tr("根號裡是二次式：這樣設 t，x 跟根號都變成 t 的有理式。", "With this t, both x and the root become rational."), { aside: [txt, `${v}=${T(x)}`], parts: I(h, t), kids: [k], sub: { u: t, phi }, post: tr("換回原來的變數", "Substitute back") });
    }
    // √(1±sin)、√(1±cos)
    function rootTrig(S, g, v) {
      if (g.k !== "^" || g.e.key !== "1/2" || g.b.k !== "+" || g.b.a.length !== 2) return null; const n = g.b.a.find(isN), t = g.b.a.find((y) => !isN(y)); if (!n || n.n <= 0n) return null; const [c, f] = split(t); if (f.k !== "f" || !["sin", "cos"].includes(f.f) || !(eq(c, n) || eq(neg(c), n))) return null; const q = lin(f.a, v); if (!q) return null;
      const pos = c.n > 0n; const o = fn(f.f === "sin" ? "cos" : "sin", f.a); const sg = (f.f === "cos") === pos ? ONE : NEG; const F = div(mul(sg, TWO, n, o), mul(q[1], g));
      return proof(g, v, F, "i.trig", tr("乘上共軛，湊出平方", "Multiply by the conjugate"), tr("1 − sin² = cos²：乘上另一個根號，分子變成導數。", "1 − sin² = cos²: multiply by the other root and the numerator becomes a derivative."), { direct: true, aside: [`\\sqrt{1-${f.f === "sin" ? "\\sin^2" : "\\cos^2"}}=\\left|\\${f.f === "sin" ? "cos" : "sin"}\\right|`] });
    }
    // sin、cos 各種負次方：sin^m cos^n
    function trigNeg(S, g, v, d) {
      const part = facs(g).map((f) => (f.k === "f" ? { f: f.f, a: f.a, e: 1n } : f.k === "^" && f.b.k === "f" && isInt(f.e) ? { f: f.b.f, a: f.b.a, e: f.e.n } : null));
      if (part.some((p) => !p || !["sin", "cos", "tan"].includes(p.f)) || new Set(part.map((p) => p.a.key)).size !== 1 || !lin(part[0].a, v)) return null;
      const a = part[0].a; const get = (f) => (part.find((p) => p.f === f) || { e: 0n }).e; const s = get("sin") + get("tan"), c = get("cos") - get("tan"); const sn = fn("sin", a), cs = fn("cos", a); const mon = (i, j) => mk(i, j);
      const mk = (i, j) => mul(pow(sn, rat(i)), pow(cs, rat(j)));
      const id = `\\sin^2 ${T(a)}+\\cos^2 ${T(a)}=1`;
      if (s < 0n && c < 0n) return re(S, g, v, d, add(mon(s + 2n, c), mon(s, c + 2n)), "i.trig", tr("分子的 1 寫成 sin²＋cos²", "Write 1 as sin²+cos²"), tr("拆開之後每一項的次方都降了。", "Each piece then has lower powers."), [id]);
      if (s < 0n && c >= 2n && c % 2n === 0n) return re(S, g, v, d, add(mon(s, c - 2n), neg(mon(s + 2n, c - 2n))), "i.trig", "cos² = 1 − sin²", tr("偶次的 cos 換成 sin。", "Trade even cos for sin."), [id]);
      if (c < 0n && s >= 2n && s % 2n === 0n) return re(S, g, v, d, add(mon(s - 2n, c), neg(mon(s - 2n, c + 2n))), "i.trig", "sin² = 1 − cos²", tr("偶次的 sin 換成 cos。", "Trade even sin for cos."), [id]);
      if (c === 0n && s <= -3n && (-s) % 2n === 1n) { const n = rat(-s), q = lin(a, v)[1]; const low = pow(sn, rat(s + 2n)); const k = S.kid(low, v, d); if (!k) return null; const n1 = sub(n, ONE); const A = neg(div(mul(low, cs, pow(sn, NEG)), mul(q, n1))), B = div(sub(n, TWO), n1); return proof(g, v, add(A, mul(B, k.F)), "i.parts", tr("csc 的遞推公式（分部＋移項）", "Reduction formula for csc"), tr("拆出 csc²，分部一次，再移項。", "Split off csc², integrate by parts, move it over."), { parts: add(A, mul(B, I(low, v))), kids: [k] }); }
      return null;
    }
    // 乘積裡有兩個以上三角函數（不同角或同角一次）：積化和差
    function prodSum(S, g, v, d) {
      if (g.k !== "*") return null; const ts = g.a.filter((f) => f.k === "f" && (f.f === "sin" || f.f === "cos") && lin(f.a, v)); if (ts.length < 2) return null;
      const others = g.a.filter((t) => !ts.includes(t)); if (others.some((t) => t.k === "^" && t.b.k === "f" && isN(t.e) && t.e.n < 0n)) return null; if (ts.length === 2 && !others.length) return null;
      const [p, q] = ts; const s = expand(add(p.a, q.a)), m = expand(sub(p.a, q.a)); const r = p.f === "sin" && q.f === "sin" ? sub(fn("cos", m), fn("cos", s)) : p.f === "cos" && q.f === "cos" ? add(fn("cos", m), fn("cos", s)) : p.f === "sin" ? add(fn("sin", s), fn("sin", m)) : sub(fn("sin", s), fn("sin", m));
      return re(S, g, v, d, expand(mul(HALF, r, ...g.a.filter((t) => t !== p && t !== q))), "i.trig", tr("積化和差", "Product to sum"), tr("先把兩個三角函數的乘積拆成和。", "Turn a product of trig functions into a sum."), [`${T(mul(p, q))}=${T(expand(mul(HALF, r)))}`]);
    }
    // 角度統一：sin 2x、cos 2x、sin 3x… 換成單角
    function angles(S, g, v, d) {
      if (d > 6) return null; const args = new Map(); walk(g, (n) => { if (n.k === "f" && ["sin", "cos", "tan"].includes(n.f) && hasSym(n.a, v)) args.set(n.a.key, n.a); }); if (args.size < 2) return null;
      let base = null; for (const a of args.values()) { const k = lin0(a, v); if (!k || !isN(k)) return null; if (!base || Math.abs(num(k)) < Math.abs(num(base))) base = k; }
      if (![...args.values()].every((a) => { const r = div(lin0(a, v), base); return isInt(r) && r.n <= 4n && r.n >= 1n; })) return null;
      const x = mul(base, V(v)), s = fn("sin", x), c = fn("cos", x);
      const tab = (how) => { const S1 = [null, s, mul(TWO, s, c), sub(mul(rat(3), s), mul(rat(4), pow(s, rat(3)))), mul(rat(4), s, c, sub(ONE, mul(TWO, pow(s, TWO))))]; const c2 = how === 0 ? C.mk2(ONE, mul(sub(c, s), add(c, s))) : how === 1 ? sub(mul(TWO, pow(c, TWO)), ONE) : sub(ONE, mul(TWO, pow(s, TWO))); const s3 = how === 3 ? null : S1[3]; return { S: [null, s, S1[2], s3 ? mul(s, sub(rat(3), mul(rat(4), pow(s, TWO)))) : S1[3], S1[4]], C: [null, c, c2, mul(c, sub(mul(rat(4), pow(c, TWO)), rat(3))), null] }; };
      for (let how = 0; how < 3; how += 1) {
        const t = tab(how); let bad = false;
        const h0 = map(g, (n) => { if (n.k !== "f" || !["sin", "cos", "tan"].includes(n.f) || !hasSym(n.a, v)) return null; const k = Number(div(lin0(n.a, v), base).n); if (k === 1 && n.f !== "tan") return null; const a = t.S[k], b = t.C[k]; if (n.f === "sin") return a; if (!b) { bad = true; return n; } return n.f === "cos" ? b : div(a, b); }); if (bad) continue;
        const r = re(S, g, v, d, h0, "i.trig", tr("統一成同一個角", "Use a single angle"), tr("倍角公式把角度變成一樣，才看得出約分或換元。", "Multiple-angle formulas put everything in one angle."), [how === 0 ? "\\cos 2x=(\\cos x-\\sin x)(\\cos x+\\sin x)" : how === 1 ? "\\cos 2x=2\\cos^2x-1" : "\\cos 2x=1-2\\sin^2x", "\\sin 2x=2\\sin x\\cos x"]); if (r) return r;
        const e = expand(h0); if (e.key !== h0.key) { const r2 = re(S, g, v, d, e, "i.trig", tr("統一成同一個角", "Use a single angle"), tr("倍角公式把角度變成一樣，再拆開。", "Multiple-angle formulas, then split."), ["\\sin 2x=2\\sin x\\cos x"]); if (r2) return r2; }
      }
      return null;
    }
    // t = tan x：對 (sin, cos) 同時變號不變的式子
    function tanSub(S, g, v, d) {
      if (d > 6) return null; let arg = null, ok = true; walk(g, (n) => { if (n.k === "f" && hasSym(n, v)) { if (!["sin", "cos", "tan"].includes(n.f) || (arg && arg.key !== n.a.key)) ok = false; arg = n.a; } if (n.k === "^" && hasSym(n.e, v)) ok = false; }); if (!ok || !arg) return null; const q = lin(arg, v); if (!q) return null;
      const t = S.fresh("t"), U = V(t), K = V("_c"), w = add(ONE, pow(U, TWO)); let r = map(g, (n) => (n.k === "f" && n.f === "sin" ? mul(U, K) : n.k === "f" && n.f === "cos" ? K : n.k === "f" && n.f === "tan" ? U : null)); if (hasSym(r, v)) return null;
      const [n0, m0] = numden(r); r = div(expand(n0), expand(m0));
      const fix = (e) => map(e, (n) => (n.k === "^" && n.b.k === "s" && n.b.v === "_c" && isInt(n.e) && n.e.n % 2n === 0n ? pow(w, rat(-n.e.n / 2n)) : null)); r = fix(r);
      if (hasSym(r, "_c")) return null; const h = cancel(div(r, mul(q[1], w)), t); if (size(h) > 60) return null; const k = S.kid(h, t, d, t); if (!k) return null; const phi = fn("tan", arg);
      return proof(g, v, substVar(k.F, t, phi), "i.usub", tr("令 t = tan", "Let t = tan"), tr("sin、cos 同時變號式子不變 → 用 tan 就夠，比萬能代換短。", "Unchanged when sin and cos both flip sign: tan is enough."), { aside: [`t=${T(phi)}`, "\\sin^2=\\frac{t^2}{1+t^2},\\ \\cos^2=\\frac{1}{1+t^2}"], parts: I(h, t), kids: [k], sub: { u: t, phi }, post: tr("換回原來的變數", "Substitute back") });
    }
    // 待定係數：猜反導函數是哪些東西的組合，微分回去比係數（浮點最小平方 → 認回有理數 → 代回去驗）
    function ansatz(S, g, v, d) {
      if (d > 3) return null; const x = V(v); const ts = terms(expand(g)); let dg = 0; const trig = new Map(), logs = new Map(), inv = new Map(), dens = new Map(), roots = new Map(), exps = new Map([["1", ONE]]); let sq = false, weird = false;
      walk(g, (n) => {
        if (n.k === "f" && hasSym(n, v)) { if (["sin", "cos", "tan"].includes(n.f)) trig.set(n.a.key, n.a); else if (n.f === "ln") logs.set(n.key, n); else if (["asin", "acos", "atan"].includes(n.f)) inv.set(n.key, n); else weird = true; }
        if (n.k === "^" && isN(n.e) && hasSym(n.b, v)) { if (n.b.k === "+") { if (n.e.d === 2n) roots.set(n.b.key, n.b); else if (n.e.n < -1n && isInt(n.e)) dens.set(n.b.key, [n.b, Number(-n.e.n)]); else if (n.e.n === -1n && !dens.has(n.b.key)) dens.set(n.b.key, [n.b, 1]); } if (n.b.k === "f" && ["sin", "cos"].includes(n.b.f)) { if (n.e.n > 1n) sq = true; } if (n.b.k === "s" && n.e.n > 0n && isInt(n.e)) dg = Math.max(dg, Number(n.e.n)); }
        if (n.k === "s" && n.v === v) dg = Math.max(dg, 1);
      });
      if (weird || dg > 6 || trig.size > 2 || logs.size > 1 || inv.size > 1 || dens.size > 1 || roots.size > 1) return null;
      ts.forEach((t) => { const e = mul(facs(t).filter((f) => f.k === "^" && !hasSym(f.b, v) && hasSym(f.e, v))); if (!isN(e)) exps.set(e.key, e); }); if (exps.size > 1 && ts.every((t) => facs(t).some((f) => f.k === "^" && !hasSym(f.b, v) && hasSym(f.e, v)))) exps.delete("1");
      if (exps.size > 2 || (exps.size === 1 && exps.has("1") && !trig.size && !logs.size && !inv.size)) return null;
      let M = [ONE]; const times = (list) => { M = M.flatMap((m) => list.map((y) => mul(m, y))); };
      const xs = []; for (let i = 0; i <= Math.min(dg + 1, 5); i += 1) xs.push(pow(x, rat(i))); if (facs(g).some((t) => t.k === "^" && t.b.k === "s" && isN(t.e) && t.e.n < 0n)) xs.push(pow(x, NEG)); times(xs); times([...exps.values()]);
      trig.forEach((a) => times(sq || trig.size > 1 ? [ONE, fn("sin", a), fn("cos", a), mul(fn("sin", a), fn("cos", a)), pow(fn("sin", a), TWO)] : [ONE, fn("sin", a), fn("cos", a)]));
      logs.forEach((l) => times([ONE, l, pow(l, NEG), pow(l, TWO)])); inv.forEach((l) => times([ONE, l, pow(l, TWO)])); dens.forEach(([b, e]) => times(e > 1 ? [pow(b, rat(1 - e)), ONE] : [ONE, pow(b, NEG)])); roots.forEach((b) => times([ONE, sqrt(b)]));
      M = [...new Map(M.map((m) => [m.key, m])).values()].filter((m) => hasSym(m, v)); if (M.length > 64) return null;
      const cols = M.map((m) => diff(m, v)); const pts = []; for (let i = 0; i < M.length * 3 + 20; i += 1) pts.push((i % 4 ? 0.07 : -4.3) + (i % 4 ? 6.4 : 4.2) * ((i * 0.6180339887) % 1));
      const A = [], b = []; pts.forEach((p) => { const r = cols.map((c) => ev(c, { [v]: p })), y = ev(g, { [v]: p }); const w = Math.max(...r.map(Math.abs), Math.abs(y)); if (r.every(Number.isFinite) && Number.isFinite(y) && w > 1e-12 && w < 1e9) { A.push(r.map((z) => z / w)); b.push(y / w); } }); if (A.length < M.length + 4) return null;
      const c = lsq(A, b); if (!c) return null; const cr = []; for (const y of c) { const r = Math.abs(y) < 1e-7 ? ZERO : ratOf(y); if (!r) return null; cr.push(r); }
      const used = M.map((m, i) => [m, cr[i]]).filter(([, r]) => !is(r, 0)); if (!used.length || used.length > 9) return null; const F = add(used.map(([m, r]) => mul(r, m)));
      if (!C.same(diff(F, v), g, v, 1e-6)) return null;
      const L = "ABCDEFGHK"; return proof(g, v, F, "i.ansatz", tr("待定係數：猜形狀，微分回去比", "Undetermined coefficients"), tr("這一型微分之後形狀不變：設成幾項的組合，微分一次跟題目比係數。", "Differentiating keeps this shape: set up a combination, differentiate, match coefficients."), { direct: true, aside: [`F=${used.map(([m], i) => `${L[i]}\\,${T(m)}`).join("+")}`, `F'=${T(g)}\\ \\Rightarrow\\ ${used.map(([, r], i) => `${L[i]}=${T(r)}`).join(",\\ ")}`] });
    }
    // 帶選主元的最小平方（多餘的欄設 0）；殘差太大回 null
    function lsq(A, b) {
      const m = A.length, n = A[0].length; const sc = Array.from({ length: n }, (_, j) => Math.sqrt(A.reduce((s, r) => s + r[j] * r[j], 0)) || 1); const Q = []; const R = []; const piv = []; const W = Array.from({ length: n }, (_, j) => A.map((r) => r[j] / sc[j])); const left = new Set(W.map((_, j) => j));
      while (left.size) { let best = -1, bn = 1e-9; left.forEach((j) => { const s = Math.sqrt(W[j].reduce((z, y) => z + y * y, 0)); if (s > bn) { bn = s; best = j; } }); if (best < 0 || bn < 1e-9) break; left.delete(best); piv.push(best); const q = W[best].map((y) => y / bn); Q.push(q); left.forEach((j) => { for (let rep = 0; rep < 2; rep += 1) { const p = W[j].reduce((z, y, i) => z + y * q[i], 0); W[j] = W[j].map((y, i) => y - p * q[i]); } }); }
      const k = piv.length; if (!k) return null; const orig = piv.map((j) => A.map((r) => r[j] / sc[j])); for (let i = 0; i < k; i += 1) { R[i] = []; for (let j = i; j < k; j += 1) R[i][j] = orig[j].reduce((z, y, t) => z + y * Q[i][t], 0); }
      const y = Q.map((q) => q.reduce((z, w, t) => z + w * b[t], 0)); const s = Array(k).fill(0); for (let i = k - 1; i >= 0; i -= 1) { let z = y[i]; for (let j = i + 1; j < k; j += 1) z -= R[i][j] * s[j]; s[i] = z / R[i][i]; }
      const out = Array(n).fill(0); piv.forEach((j, i) => { out[j] = s[i] / sc[j]; }); let res = 0, nb = 0; for (let i = 0; i < m; i += 1) { const e = A[i].reduce((z, w, j) => z + w * out[j], 0) - b[i]; res += e * e; nb += b[i] * b[i]; } return res <= 1e-14 * Math.max(nb, 1e-12) ? out : null;
    }
    return { expProd, biquad, powFactor, xn, rootFrac, euler, rootTrig, trigNeg, prodSum, angles, tanSub, ansatz };
  }

  // ═══ 定積分 ═══
  // 振盪到無窮遠：半週期切段＋反覆平均（Euler 加速）
  function oscQuad(f0, a, w, sq) {
    // sq：相位是 x²，第 i 個零點在 √(iπ/w)；用 x 當變數分段，0 附近才沒有 1/√t 的奇點
    const f = sq ? null : f0; const h = Math.PI / w; let x = a; if (sq) { const sums = []; let s = 0; for (let i = 0; i < 70; i += 1) { s += C.quad(f0, Math.sqrt(a * a + i * h), Math.sqrt(a * a + (i + 1) * h), 4); sums.push(s); } const acc = (n0) => { let t = sums.slice(n0, n0 + 26); while (t.length > 1) t = t.slice(1).map((y, i) => (y + t[i]) / 2); return t[0]; }; const p = acc(20), q = acc(40); return { v: q, err: Math.abs(p - q) }; } const sums = []; let s = 0; for (let i = 0; i < 70; i += 1) { s += C.quad(f, x === 0 ? 1e-12 : x, x + h, 3); x += h; sums.push(s); }
    const acc = (n0) => { let t = sums.slice(n0, n0 + 26); while (t.length > 1) t = t.slice(1).map((y, i) => (y + t[i]) / 2); return t[0]; };
    const p = acc(20), q = acc(40);
    if (Math.abs(p - q) < 1e-7 * Math.max(1, Math.abs(q))) return { v: q, err: Math.abs(p - q) };
    // 不是正負相間（sin² 這種）：尾巴照 1/n 的次方走，用步數加倍外插
    const S = []; for (let i = 70; i < 512; i += 1) { s += C.quad(f, x, x + h, 3); x += h; sums.push(s); } [32, 64, 128, 256, 512].forEach((n) => S.push(sums[n - 1])); let row = S, prev = NaN; for (let j = 1; j < S.length; j += 1) { prev = row[row.length - 1]; row = row.slice(1).map((y, i) => y + (y - row[i]) / (2 ** j - 1)); } return { v: row[0], err: Math.abs(row[0] - prev) };
  }
  // 數值積分：平滑用 tanh-sinh；無窮遠有 sin／cos 用振盪法
  function numeric(g, v, lo, hi) {
    const f = (x) => { const y = ev(g, { [v]: x }); return y; };
    const A = ev(lo, {}), B = ev(hi, {}); const freq = []; let sq = false; const aL = lo.key === mul(NEG, INF).key ? -Infinity : A, bL = hi.key === "oo" ? Infinity : B;
    walk(g, (n) => { if (n.k === "f" && (n.f === "sin" || n.f === "cos")) { const p = poly(n.a, v, 3); if (p && p.length === 2) freq.push(Math.abs(ev(p[1], {}))); if (p && p.length === 3) sq = true; } });
    const decay = Number.isFinite(bL) ? 0 : Math.abs(f(60)) < 1e-18;
    if (bL === Infinity && (freq.length || sq) && !decay) {
      if (sq) { const p = []; walk(g, (n) => { if (n.k === "f" && (n.f === "sin" || n.f === "cos")) p.push(poly(n.a, v, 3)); }); const k = Math.abs(ev(p[0][2], {})); return oscQuad(f, Number.isFinite(aL) ? Math.max(0, aL) : 0, k, true); }
      const w = freq.reduce((a, b) => { let p = a, q = b; for (let i = 0; i < 40 && q > 1e-6; i += 1) [p, q] = [q, p % q]; return p; });
      if (aL === -Infinity) { const l = oscQuad((t) => f(-t), 0, w), r = oscQuad(f, 0, w); return { v: l.v + r.v, err: l.err + r.err }; }
      return oscQuad(f, aL, w);
    }
    if (Number.isFinite(aL) && Number.isFinite(bL) && !freq.length === false) { const p = C.quad(f, aL, bL, 24), q = C.quad(f, aL, bL, 40); if (Math.abs(p - q) < 1e-11 * Math.max(1, Math.abs(q))) return { v: q, err: Math.abs(p - q) }; }
    const n = C.tanhSinh(f, aL, bL);
    // 次方型奇點：(b − x)^(−1/2) 這種，端點附近用距離算才準 → 換元再比一次
    return n;
  }

  function special(H) {
    const g_ = (r) => fn("Gamma", r);
    const z_ = (n) => fn("zeta", rat(n));
    const inf = (x) => x.key === "oo", minf = (x) => x.key === mul(NEG, INF).key;
    const L1 = (title, why, texs, rule = "i.special") => texs.map((t, i) => ({ tex: t, raw: `${rule}${i}${t}`, title: i ? tr("算出來", "Evaluate") : title, why: i ? "" : why, aside: [], rule, ok: null }));
    const out = (val, title, why, formula, extra = [], rule = "i.special") => ({ val, lines: [{ tex: formula, raw: `f${formula}`, title, why, aside: extra, rule, ok: null }, { tex: `=${T(val)}`, raw: T(val), title: tr("代入", "Plug in"), why: tr("把這題的數字代進去。", "Insert this problem's numbers."), aside: [], rule, ok: null }] });
    // 拆成 c·x^s·其餘
    function parts(g, v) { let c = ONE, s = ZERO; const rest = []; facs(g).forEach((f) => { if (!hasSym(f, v)) c = mul(c, f); else if (f.k === "s") s = add(s, ONE); else if (f.k === "^" && f.b.k === "s" && isN(f.e)) s = add(s, f.e); else rest.push(f); }); return { c, s, rest }; }
    const expOf = (f, v) => { if (!(f.k === "^" && !hasSym(f.b, v) && hasSym(f.e, v))) return null; const e = mul(f.e, fn("ln", f.b)); const ms = terms(expand(e)); if (ms.length !== 1) return null; const { c, s, rest } = parts(ms[0], v); return rest.length || !isN(s) || s.n <= 0n ? null : { k: c, p: s }; };
    const trig1 = (f, v, n) => (f.k === "f" && f.f === n ? lin0(f.a, v) : null);
    const bin = (f, v) => { // c + a·x^p
      if (f.k !== "+" || f.a.length !== 2) return null; const n = f.a.find((t) => !hasSym(t, v)), t = f.a.find((y) => hasSym(y, v)); if (!n || !t) return null; const q = parts(t, v); return q.rest.length || q.s.n <= 0n ? null : { c: n, a: q.c, p: q.s }; };
    const beta = (a, b) => div(mul(g_(a), g_(b)), g_(add(a, b)));
    const even = (g, v) => C.same(substVar(g, v, neg(V(v))), g, v, 1e-9) || sameBoth(g, v, 1); const odd = (g, v) => sameBoth(g, v, -1);
    const sameBoth = (g, v, s) => [0.31, 0.77, 1.4, 2.6].every((p) => { const a = ev(g, { [v]: p }), b = ev(g, { [v]: -p }); return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - s * b) < 1e-9 * Math.max(1, Math.abs(a)); });

    function solve(g, v, lo, hi, depth, nv) {
      if (depth > 4) return null;
      const LIST = [symmetric, gammaType, gaussLinear, betaType, bosons, dirichlet, frullani, laplace, fourier, trigPeriod, logTrig, logs, algebraLog, fresnel, dilog, termwise, reduceTrig, inversion, angle, scaleTerm];
      for (const f of LIST) { let r = null; try { r = f(g, v, lo, hi, depth, nv); } catch (e) { if (!(e instanceof C.Undefined) && !(e instanceof RangeError)) throw e; } if (!r) continue; const a = ev(r.val, {}); if (!Number.isFinite(a)) continue; const n = nv === undefined || nv === null ? safe(g, v, lo, hi) : nv; if (n !== null && Math.abs(a - n) < 2e-6 * Math.max(1, Math.abs(n)) + 1e-9) return r; }
      return null;
    }
    const safe = (g, v, lo, hi) => { const q = numeric(g, v, lo, hi); return q.err < 1e-6 * Math.max(1, Math.abs(q.v)) ? q.v : null; };
    // 子問題：先反導函數，再技巧
    function inner(g, v, lo, hi, depth) { const d = H.ftc(g, v, lo, hi); if (d) return d; return solve(g, v, lo, hi, depth + 1, null); }

    function symmetric(g, v, lo, hi, depth) {
      if (!eq(lo, neg(hi)) && !(minf(lo) && inf(hi))) return null;
      if (odd(g, v)) return out(ZERO, tr("奇函數，對稱區間", "Odd on a symmetric interval"), tr("左右兩半一正一負，剛好抵消。", "The halves cancel."), `f(-${v})=-f(${v})`);
      if (even(g, v)) { const r = inner(g, v, ZERO, hi, depth); if (!r) return null; const val = expand(mul(TWO, r.val)); return { val, lines: [{ tex: `=2${T(I(g, v, ZERO, hi))}`, raw: "even", title: tr("偶函數：只算一半", "Even: do one half"), why: tr("左右對稱，算右半邊乘 2。", "Symmetric, so double the right half."), aside: [], rule: "i.king", ok: null }, ...r.lines, { tex: `=${T(val)}`, raw: `ev${T(val)}`, title: tr("乘回 2", "Double it"), why: "", aside: [], rule: "i.king", ok: null }] }; }
      const h = H.fold(add(g, substVar(g, v, neg(V(v)))), g, v); if (h) { const r = inner(h, v, ZERO, hi, depth); if (r) return { val: r.val, lines: [{ tex: `=${T(I(h, v, ZERO, hi))}`, raw: "fold", title: tr("左右對折", "Fold at zero"), why: tr("把 −x 那半邊翻過來加在一起，難的部分消掉。", "Add the mirrored half; the hard part cancels."), aside: [`f(${v})+f(-${v})=${T(h)}`], rule: "i.king", ok: null }, ...r.lines] }; }
      return null;
    }
    function gammaType(g, v, lo, hi) {
      if (!is(lo, 0) || !inf(hi)) return null; const { c, s, rest } = parts(g, v); if (rest.length !== 1) return null; const e = expOf(rest[0], v); if (!e || ev(e.k, {}) >= 0 || num(s) <= -1) return null;
      const a = neg(e.k), r = div(add(s, ONE), e.p); const val = mul(c, g_(r), pow(a, neg(r)), pow(e.p, NEG));
      const vt = v; return out(val, tr("Gamma 函數", "Gamma function"), tr("令 t = 指數那一塊，就是 Γ 的定義。", "Let t be the exponent; this is the definition of Γ."), `\\int_0^\\infty ${vt}^{s}e^{-a${vt}^{p}}d${vt}=\\frac{\\Gamma\\left(\\frac{s+1}{p}\\right)}{p\\,a^{(s+1)/p}}`, [`s=${T(s)},\\ a=${T(a)},\\ p=${T(e.p)}`, `\\Gamma\\left(${T(r)}\\right)=${T(g_(r))}`]);
    }
    function gaussLinear(g, v, lo, hi) {
      if (!minf(lo) || !inf(hi)) return null; const { c, s, rest } = parts(g, v); if (!is(s, 0) || rest.length !== 1) return null; const f = rest[0]; if (!(f.k === "^" && eq(f.b, E))) return null; const p = poly(f.e, v, 3); if (!p || p.length !== 3 || ev(p[2], {}) >= 0) return null; const a = neg(p[2]); const top = expand(add(p[0], div(mul(p[1], p[1]), mul(rat(4), a))));
      return out(mul(c, pow(E, top), sqrt(div(PI, a))), tr("高斯積分：先配方", "Gaussian: complete the square"), tr("配方之後平移不影響整條數線上的積分。", "After completing the square, the shift doesn't matter."), "\\int_{-\\infty}^{\\infty}e^{-a(x-h)^2}dx=\\sqrt{\\frac{\\pi}{a}}", [`${T(f.e)}=-${T(a)}\\left(x-${T(div(p[1], mul(TWO, a)))}\\right)^2+${T(top)}`]);
    }
    function betaType(g, v, lo, hi) {
      const { c, s, rest } = parts(g, v);
      if (is(lo, 0) && is(hi, 1) && rest.length === 1) { const f = rest[0]; const b = f.k === "^" && isN(f.e) ? bin(f.b, v) : bin(f, v); const e = f.k === "^" ? f.e : ONE; if (b && is(b.c, 1) && is(b.a, -1) && num(e) > -1 && num(s) > -1) { const A = div(add(s, ONE), b.p), B = add(e, ONE); return out(mul(c, div(beta(A, B), b.p)), tr("Beta 函數", "Beta function"), tr("x 的次方乘 (1 − xᵖ) 的次方，在 [0, 1] 上就是 Beta。", "A power of x times a power of (1 − xᵖ) on [0, 1] is a Beta function."), "\\int_0^1x^{a-1}(1-x)^{b-1}dx=\\frac{\\Gamma(a)\\Gamma(b)}{\\Gamma(a+b)}", [`a=${T(A)},\\ b=${T(B)}`]); } }
      // 根號合在一起 √(x(1−x))
      if (is(lo, 0) && inf(hi) && rest.length === 1) { const f = rest[0]; const b = f.k === "^" && isN(f.e) && f.e.n < 0n ? bin(f.b, v) : null; if (b && posC(b.c) && posC(b.a)) { const m = neg(f.e), A = div(add(s, ONE), b.p), B = sub(m, A); if (num(A) > 0 && num(B) > 0) { const k = mul(pow(b.c, neg(m)), pow(div(b.c, b.a), A), pow(b.p, NEG)); const refl = is(m, 1); const val = mul(c, k, refl ? div(PI, fn("sin", mul(PI, A))) : beta(A, B)); return out(val, tr("Beta 函數（到無窮遠）", "Beta function on [0, ∞)"), refl ? tr("令 t = xᵖ，再用餘元公式 Γ(a)Γ(1−a) = π/sin πa。", "Let t = xᵖ and use the reflection formula.") : tr("令 t = xᵖ 就是 Beta 的另一種寫法。", "Let t = xᵖ."), refl ? "\\int_0^\\infty\\frac{x^{s}}{1+x^{p}}dx=\\frac{\\pi/p}{\\sin\\left(\\pi\\frac{s+1}{p}\\right)}" : "\\int_0^\\infty\\frac{t^{a-1}}{(1+t)^{a+b}}dt=\\frac{\\Gamma(a)\\Gamma(b)}{\\Gamma(a+b)}", [`s=${T(s)},\\ p=${T(b.p)},\\ \\frac{s+1}{p}=${T(A)}`]); } } }
      if (is(lo, 0) && (eq(hi, mul(HALF, PI)) || eq(hi, PI)) && is(s, 0)) {
        let a = ZERO, b = ZERO, ok = true; rest.forEach((f) => { const [w, e] = f.k === "^" && isN(f.e) ? [f.b, f.e] : [f, ONE]; if (w.k === "f" && w.a.k === "s" && w.f === "sin") a = add(a, e); else if (w.k === "f" && w.a.k === "s" && w.f === "cos") b = add(b, e); else if (w.k === "f" && w.a.k === "s" && w.f === "tan") { a = add(a, e); b = sub(b, e); } else ok = false; });
        if (ok && rest.length && isN(a) && isN(b) && num(a) > -1 && num(b) > -1 && (Math.abs(num(a)) + Math.abs(num(b)) >= 4 || !isInt(a) || !isInt(b))) { const full = eq(hi, PI); if (full && !(isInt(b) && b.n % 2n === 0n)) return null; return out(mul(c, full ? ONE : HALF, beta(div(add(a, ONE), TWO), div(add(b, ONE), TWO))), tr("Wallis／Beta 公式", "Wallis / Beta formula"), tr("sin、cos 的次方在 [0, π/2] 上有現成公式，不用一次一次降次。", "Powers of sin and cos on [0, π/2] have a closed formula."), "\\int_0^{\\pi/2}\\sin^{m}x\\cos^{n}x\\,dx=\\frac{\\Gamma\\left(\\frac{m+1}{2}\\right)\\Gamma\\left(\\frac{n+1}{2}\\right)}{2\\,\\Gamma\\left(\\frac{m+n}{2}+1\\right)}", [`m=${T(a)},\\ n=${T(b)}`]); }
      }
      return null;
    }
    // x^s/(e^{ax} ∓ 1)、x^s/sinh、ln^n/(1 ∓ x)
    function bosons(g, v, lo, hi) {
      const { c, s, rest } = parts(g, v);
      if (is(lo, 0) && inf(hi) && rest.length === 1 && isInt(s) && s.n >= 1n) {
        const f = rest[0]; if (!(f.k === "^" && is(f.e, -1))) return null; const n = s.n + 1n; const G = g_(rat(n));
        if (f.b.k === "+" && f.b.a.length === 2) { const t = f.b.a.find((y) => hasSym(y, v)), k = f.b.a.find((y) => !hasSym(y, v)); if (t && k && (is(k, 1) || is(k, -1)) && t.k === "^" && eq(t.b, E)) { const a = lin0(t.e, v); if (!a || !posC(a)) return null; const fermi = is(k, 1); const val = mul(c, G, z_(n), fermi ? sub(ONE, pow(TWO, rat(1n - n))) : ONE, pow(a, rat(-n))); return out(val, tr("展開成幾何級數", "Expand as a geometric series"), tr("1/(eᵃˣ ∓ 1) = e⁻ᵃˣ ± e⁻²ᵃˣ＋…，逐項積分得到 ζ。", "Expand in e⁻ᵃˣ and integrate term by term to get ζ."), fermi ? "\\int_0^\\infty\\frac{x^{n-1}}{e^{ax}+1}dx=\\left(1-2^{1-n}\\right)\\frac{\\Gamma(n)\\zeta(n)}{a^n}" : "\\int_0^\\infty\\frac{x^{n-1}}{e^{ax}-1}dx=\\frac{\\Gamma(n)\\zeta(n)}{a^n}", [`n=${n},\\ a=${T(a)}`, `\\zeta(${n})=${T(z_(n))}`]); } }
        if (f.b.k === "f" && f.b.f === "sinh") { const a = lin0(f.b.a, v); if (a && posC(a)) return out(mul(c, TWO, sub(ONE, pow(TWO, rat(-n))), G, z_(n), pow(a, rat(-n))), tr("展開成幾何級數", "Expand as a geometric series"), tr("1/sinh = 2(e⁻ˣ＋e⁻³ˣ＋…)。", "1/sinh = 2(e⁻ˣ+e⁻³ˣ+…)."), "\\int_0^\\infty\\frac{x^{n-1}}{\\sinh ax}dx=2\\left(1-2^{-n}\\right)\\frac{\\Gamma(n)\\zeta(n)}{a^n}", [`n=${n}`]); }
      }
      if (is(lo, 0) && is(hi, 1) && rest.length === 2 && num(s) === 0) {
        const l = rest.find((f) => (f.k === "f" && f.f === "ln" && f.a.k === "s") || (f.k === "^" && f.b.k === "f" && f.b.f === "ln" && f.b.a.k === "s" && isInt(f.e) && f.e.n > 0n)), q = rest.find((f) => f !== l); if (!l || !(q.k === "^" && is(q.e, -1))) return null; const n = l.k === "f" ? 1n : l.e.n; const b = bin(q.b, v); if (!b) return null; const r0 = div(b.a, b.c); if (!is(r0, 1) && !is(r0, -1)) return null; const p = b.p; const sg = n % 2n ? NEG : ONE; const cc = div(c, b.c); const N = n + 1n;
        if (is(p, 1)) return out(mul(cc, sg, g_(rat(N)), z_(N), is(r0, 1) ? sub(ONE, pow(TWO, rat(-n))) : ONE), tr("展開成幾何級數", "Expand as a geometric series"), tr("1/(1 ∓ x) 展開，逐項積 xᵏ lnⁿx，加起來是 ζ。", "Expand 1/(1 ∓ x), integrate xᵏ lnⁿx, and sum to ζ."), "\\int_0^1x^k\\ln^n x\\,dx=\\frac{(-1)^n\\,n!}{(k+1)^{n+1}}", [`n=${n}`, `\\zeta(${N})=${T(z_(N))}`]);
        if (is(p, 2) && is(r0, -1)) return out(mul(cc, sg, g_(rat(N)), z_(N), sub(ONE, pow(TWO, rat(-N)))), tr("展開成幾何級數", "Expand as a geometric series"), tr("只剩奇數項的 ζ。", "Only the odd terms of ζ remain."), "\\int_0^1x^{2k}\\ln^n x\\,dx=\\frac{(-1)^n\\,n!}{(2k+1)^{n+1}}", [`n=${n}`]);
      }
      return null;
    }
    function dirichlet(g, v, lo, hi) {
      if (!is(lo, 0) || !inf(hi)) return null; const { c, s, rest } = parts(g, v);
      if (is(s, -1) && rest.length === 1) { const k = trig1(rest[0], v, "sin"); if (k) return out(mul(c, HALF, PI), tr("Dirichlet 積分", "Dirichlet integral"), tr("把 1/x 寫成 ∫₀^∞ e^{−xt}dt，換序之後只剩 arctan。", "Write 1/x as ∫₀^∞ e^{−xt}dt and swap the order."), "\\int_0^\\infty\\frac{\\sin ax}{x}dx=\\int_0^\\infty\\frac{a}{t^2+a^2}dt=\\frac{\\pi}{2}\\quad(a>0)", [`a=${T(k)}`]); }
      if (is(s, -2) && rest.length === 1) { const f = rest[0]; if (f.k === "^" && is(f.e, 2)) { const k = trig1(f.b, v, "sin"); if (k) return out(mul(c, HALF, PI, k), tr("分部，變回 Dirichlet", "Parts, then Dirichlet"), tr("令 u = sin²、dv = dx/x²，剩下 sin(2ax)/x。", "Integrate by parts; what's left is sin(2ax)/x."), "\\int_0^\\infty\\frac{\\sin^2 ax}{x^2}dx=a\\int_0^\\infty\\frac{\\sin 2ax}{x}dx=\\frac{\\pi a}{2}", [`a=${T(k)}`]); }
        if (f.k === "+" && f.a.length === 2) { const n = f.a.find(isN), t = f.a.find((y) => !isN(y)); if (n && t) { const [q, w] = split(t); const k = trig1(w, v, "cos"); if (k && is(add(n, q), 0)) return out(mul(c, n, HALF, PI, k), tr("分部，變回 Dirichlet", "Parts, then Dirichlet"), tr("分部一次剩下 sin(ax)/x。", "One round of parts leaves sin(ax)/x."), "\\int_0^\\infty\\frac{1-\\cos ax}{x^2}dx=a\\int_0^\\infty\\frac{\\sin ax}{x}dx=\\frac{\\pi a}{2}", [`a=${T(k)}`]); } } }
      if (is(s, -1) && rest.length === 2) { const a = trig1(rest[0], v, "sin"), b = trig1(rest[1], v, "sin"); if (a && b && !eq(a, b)) return out(mul(c, HALF, fn("ln", H.absC(div(add(a, b), sub(a, b))))), tr("積化和差，再用 Frullani", "Product to sum, then Frullani"), tr("變成兩個 cos 的差除以 x。", "It becomes a difference of cosines over x."), "\\int_0^\\infty\\frac{\\cos px-\\cos qx}{x}dx=\\ln\\frac{q}{p}", [`p=${T(H.absC(sub(a, b)))},\\ q=${T(add(a, b))}`]); }
      return null;
    }
    function frullani(g, v, lo, hi) {
      const gg = expand(mul(g, V(v)));
      if (is(lo, 0) && inf(hi) && gg.k === "+" && gg.a.length === 2) {
        const [p, q] = gg.a; const coefs = (t) => { const o = []; walk(t, (n) => { const u = n.k === "f" ? lin0(n.a, v) : n.k === "^" && hasSym(n.e, v) ? lin0(n.e, v) : null; if (u) o.push(u); }); return o; }; const a = coefs(p)[0], b = coefs(q)[0]; if (!a || !b) return null; const r = div(b, a); if (!posC(r)) return null;
        if (!C.same(substVar(p, v, mul(r, V(v))), neg(q), v, 1e-9)) return null; const f0 = H.lim(p, v, ZERO, 1); let fi = H.lim(p, v, INF, 0); if (!fi) { let o = false; walk(p, (n) => { if (n.k === "f" && (n.f === "cos" || n.f === "sin")) o = true; }); if (o) fi = ZERO; } if (!f0 || !fi) return null;
        return out(mul(sub(f0, fi), fn("ln", r)), tr("Frullani 積分", "Frullani integral"), tr("同一個函數、兩種縮放相減再除以 x：只看頭尾的值。", "Same function at two scales, over x: only the end values matter."), "\\int_0^\\infty\\frac{f(ax)-f(bx)}{x}dx=\\left(f(0)-f(\\infty)\\right)\\ln\\frac{b}{a}", [`\\frac{b}{a}=${T(r)},\\ f(0)=${T(f0)},\\ f(\\infty)=${T(fi)}`]);
      }
      if (is(lo, 0) && is(hi, 1)) { const h = expand(mul(g, fn("ln", V(v)))); if (h.k === "+" && h.a.length === 2) { const ps = h.a.map((t) => parts(t, v)); if (ps.every((p) => !p.rest.length && num(p.s) > -1) && is(add(ps[0].c, ps[1].c), 0)) return out(mul(ps[0].c, fn("ln", div(add(ps[0].s, ONE), add(ps[1].s, ONE)))), tr("對參數積分（Feynman）", "Feynman's trick"), tr("xᵃ/ln x 對 a 微分，ln x 就消掉了。", "Differentiate xᵃ/ln x in a and the log disappears."), "\\int_0^1\\frac{x^a-x^b}{\\ln x}dx=\\int_b^a\\frac{dt}{t+1}=\\ln\\frac{a+1}{b+1}", [`a=${T(ps[0].s)},\\ b=${T(ps[1].s)}`]); } }
      return null;
    }
    function laplace(g, v, lo, hi) {
      if (!is(lo, 0) || !inf(hi)) return null; const { c, s, rest } = parts(g, v); const ei = rest.findIndex((f) => { const e = expOf(f, v); return e && is(e.p, 1) && ev(e.k, {}) < 0; }); if (ei < 0 || rest.length !== 2) return null; const a = neg(expOf(rest[ei], v).k), f = rest[1 - ei];
      if (is(s, -1)) { const b = trig1(f, v, "sin"); if (b) return out(mul(c, fn("atan", div(b, a))), tr("對參數微分（Feynman）", "Feynman's trick"), tr("對 b 微分，1/x 消掉，積完再積回 b。", "Differentiate in b to remove 1/x, then integrate back."), "\\int_0^\\infty e^{-ax}\\frac{\\sin bx}{x}dx=\\arctan\\frac{b}{a}", [`a=${T(a)},\\ b=${T(b)}`]);
        if (f.k === "+" && f.a.length === 2) { const n = f.a.find(isN), t = f.a.find((y) => !isN(y)); if (n && t) { const [q, w] = split(t); const k = trig1(w, v, "cos"); if (k && is(add(n, q), 0)) return out(mul(c, n, HALF, fn("ln", add(ONE, div(mul(k, k), mul(a, a))))), tr("對參數微分（Feynman）", "Feynman's trick"), tr("對 b 微分得到 ∫e⁻ᵃˣ sin bx，積回來。", "Differentiate in b, then integrate back."), "\\int_0^\\infty e^{-ax}\\frac{1-\\cos bx}{x}dx=\\frac12\\ln\\left(1+\\frac{b^2}{a^2}\\right)", [`a=${T(a)},\\ b=${T(k)}`]); } } }
      if (is(s, 0) && f.k === "f" && f.f === "ln" && f.a.k === "s") return out(neg(mul(c, div(add(V("gam"), fn("ln", a)), a))), tr("Γ 函數的導數", "Derivative of Γ"), tr("∫xˢe⁻ˣ 對 s 微分，Γ′(1) = −γ。", "Differentiate ∫xˢe⁻ˣ in s; Γ′(1) = −γ."), "\\int_0^\\infty e^{-ax}\\ln x\\,dx=-\\frac{\\gamma+\\ln a}{a}", [`a=${T(a)}`, "\\gamma\\approx 0.5772"]);
      return null;
    }
    function fourier(g, v, lo, hi) {
      const half = is(lo, 0) && inf(hi), full = minf(lo) && inf(hi); if (!half && !full) return null; const { c, s, rest } = parts(g, v); if (rest.length !== 2) return null; const t = rest.find((f) => f.k === "f" && (f.f === "sin" || f.f === "cos")), q = rest.find((f) => f !== t); if (!t || !(q.k === "^" && is(q.e, -1))) return null; const b = bin(q.b, v); if (!b || !is(b.p, 2) || !posC(b.c) || !posC(b.a)) return null; const k = lin0(t.a, v); if (!k || !posC(k)) return null; const m = sqrt(div(b.c, b.a)); const dec = pow(E, neg(mul(k, m))); const w = full ? ONE : HALF;
      if (t.f === "cos" && is(s, 0)) return out(mul(c, w, div(PI, mul(b.a, m)), dec), tr("Fourier 型積分（留數）", "Fourier-type integral"), tr("上半平面的極點在 i·m，留數給出 e^{−am}。", "The pole at i·m gives e^{−am}."), "\\int_{-\\infty}^{\\infty}\\frac{\\cos ax}{x^2+m^2}dx=\\frac{\\pi}{m}e^{-am}", [`a=${T(k)},\\ m=${T(m)}`]);
      if (t.f === "sin" && is(s, 1)) return out(mul(c, w, div(PI, b.a), dec), tr("Fourier 型積分（留數）", "Fourier-type integral"), tr("對 cos 那一型的參數微分就得到。", "Differentiate the cosine version in a."), "\\int_{-\\infty}^{\\infty}\\frac{x\\sin ax}{x^2+m^2}dx=\\pi e^{-am}", [`a=${T(k)},\\ m=${T(m)}`]);
      return null;
    }
    function trigPeriod(g, v, lo, hi, depth) {
      const full = is(lo, 0) && eq(hi, mul(TWO, PI)), half = is(lo, 0) && eq(hi, PI), sym2 = eq(lo, neg(PI)) && eq(hi, PI); if (!full && !half && !sym2) return null; const { c, s, rest } = parts(g, v); if (!is(s, 0)) return null; const ab = (f) => { if (f.k !== "+" || f.a.length !== 2) return null; const n = f.a.find((y) => !hasSym(y, v)), t = f.a.find((y) => hasSym(y, v)); if (!n || !t) return null; const [q, w] = split(t); if (w.k !== "f" || !["sin", "cos"].includes(w.f) || w.a.k !== "s" || (half && w.f === "sin")) return null; return { a: n, b: q, f: w }; };
      const k = half ? ONE : TWO;
      if (rest.length === 1 && rest[0].k === "^" && is(rest[0].e, -1)) { const z = ab(rest[0].b); if (z && posC(sub(z.a, H.absC(z.b)))) return out(mul(c, k, div(PI, sqrt(sub(mul(z.a, z.a), mul(z.b, z.b))))), tr("一整個週期的 1/(a + b cos)", "1/(a + b cos) over a period"), tr("t = tan(x/2)，整段變成 arctan 的全程。", "t = tan(x/2) turns it into a full arctan."), "\\int_0^{2\\pi}\\frac{dx}{a+b\\cos x}=\\frac{2\\pi}{\\sqrt{a^2-b^2}}", [`a=${T(z.a)},\\ b=${T(z.b)}`]); }
      if (rest.length === 2) { const q = rest.find((f) => f.k === "^" && is(f.e, -1)), t = rest.find((f) => f !== q); const z = q && ab(q.b); if (z && t.key === z.f.key) { const r = inner(pow(q.b, NEG), v, lo, hi, depth); if (!r) return null; const len = sub(hi, lo); const val = expand(mul(c, div(sub(len, mul(z.a, r.val)), z.b))); return { val, lines: [{ tex: `${T(g)}=\\frac{1}{${T(z.b)}}\\left(1-\\frac{${T(z.a)}}{${T(q.b)}}\\right)`, raw: "split", title: tr("先拆開", "Split first"), why: tr("分子湊成分母減常數。", "Write the numerator as denominator minus a constant."), aside: [], rule: "i.algebra", ok: null }, ...r.lines, { tex: `=${T(val)}`, raw: T(val), title: tr("合起來", "Combine"), why: "", aside: [], rule: "i.special", ok: null }] }; } }
      if (rest.length === 1 && rest[0].k === "f" && rest[0].f === "ln") { const z = ab(rest[0].a); if (z && posC(sub(z.a, H.absC(z.b)))) return out(mul(c, k, PI, fn("ln", div(add(z.a, sqrt(sub(mul(z.a, z.a), mul(z.b, z.b)))), TWO))), tr("對參數微分（Feynman）", "Feynman's trick"), tr("對 a 微分變成 1/(a + b cos)，積回來。", "Differentiate in a, use 1/(a + b cos), integrate back."), "\\int_0^{\\pi}\\ln(a+b\\cos x)dx=\\pi\\ln\\frac{a+\\sqrt{a^2-b^2}}{2}", [`a=${T(z.a)},\\ b=${T(z.b)}`]); }
      return null;
    }
    function logTrig(g, v, lo, hi) {
      const { c, s, rest } = parts(g, v); if (!is(s, 0) || rest.length !== 1 || !is(lo, 0)) return null; const f = rest[0]; if (f.k !== "f" || f.f !== "ln" || f.a.k !== "f" || f.a.a.k !== "s") return null; const n = f.a.f; const l2 = fn("ln", TWO);
      if ((n === "sin" || n === "cos") && eq(hi, mul(HALF, PI))) return out(neg(mul(c, HALF, PI, l2)), tr("Euler 的 ln sin 積分", "Euler's log-sine integral"), tr("x → π/2 − x 相加得 ln sin cos = ln(½ sin 2x)，原積分又出現，移項解出。", "Add the version with x → π/2 − x: ln(½ sin 2x) brings the integral back."), "2I=\\int_0^{\\pi/2}\\ln\\frac{\\sin 2x}{2}dx=I-\\frac{\\pi}{2}\\ln 2");
      if (n === "sin" && eq(hi, PI)) return out(neg(mul(c, PI, l2)), tr("Euler 的 ln sin 積分", "Euler's log-sine integral"), tr("對 π/2 對稱，是 [0, π/2] 的兩倍。", "Symmetric about π/2: twice the half-range value."), "\\int_0^{\\pi/2}\\ln\\sin x\\,dx=-\\frac{\\pi}{2}\\ln 2");
      if (n === "tan" && eq(hi, mul(HALF, PI))) return out(ZERO, tr("對稱抵消", "Cancels by symmetry"), tr("x → π/2 − x 把 ln tan 變號。", "x → π/2 − x flips the sign of ln tan."), "\\ln\\tan\\left(\\tfrac{\\pi}{2}-x\\right)=-\\ln\\tan x");
      return null;
    }
    function logs(g, v, lo, hi) {
      if (!is(lo, 0) || !inf(hi)) return null; const { c, s, rest } = parts(g, v); if (!is(s, 0) || rest.length !== 2) return null; const l = rest.find((f) => f.k === "f" && f.f === "ln" && f.a.k === "s"), q = rest.find((f) => f !== l); if (!l || !(q.k === "^" && isInt(q.e) && q.e.n < 0n)) return null; const b = bin(q.b, v); if (!b || !is(b.p, 2) || !posC(b.c)) return null; const m = sqrt(div(b.c, b.a));
      if (is(q.e, -1)) return out(mul(c, div(mul(PI, fn("ln", m)), mul(TWO, m, b.a))), tr("換元 x = m·t，再用倒代換", "Scale, then invert"), tr("x = mt 之後 ln x = ln m + ln t，ln t 那塊用 t → 1/t 抵消成 0。", "With x = mt, the ln t part cancels under t → 1/t."), "\\int_0^\\infty\\frac{\\ln x}{x^2+m^2}dx=\\frac{\\pi\\ln m}{2m}", [`m=${T(m)}`]);
      if (is(q.e, -2) && is(m, 1)) return out(neg(mul(c, div(PI, mul(rat(4), b.a, b.a)))), tr("對參數微分", "Differentiate in a parameter"), tr("∫xˢ/(1+x²)² 對 s 微分，在 s = 0 取值。", "Differentiate ∫xˢ/(1+x²)² in s at 0."), "\\int_0^\\infty\\frac{\\ln x}{(1+x^2)^2}dx=-\\frac{\\pi}{4}");
      return null;
    }
    // x^s lnⁿ x 在 [0, 1]（含 s 是分數）
    function algebraLog(g, v, lo, hi) { if (!is(lo, 0) || !is(hi, 1)) return null; const { c, s, rest } = parts(g, v); if (rest.length !== 1) return null; const f = rest[0]; const n = f.k === "f" && f.f === "ln" && f.a.k === "s" ? 1n : f.k === "^" && f.b.k === "f" && f.b.f === "ln" && f.b.a.k === "s" && isInt(f.e) && f.e.n > 0n ? f.e.n : 0n; if (!n || num(s) <= -1) return null; return out(mul(c, n % 2n ? NEG : ONE, g_(rat(n + 1n)), pow(add(s, ONE), rat(-n - 1n))), tr("對參數微分 n 次", "Differentiate n times in a parameter"), tr("∫₀¹xˢdx = 1/(s+1)，對 s 每微一次就多一個 ln x。", "Each derivative in s brings down a ln x."), "\\int_0^1x^s\\ln^nx\\,dx=\\frac{(-1)^n\\,n!}{(s+1)^{n+1}}", [`s=${T(s)},\\ n=${n}`]); }
    function fresnel(g, v, lo, hi) { if (!inf(hi) || !(is(lo, 0) || minf(lo))) return null; const { c, s, rest } = parts(g, v); if (!is(s, 0) || rest.length !== 1) return null; const f = rest[0]; if (f.k !== "f" || !["sin", "cos"].includes(f.f)) return null; const p = poly(f.a, v, 3); if (!p || p.length !== 3 || !is(p[0], 0) || !is(p[1], 0) || !posC(p[2])) return null; return out(mul(c, is(lo, 0) ? HALF : ONE, sqrt(div(PI, mul(TWO, p[2])))), tr("Fresnel 積分", "Fresnel integral"), tr("把高斯積分的 a 換成虛數，取實部與虛部。", "Take the Gaussian integral with imaginary a."), "\\int_0^\\infty\\sin(ax^2)dx=\\int_0^\\infty\\cos(ax^2)dx=\\frac12\\sqrt{\\frac{\\pi}{2a}}", [`a=${T(p[2])}`]); }
    function dilog(g, v, lo, hi) { if (!is(lo, 0) || !is(hi, 1)) return null; const { c, s, rest } = parts(g, v); if (!is(s, -1) || rest.length !== 1 || rest[0].k !== "f" || rest[0].f !== "ln") return null; const b = bin(rest[0].a, v); if (!b || !is(b.c, 1) || !is(b.p, 1)) return null; const P = pow(PI, TWO); if (is(b.a, 1)) return out(mul(c, div(P, rat(12))), tr("ln 展開成級數", "Expand the log"), tr("逐項除以 x 再積，得到交錯的 Σ1/n²。", "Divide by x and integrate term by term: an alternating Σ1/n²."), "\\int_0^1\\frac{\\ln(1+x)}{x}dx=\\sum_{n\\ge1}\\frac{(-1)^{n-1}}{n^2}=\\frac{\\pi^2}{12}"); if (is(b.a, -1)) return out(neg(mul(c, div(P, rat(6)))), tr("ln 展開成級數", "Expand the log"), tr("逐項除以 x 再積，得到 Σ1/n²。", "Term by term: Σ1/n²."), "\\int_0^1\\frac{\\ln(1-x)}{x}dx=-\\sum_{n\\ge1}\\frac1{n^2}=-\\frac{\\pi^2}{6}"); return null; }
    // sin、cos 的乘積與次方先化成和
    function reduceTrig(g, v, lo, hi, depth) {
      let n = 0; const list = []; const rest = []; facs(g).forEach((f) => { const [b, e] = f.k === "^" && isInt(f.e) && f.e.n > 0n ? [f.b, Number(f.e.n)] : [f, 1]; if (b.k === "f" && (b.f === "sin" || b.f === "cos") && lin0(b.a, v)) { n += e; for (let i = 0; i < e; i += 1) list.push(b); } else rest.push(f); }); if (n < 2 || n > 6 || !rest.length) return null;
      let acc = list[0]; for (const b of list.slice(1)) acc = expand(add(terms(acc).map((t) => { const p = facs(t).find((y) => y.k === "f" && (y.f === "sin" || y.f === "cos")); if (!p) return mul(t, b); const o = mul(facs(t).filter((y) => y !== p)); const s1 = expand(add(p.a, b.a)), d1 = expand(sub(p.a, b.a)); const r = p.f === "sin" && b.f === "sin" ? sub(fn("cos", d1), fn("cos", s1)) : p.f === "cos" && b.f === "cos" ? add(fn("cos", d1), fn("cos", s1)) : p.f === "sin" ? add(fn("sin", s1), fn("sin", d1)) : sub(fn("sin", s1), fn("sin", d1)); return mul(HALF, o, r); })));
      const h = expand(mul(acc, ...rest)); if (h.key === g.key) return null; const r = solve(h, v, lo, hi, depth + 1, null); if (!r) return null; return { val: r.val, lines: [{ tex: `=${T(I(h, v, lo, hi))}`, raw: "rt", title: tr("積化和差", "Product to sum"), why: tr("先把三角函數的乘積化成和。", "Turn the trig product into a sum."), aside: [], rule: "i.trig", ok: null }, ...r.lines] };
    }
    // 一項一項都會
    function termwise(g, v, lo, hi, depth) { const e = expand(g); if (e.k !== "+" || e.a.length > 5) return null; const rs = []; for (const t of e.a) { const n = safe(t, v, lo, hi); if (n === null) return null; const r = inner(t, v, lo, hi, depth); if (!r) return null; rs.push(r); } const val = expand(add(rs.map((r) => r.val))); return { val, lines: [{ tex: `=${e.a.map((t) => T(I(t, v, lo, hi))).join("+")}`, raw: "tw", title: tr("拆開一項一項積", "Term by term"), why: tr("每一項都各自收斂，可以拆。", "Each term converges on its own."), aside: [], rule: "i.sum", ok: null }, ...rs.flatMap((r) => r.lines), { tex: `=${T(val)}`, raw: T(val), title: tr("加起來", "Add up"), why: "", aside: [], rule: "i.sum", ok: null }] }; }
    // x → 1/x
    function inversion(g, v, lo, hi, depth) {
      if (!is(lo, 0) || !inf(hi)) return null; const g2 = div(substVar(g, v, pow(V(v), NEG)), pow(V(v), TWO)); if (C.same(g, neg(g2), v, 1e-8)) return out(ZERO, tr("倒代換抵消", "Cancels under x → 1/x"), tr("換 x → 1/x 之後變成自己的負號。", "The substitution x → 1/x flips the sign."), `I=-I`);
      const h = H.fold(add(g, g2), g, v); if (!h || size(h) >= size(g)) return null; const r = inner(h, v, lo, hi, depth); if (!r) return null; const val = expand(mul(HALF, r.val)); return { val, lines: [{ tex: `2I=${T(I(h, v, lo, hi))}`, raw: "inv", title: tr("倒代換 x → 1/x，兩條相加", "Substitute x → 1/x and add"), why: tr("換完跟原來相加，難的因子消掉。", "Adding the two versions removes the hard factor."), aside: [`${v}\\to\\frac1${v}`], rule: "i.king", ok: null }, ...r.lines, { tex: `I=${T(val)}`, raw: T(val), title: tr("除以 2", "Halve it"), why: "", aside: [], rule: "i.king", ok: null }] };
    }
    // x = tan t、x = sin t 之後再試
    function angle(g, v, lo, hi, depth) {
      if (depth > 1 || !is(lo, 0)) return null; const t = v === "t" ? "s" : "t", U = V(t); const list = [];
      const has = (f) => { let o = false; walk(g, (n) => { if (n.k === "^" && f(n)) o = true; }); return o; };
      if ((is(hi, 1) || inf(hi)) && has((n) => n.b.k === "+" && is(n.e, -1) && C.same(n.b, add(ONE, pow(V(v), TWO)), v))) list.push(["tan", inf(hi) ? mul(HALF, PI) : mul(rat(1, 4), PI)]);
      if (is(hi, 1) && has((n) => n.b.k === "+" && isN(n.e) && n.e.d === 2n && C.same(n.b, sub(ONE, pow(V(v), TWO)), v))) list.push(["sin", mul(HALF, PI)]);
      for (const [f, top] of list) { const s1 = fn("sin", U), c1 = fn("cos", U); const x = f === "tan" ? fn("tan", U) : s1; const R = f === "tan" ? pow(c1, rat(-2)) : c1;
        const h = map(g, (n) => { if (n.k === "^" && n.b.k === "+" && isN(n.e)) { if (f === "tan" && C.same(n.b, add(ONE, pow(V(v), TWO)), v)) return pow(c1, mul(rat(-2), n.e)); if (f === "sin" && C.same(n.b, sub(ONE, pow(V(v), TWO)), v)) return pow(c1, mul(TWO, n.e)); } if (n.k === "+" && f === "tan" && C.same(n, add(ONE, pow(V(v), TWO)), v)) return pow(c1, rat(-2)); if (n.k === "s" && n.v === v) return x; return null; });
        let h2 = mul(h, R); h2 = map(h2, (n) => (n.k === "f" && n.f === "ln" && n.a.k === "^" && isN(n.a.e) ? mul(n.a.e, fn("ln", n.a.b)) : null)); const r = H.kingOr(h2, t, ZERO, top, depth + 1) || inner(h2, t, ZERO, top, depth + 1); if (!r) continue;
        return { val: r.val, lines: [{ tex: `=${T(I(h2, t, ZERO, top))}`, raw: "ang", title: tr(f === "tan" ? "令 x = tan t" : "令 x = sin t", f === "tan" ? "Let x = tan t" : "Let x = sin t"), why: tr("換成角度，剩下的有對稱性可用。", "In terms of an angle, symmetry applies."), aside: [`${v}=\\${f} ${t}`], rule: "i.trigsub", ok: null }, ...r.lines] }; }
      return null;
    }
    function scaleTerm() { return null; }
    return { solve };
  }
  root.BuzzSolverInt = { rules, special, numeric, ratOf };
  if (typeof module !== "undefined" && module.exports) module.exports = root.BuzzSolverInt;
})(typeof window !== "undefined" ? window : globalThis);
