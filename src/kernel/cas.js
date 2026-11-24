// ── 式子引擎（解題機的底層；data-lazy="solver"，打開「丟一題進來」才抓）──
// 純函式、不碰 DOM：node 測試（tools/validate_solver.js）直接 require。
// 內容：分數（BigInt）、式子樹（建構時就化簡成標準形）、解析（一般寫法＋LaTeX）、TeX 輸出、求值、微分、展開、多項式、因式分解。
// 積分／微分／極限的「一行一行」在 solver.js。
//
// 節點：n 數（n/d）、s 符號、+ 、* 、^（b 底 e 指數）、f 函數；
// 還沒做完的運算也是節點：I（積分，可帶上下限）、D（微分）、L（極限）—— 一行式子裡可以夾著它們，驗算時用數值方法求它的值。
// 標準形：sec = cos^−1、csc = sin^−1、cot = tan^−1；√u = u^(1/2)；e^u 是底為符號 e 的次方。
(function (root) {
  "use strict";

  const abs = (a) => (a < 0n ? -a : a);
  const gcd = (a, b) => { a = abs(a); b = abs(b); while (b) { [a, b] = [b, a % b]; } return a; };
  class Undefined extends Error {}

  function mk(o) {
    o.key = o.k === "n" ? `${o.n}/${o.d}` : o.k === "s" ? o.v : o.k === "+" || o.k === "*" ? `(${o.k}${o.a.map((x) => x.key).join(" ")})`
      : o.k === "^" ? `(^${o.b.key} ${o.e.key})` : o.k === "f" ? `${o.f}[${o.a.key}]`
      : o.k === "I" ? `I[${o.g.key};${o.v};${o.lo ? o.lo.key : ""};${o.hi ? o.hi.key : ""}]` : o.k === "D" ? `D[${o.g.key};${o.v}]` : `L[${o.g.key};${o.v};${o.to.key};${o.dir || 0}]`;
    return o;
  }
  function rat(n, d = 1n) {
    n = BigInt(n); d = BigInt(d);
    if (d === 0n) throw new Undefined("分母是 0");
    if (d < 0n) { n = -n; d = -d; }
    const g = gcd(n, d) || 1n;
    return mk({ k: "n", n: n / g, d: d / g });
  }
  const ZERO = rat(0), ONE = rat(1), NEG = rat(-1), TWO = rat(2), HALF = rat(1, 2);
  const sym = (v) => mk({ k: "s", v });
  const E = sym("e"), PI = sym("pi"), INF = sym("oo");
  const isN = (x) => x.k === "n";
  const isInt = (x) => x.k === "n" && x.d === 1n;
  const is = (x, v) => x.k === "n" && x.d === 1n && x.n === BigInt(v);
  const num = (x) => Number(x.n) / Number(x.d);
  const rAdd = (a, b) => rat(a.n * b.d + b.n * a.d, a.d * b.d);
  const rMul = (a, b) => rat(a.n * b.n, a.d * b.d);
  const eq = (a, b) => a.key === b.key;
  const neg = (a) => mul(NEG, a);
  const sub = (a, b) => add(a, neg(b));
  const div = (a, b) => mul(a, pow(b, NEG));
  const sqrt = (a) => pow(a, HALF);
  const cmp = (a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

  // 係數 × 其餘
  function split(t) {
    if (isN(t)) return [t, ONE];
    if (t.k === "*" && isN(t.a[0])) return [t.a[0], t.a.length === 2 ? t.a[1] : mk({ k: "*", a: t.a.slice(1) })];
    return [ONE, t];
  }
  function add(...list) {
    let c = ZERO;
    const m = new Map();
    const push = (t) => {
      if (t.k === "+") { t.a.forEach(push); return; }
      if (isN(t)) { c = rAdd(c, t); return; }
      const [k, r] = split(t);
      const old = m.get(r.key);
      m.set(r.key, old ? [rAdd(old[0], k), r] : [k, r]);
    };
    list.flat().forEach(push);
    const out = [];
    m.forEach(([k, r]) => { if (!is(k, 0)) out.push(is(k, 1) ? r : mul(k, r)); });
    if (out.some((t) => t.k === "+")) return add(out.concat([c]));
    out.sort(cmp);
    if (!is(c, 0)) out.unshift(c);
    return out.length === 0 ? ZERO : out.length === 1 ? out[0] : mk({ k: "+", a: out });
  }
  function mul(...list) {
    let c = ONE;
    const m = new Map();
    const put = (b, e) => { const o = m.get(b.key); m.set(b.key, o ? [b, add(o[1], e)] : [b, e]); };
    const push = (t) => {
      if (t.k === "*") { t.a.forEach(push); return; }
      if (isN(t)) { c = rMul(c, t); return; }
      if (t.k === "^") { put(t.b, t.e); return; }
      put(t, ONE);
    };
    list.flat().forEach(push);
    if (is(c, 0)) return ZERO;
    trigMerge(m, put);
    const out = [];
    let again = false;
    m.forEach(([b, e]) => {
      if (is(e, 0)) return;
      const p = pow(b, e);
      if (isN(p)) { c = rMul(c, p); return; }
      if (p.k === "*") { again = true; }
      out.push(p);
    });
    if (again) return mul([c].concat(out));
    if (is(c, 0)) return ZERO;
    out.sort(cmp);
    // 常數乘進和：2(x+1) 維持原樣（展開是 expand 的事），但 −(a+b) 這種由顯示處理
    if (!out.length) return c;
    if (is(c, 1)) return out.length === 1 ? out[0] : mk({ k: "*", a: out });
    if (out.length === 1 && out[0].k === "+") return add(out[0].a.map((t) => mul(c, t)));
    return mk({ k: "*", a: [c].concat(out) });
  }
  // 同一個角的 tan 碰到 sin、或碰到分子的 cos → 換成 sin／cos；剛好 sin^a cos^−a → tan^a
  function trigMerge(m, put) {
    [...m.values()].filter(([b, e]) => b.k === "f" && b.f === "tan" && isInt(e)).forEach(([b]) => {
      const s = m.get(`sin[${b.a.key}]`); const k = m.get(`cos[${b.a.key}]`);
      if ((s && isInt(s[1])) || (k && isInt(k[1]) && k[1].n > 0n)) {
        const e = m.get(b.key)[1];
        m.delete(b.key);
        put(mk({ k: "f", f: "sin", a: b.a }), e); put(mk({ k: "f", f: "cos", a: b.a }), neg(e));
      }
    });
    [...m.values()].filter(([b, e]) => b.k === "f" && b.f === "sin" && isInt(e) && !is(e, 0)).forEach(([b, e]) => {
      const k = m.get(`cos[${b.a.key}]`);
      if (k && isInt(k[1]) && k[1].n === -e.n) { m.delete(b.key); m.delete(k[0].key); put(mk({ k: "f", f: "tan", a: b.a }), e); }
    });
  }
  // 整數的質因數分解（太大就不拆）
  function primes(n) {
    const out = []; let p = 2n;
    while (p * p <= n) { if (p > 5000n) break; let e = 0n; while (n % p === 0n) { n /= p; e += 1n; } if (e) out.push([p, e]); p += p === 2n ? 1n : 2n; }
    if (n > 1n) out.push([n, 1n]);
    return out;
  }
  function powNum(b, e) {
    if (is(e, 0)) return ONE;
    if (is(b, 0)) { if (e.n > 0n) return ZERO; throw new Undefined("除以 0"); }
    if (is(b, 1)) return ONE;
    if (isInt(e)) {
      if (abs(e.n) > 400n) return mk({ k: "^", b, e });
      const k = abs(e.n); const r = [b.n ** k, b.d ** k];
      return e.n > 0n ? rat(r[0], r[1]) : rat(r[1], r[0]);
    }
    if (b.n < 0n) {
      if (e.d % 2n === 0n) throw new Undefined("負數開偶次方");
      const r = powNum(rat(-b.n, b.d), e);
      return e.n % 2n === 0n ? r : neg(r);
    }
    // 拆質因數：p^(q) 的整數部分提出來，剩下 0 < 指數 < 1
    let c = ONE; const parts = [];
    const take = (p, ex) => { // ex: BigInt 次數（可負）
      const t = rat(ex * e.n, e.d);
      let w = t.n / t.d; if (t.n < 0n && t.n % t.d !== 0n) w -= 1n;
      const f = rAdd(t, rat(-w));
      c = rMul(c, w >= 0n ? rat(p ** w) : rat(1n, p ** -w));
      if (!is(f, 0)) parts.push(mk({ k: "^", b: rat(p), e: f }));
    };
    primes(b.n).forEach(([p, k]) => take(p, k));
    primes(b.d).forEach(([p, k]) => take(p, -k));
    parts.sort(cmp);
    if (!parts.length) return c;
    if (is(c, 1)) return parts.length === 1 ? parts[0] : mk({ k: "*", a: parts });
    return mk({ k: "*", a: [c].concat(parts) });
  }
  const positive = (b) => (isN(b) ? b.n > 0n : b.k === "f" && (b.f === "Gamma" || b.f === "zeta") ? true : b.k === "s" ? b.v === "e" || b.v === "pi" : b.k === "^" ? positive(b.b) || (isInt(b.e) && b.e.n % 2n === 0n)
    : b.k === "f" ? b.f === "cosh" || b.f === "abs" : b.k === "*" ? b.a.every(positive) : b.k === "+" ? b.a.every(positive) : false);
  function pow(b, e) {
    if (is(e, 0)) return ONE;
    if (is(e, 1)) return b;
    if (isN(b)) {
      if (isN(e)) return powNum(b, e);
      if (is(b, 1)) return ONE;
    }
    if (b.k === "s" && b.v === "e") {
      if (e.k === "f" && e.f === "ln") return e.a;
      if (e.k === "*") { const i = e.a.findIndex((t) => t.k === "f" && t.f === "ln"); if (i >= 0) { const rest = mul(e.a.filter((_, j) => j !== i)); if (isN(rest)) return pow(e.a[i].a, rest); } }
      if (e.k === "+") {
        const hit = e.a.filter((t) => { const [, r] = split(t); return r.k === "f" && r.f === "ln"; });
        if (hit.length) return mul(pow(E, add(e.a.filter((t) => !hit.includes(t)))), ...hit.map((t) => pow(E, t)));
      }
    }
    if (b.k === "^") {
      const p = b.e, q = e;
      if (isInt(q) || positive(b.b)) return pow(b.b, mul(p, q));
      if (isN(p) && isN(q)) {
        if (isInt(p) && p.n % 2n === 0n) { const r = rMul(p, q); if (q.d % 2n === 1n) return pow(b.b, r); return isInt(r) && r.n % 2n === 0n ? pow(b.b, r) : pow(fn("abs", b.b), r); }
        if (p.n % 2n !== 0n) return pow(b.b, rMul(p, q));
      }
    }
    if (b.k === "*") {
      if (isInt(e)) return mul(b.a.map((t) => pow(t, e)));
      const out = b.a.filter((t) => positive(t) && !(t.k === "n" && t.n < 0n));
      if (out.length && out.length < b.a.length) return mul(...out.map((t) => pow(t, e)), pow(mul(b.a.filter((t) => !out.includes(t))), e));
      if (out.length === b.a.length) return mul(...out.map((t) => pow(t, e)));
      if (isN(b.a[0]) && b.a[0].n < 0n && !is(b.a[0], -1)) return mul(pow(rat(-b.a[0].n, b.a[0].d), e), pow(mul(NEG, ...b.a.slice(1)), e));
    }
    if (b.k === "+" && is(e, -1) === false && isN(e) && isInt(e) && e.n < 0n) { /* 留著 */ }
    if (b.k === "f" && b.f === "abs" && isInt(e) && e.n % 2n === 0n) return pow(b.a, e);
    return mk({ k: "^", b, e });
  }
  // 特殊角：kπ/12 的倍數裡會用到的（分母 1,2,3,4,6）
  const S3 = () => sqrt(rat(3)), S2 = () => sqrt(TWO);
  const SIN = { "0/1": () => ZERO, "1/6": () => HALF, "1/4": () => div(S2(), TWO), "1/3": () => div(S3(), TWO), "1/2": () => ONE };
  function sinPi(r) { // sin(r π)，r 有理數
    let n = ((r.n % (2n * r.d)) + 2n * r.d) % (2n * r.d);
    let s = 1; if (n >= r.d) { n -= r.d; s = -1; }
    let q = rat(n, r.d); if (q.n * 2n > q.d) q = rat(q.d - q.n, q.d);
    const v = SIN[q.key]; if (!v) return null;
    return s > 0 ? v() : neg(v());
  }
  function piCoef(a) { if (is(a, 0)) return ZERO; const [c, r] = split(a); return eq(r, PI) ? c : null; }
  const negative = (a) => { if (isN(a)) return a.n < 0n; const [c] = split(a); if (a.k === "+") { let w = null; a.a.forEach((x) => { const [c0, r0] = split(x); if (isN(r0)) return; if (!w || r0.key < w[1]) w = [c0, r0.key]; }); return w[0].n < 0n; } return c.n < 0n; };
  const ATAN = [[() => ZERO, [0, 1]], [() => ONE, [1, 4]], [() => S3(), [1, 3]], [() => div(S3(), rat(3)), [1, 6]]];
  const ASIN = [[() => ZERO, [0, 1]], [() => HALF, [1, 6]], [() => div(S2(), TWO), [1, 4]], [() => div(S3(), TWO), [1, 3]], [() => ONE, [1, 2]]];
  const ODD = new Set(["sin", "tan", "asin", "atan", "sinh", "tanh", "asinh"]), EVEN = new Set(["cos", "abs", "cosh"]);
  function fn(f, a) {
    if (f === "sqrt") return sqrt(a);
    if (f === "exp") return pow(E, a);
    if (f === "sec") return pow(fn("cos", a), NEG);
    if (f === "csc") return pow(fn("sin", a), NEG);
    if (f === "cot") return pow(fn("tan", a), NEG);
    if (f === "log" || f === "ln") {
      if (isN(a)) {
        if (a.n <= 0n) throw new Undefined("ln 的裡面要是正的");
        if (is(a, 1)) return ZERO;
        if (a.d !== 1n) return sub(fn("ln", rat(a.n)), fn("ln", rat(a.d)));
        const ps = primes(a.n); let g = 0n; ps.forEach(([, k]) => { g = gcd(g, k); });
        if (g > 1n) return mul(rat(g), fn("ln", rat(ps.reduce((m, [p, k]) => m * p ** (k / g), 1n))));
      }
      if (eq(a, E)) return ONE;
      if (a.k === "^" && eq(a.b, E)) return a.e;
      if (a.k === "^" && isN(a.b) && a.b.n > 0n) return mul(a.e, fn("ln", a.b));
      if (a.k === "*" && isN(a.a[0]) && a.a[0].n > 0n && a.a.length === 2 && eq(a.a[1], E)) return add(fn("ln", a.a[0]), ONE);
      return mk({ k: "f", f: "ln", a });
    }
    if (f === "abs") {
      if (isN(a)) return a.n < 0n ? neg(a) : a;
      if (positive(a)) return a;
      if (a.k === "*" ) { const pos = a.a.filter((t) => isN(t) || positive(t)); if (pos.length) return mul(...pos.map((t) => fn("abs", t)), fn("abs", mul(a.a.filter((t) => !pos.includes(t))))); }
      if (a.k === "+" && negative(a)) return mk({ k: "f", f, a: neg(a) });
      return mk({ k: "f", f, a });
    }
    if (negative(a) && !(a.k === "+" && a.a.length > 2 && ["sin", "cos", "tan"].includes(f))) {
      if (ODD.has(f)) return neg(fn(f, neg(a)));
      if (EVEN.has(f)) return fn(f, neg(a));
    }
    const p = piCoef(a);
    if (p) {
      if (f === "sin") { const v = sinPi(p); if (v) return v; }
      if (f === "cos") { const v = sinPi(rAdd(p, HALF)); if (v) return v; }
      if (f === "tan") { const s = sinPi(p), c = sinPi(rAdd(p, HALF)); if (s && c) { if (is(c, 0)) throw new Undefined("tan 沒有定義"); return div(s, c); } }
    }
    if (["sinh", "tanh", "asinh"].includes(f) && is(a, 0)) return ZERO;
    if (f === "cosh" && is(a, 0)) return ONE;
    if (f === "Gamma" && isN(a)) {
      if (isInt(a) && a.n > 0n && a.n < 60n) { let r = 1n; for (let i = 2n; i < a.n; i += 1n) r *= i; return rat(r); }
      if (a.n > a.d) return mul(sub(a, ONE), fn("Gamma", sub(a, ONE)));
      if (a.key === "1/2") return sqrt(PI);
    }
    if (f === "zeta" && isInt(a)) { const z = { 2: 6n, 4: 90n, 6: 945n, 8: 9450n }[Number(a.n)]; if (z) return mul(rat(1n, z), pow(PI, a)); }
    const inv = { asin: "sin", atan: "tan", acos: "cos" }[f];
    if (f === "sin" || f === "cos" || f === "tan") { if (a.k === "f" && a.f === `a${f}`) return a.a;
      if (a.k === "f" && a.f === "asin" && f === "cos") return sqrt(sub(ONE, pow(a.a, TWO)));
      if (a.k === "f" && a.f === "acos" && f === "sin") return sqrt(sub(ONE, pow(a.a, TWO))); }
    if (inv && !hasSym(a)) {
      const tab = f === "atan" ? ATAN : ASIN;
      const hit = tab.find(([v]) => eq(v(), a));
      if (hit) { const r = mul(rat(hit[1][0], hit[1][1]), PI); return f === "acos" ? sub(mul(HALF, PI), r) : r; }
      if (f === "acos" && negative(a)) return sub(PI, fn("acos", neg(a)));
      if (f !== "atan" && isN(a) && abs(a.n) > a.d) throw new Undefined(`${f} 的裡面超出 [−1, 1]`);
    }
    return mk({ k: "f", f, a });
  }
  const I = (g, v, lo, hi) => mk({ k: "I", g, v, lo: lo || null, hi: hi || null });
  const D = (g, v) => mk({ k: "D", g, v });
  const L = (g, v, to, dir) => mk({ k: "L", g, v, to, dir: dir || 0 });

  // ── 走訪 ──
  function hasSym(x, v) {
    if (x.k === "n") return false;
    if (x.k === "s") return v ? x.v === v : x.v !== "e" && x.v !== "pi" && x.v !== "gam";
    if (x.k === "+" || x.k === "*") return x.a.some((t) => hasSym(t, v));
    if (x.k === "^") return hasSym(x.b, v) || hasSym(x.e, v);
    if (x.k === "f") return hasSym(x.a, v);
    if (x.k === "L") return x.v === v ? false : hasSym(x.g, v);
    if (x.k === "I" && x.lo) return (x.v !== v && hasSym(x.g, v)) || hasSym(x.lo, v) || hasSym(x.hi, v);
    return hasSym(x.g, v);
  }
  function map(x, f) { // f(node) 回傳替代品或 null（null = 往下走）
    const r = f(x); if (r) return r;
    if (x.k === "+") return add(x.a.map((t) => map(t, f)));
    if (x.k === "*") return mul(x.a.map((t) => map(t, f)));
    if (x.k === "^") return pow(map(x.b, f), map(x.e, f));
    if (x.k === "f") return fn(x.f, map(x.a, f));
    if (x.k === "I") return I(map(x.g, f), x.v, x.lo && map(x.lo, f), x.hi && map(x.hi, f));
    if (x.k === "D") return D(map(x.g, f), x.v);
    if (x.k === "L") return L(map(x.g, f), x.v, map(x.to, f), x.dir);
    return x;
  }
  const subst = (x, from, to) => map(x, (t) => (t.key === from.key ? to : null));
  const substVar = (x, v, to) => map(x, (t) => (t.k === "s" && t.v === v ? to : null));
  function walk(x, f) {
    f(x);
    if (x.k === "+" || x.k === "*") x.a.forEach((t) => walk(t, f));
    else if (x.k === "^") { walk(x.b, f); walk(x.e, f); } else if (x.k === "f") walk(x.a, f);
    else if (x.g) walk(x.g, f);
  }
  function size(x) { let n = 0; walk(x, () => { n += 1; }); return n; }

  // ── 求值（純數值；I、D、L 用數值方法）──
  const CONST = { e: Math.E, pi: Math.PI, oo: Infinity, gam: 0.5772156649015329 };
  const LG = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  function gammaN(x) { if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gammaN(1 - x)); let a = 0.99999999999980993; const y = x - 1; LG.forEach((c, i) => { a += c / (y + i + 1); }); const t = y + 7.5; return Math.sqrt(2 * Math.PI) * t ** (y + 0.5) * Math.exp(-t) * a; }
  function zetaN(s) { let z = 0; const N = 20; for (let n = 1; n < N; n += 1) z += n ** -s; return z + N ** (1 - s) / (s - 1) + N ** -s / 2 + s * N ** (-s - 1) / 12 - s * (s + 1) * (s + 2) * N ** (-s - 3) / 720; }
  // 沒指定值的字母（a、b、k…）：驗算時給一個固定的正數
  const PARAM = { a: 1.37, b: 0.83, c: 1.21, k: 1.63, m: 2.31, n: 3.17, p: 1.91, q: 0.71, r: 1.13, A: 1.17, B: 0.77, C: 0.0 };
  function ev(x, env) {
    switch (x.k) {
      case "n": { const a = Number(x.n), b = Number(x.d); return a / b; }
      case "s": if (env && x.v in env) return env[x.v]; if (x.v in CONST) return CONST[x.v]; return x.v in PARAM ? PARAM[x.v] : NaN;
      case "+": { let s = 0; for (const t of x.a) s += ev(t, env); return s; }
      case "*": { let s = 1; for (const t of x.a) s *= ev(t, env); return s; }
      case "^": {
        const b = ev(x.b, env);
        if (x.e.k === "n") { if (x.e.d === 1n) return Math.pow(b, Number(x.e.n)); if (b < 0 && x.e.d % 2n === 1n) { const r = Math.pow(-b, Number(x.e.n) / Number(x.e.d)); return x.e.n % 2n === 0n ? r : -r; } }
        if (x.b.k === "s" && x.b.v === "e") return Math.exp(ev(x.e, env));
        return Math.pow(b, ev(x.e, env));
      }
      case "f": { const a = ev(x.a, env); return x.f === "ln" ? (a > 0 ? Math.log(a) : NaN) : x.f === "Gamma" ? gammaN(a) : x.f === "zeta" ? zetaN(a) : Math[x.f](a); }
      case "D": return derivAt((t) => ev(x.g, { ...env, [x.v]: t }), env[x.v]);
      case "I": return x.lo ? quad((t) => ev(x.g, { ...env, [x.v]: t }), ev(x.lo, env), ev(x.hi, env)) : NaN;
      default: return NaN;
    }
  }
  // Richardson 外插的中央差分
  function derivAt(f, x) {
    const h0 = 0.02 * Math.max(1, Math.abs(x)) * 0.5; const T = [];
    for (let i = 0; i < 5; i += 1) {
      const h = h0 / 2 ** i; T.push([(f(x + h) - f(x - h)) / (2 * h)]);
      for (let j = 1; j <= i; j += 1) T[i].push(T[i][j - 1] + (T[i][j - 1] - T[i - 1][j - 1]) / (4 ** j - 1));
    }
    // 外插還沒穩（離奇點太近）→ 不拿來當依據
    return Math.abs(T[4][4] - T[3][3]) <= 1e-6 * Math.max(1, Math.abs(T[4][4])) ? T[4][4] : NaN;
  }
  // Gauss–Legendre 10 點 × n 段
  const GX = [0.1488743389816312, 0.4333953941292472, 0.6794095682990244, 0.8650633666889845, 0.9739065285171717];
  const GW = [0.2955242247147529, 0.2692667193099963, 0.2190863625159821, 0.1494513491505806, 0.0666713443086881];
  function quad(f, a, b, n = 8) {
    let s = 0; const h = (b - a) / n;
    for (let i = 0; i < n; i += 1) { const m = a + (i + 0.5) * h; for (let j = 0; j < 5; j += 1) { const d = GX[j] * h / 2; s += GW[j] * (f(m - d) + f(m + d)); } }
    return s * h / 2;
  }
  // 瑕積分也吃得下的 tanh-sinh（端點可以是 ±∞）。回 { v, err }
  function tanhSinh(f, a, b) {
    if (a === -Infinity && b === Infinity) { const l = tanhSinh(f, a, 0), r = tanhSinh(f, 0, b); return { v: l.v + r.v, err: l.err + r.err }; }
    if (b === Infinity) return expSinh((t) => f(a + t));
    if (a === -Infinity) return expSinh((t) => f(b - t));
    const c = (a + b) / 2, d = (b - a) / 2;
    const run = (h) => {
      let s = 0;
      for (let k = -Math.ceil(4.2 / h); k <= Math.ceil(4.2 / h); k += 1) {
        const t = k * h, u = Math.PI / 2 * Math.sinh(t), w = Math.PI / 2 * Math.cosh(t) / Math.cosh(u) ** 2;
        const gap = d / (Math.exp(Math.abs(u)) * Math.cosh(u)); // 跟端點的距離（避免 1 − tanh 消去）
        const x = u > 0 ? b - gap : a + gap;
        if (x <= a || x >= b) continue;
        const y = f(x); if (Number.isFinite(y)) s += w * y;
      }
      return s * h * d;
    };
    const p = run(1 / 16), q = run(1 / 32);
    return { v: q, err: Math.abs(p - q) };
  }
  function expSinh(f) {
    const run = (h) => { let s = 0; for (let k = -Math.ceil(5 / h); k <= Math.ceil(5 / h); k += 1) { const t = k * h, u = Math.PI / 2 * Math.sinh(t), x = Math.exp(u); if (!Number.isFinite(x)) continue; const y = f(x) * x * Math.PI / 2 * Math.cosh(t); if (Number.isFinite(y)) s += y; } return s * h; };
    const p = run(1 / 16), q = run(1 / 32);
    return { v: q, err: Math.abs(p - q) };
  }
  const close = (a, b, tol = 1e-6) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
  const PTS = [0.317, 0.733, 1.219, 1.871, 2.413, -0.421, -0.877, -1.543, -2.297, 0.113, 0.561, 3.377, 4.61, -3.71, 5.93];
  // 兩個式子在取樣點上是不是一樣（至少要比得到 3 點）
  function same(a, b, v, tol = 1e-7) {
    let n = 0;
    for (const p of PTS) {
      const s = ev(a, { [v]: p }), t = ev(b, { [v]: p });
      if (!Number.isFinite(s) || !Number.isFinite(t)) continue;
      if (Math.abs(s) > 1e12) continue;
      if (!close(s, t, tol)) return false;
      n += 1;
    }
    return n >= 3;
  }

  // ── 微分（一步到位；逐步在 solver.js）──
  function diff(x, v) {
    if (!hasSym(x, v)) return ZERO;
    switch (x.k) {
      case "s": return ONE;
      case "+": return add(x.a.map((t) => diff(t, v)));
      case "*": return add(x.a.map((t, i) => mul(x.a.map((u, j) => (i === j ? diff(u, v) : u)))));
      case "^":
        if (!hasSym(x.e, v)) return mul(x.e, pow(x.b, sub(x.e, ONE)), diff(x.b, v));
        if (!hasSym(x.b, v)) return mul(x, fn("ln", x.b), diff(x.e, v));
        return mul(x, diff(mul(x.e, fn("ln", x.b)), v));
      case "f": return mul(outer(x.f, x.a), diff(x.a, v));
      case "I": return x.lo && (x.v === v || !hasSym(x.g, v)) ? sub(mul(substVar(x.g, x.v, x.hi), diff(x.hi, v)), mul(substVar(x.g, x.v, x.lo), diff(x.lo, v))) : x.v === v && !x.lo ? x.g : D(x, v);
      default: return D(x, v);
    }
  }
  function outer(f, u) {
    const s = (n) => fn(n, u), sq = pow(u, TWO);
    switch (f) {
      case "sin": return s("cos");
      case "cos": return neg(s("sin"));
      case "tan": return pow(s("cos"), rat(-2));
      case "ln": return pow(u, NEG);
      case "asin": return pow(sub(ONE, sq), rat(-1, 2));
      case "acos": return neg(pow(sub(ONE, sq), rat(-1, 2)));
      case "atan": return pow(add(ONE, sq), NEG);
      case "sinh": return s("cosh");
      case "cosh": return s("sinh");
      case "tanh": return pow(s("cosh"), rat(-2));
      case "asinh": return pow(add(ONE, sq), rat(-1, 2));
      case "abs": return div(u, s("abs"));
      default: throw new Undefined(`不會微 ${f}`);
    }
  }

  // ── 展開、多項式 ──
  function expand(x) {
    if (x.k === "+") return add(x.a.map(expand));
    if (x.k === "*") {
      let acc = [ONE];
      for (const t of x.a.map(expand)) { const ts = t.k === "+" ? t.a : [t]; if (acc.length * ts.length > 400) return x; acc = acc.flatMap((p) => ts.map((q) => mul(p, q))); const s = add(acc); acc = s.k === "+" ? s.a : [s]; }
      return add(acc);
    }
    if (x.k === "^") {
      const b = expand(x.b);
      if (b.k === "+" && isInt(x.e) && x.e.n > 1n && x.e.n <= 12n) { let r = b; for (let i = 1n; i < x.e.n; i += 1n) r = expand(mulRaw(r, b)); return r; }
      return pow(b, x.e);
    }
    if (x.k === "f") return fn(x.f, expand(x.a));
    return x;
  }
  // 兩個和相乘（不合併成次方，給 expand 用）
  function mulRaw(a, b) { const A = a.k === "+" ? a.a : [a], B = b.k === "+" ? b.a : [b]; return add(A.flatMap((p) => B.map((q) => mul(p, q)))); }
  // 係數陣列（低次在前）；不是 v 的多項式回 null。係數可以是任何不含 v 的式子
  function poly(x, v, max = 40) {
    const e = expand(x); const out = [];
    for (const t of e.k === "+" ? e.a : [e]) {
      const fs = t.k === "*" ? t.a : [t]; let d = 0; const c = [];
      for (const f of fs) {
        if (!hasSym(f, v)) c.push(f);
        else if (f.k === "s") d += 1;
        else if (f.k === "^" && f.b.k === "s" && isInt(f.e) && f.e.n > 0n && f.e.n <= BigInt(max)) d += Number(f.e.n);
        else return null;
      }
      if (d > max) return null;
      out[d] = add(out[d] || ZERO, mul(c));
    }
    for (let i = 0; i < out.length; i += 1) if (!out[i]) out[i] = ZERO;
    while (out.length > 1 && is(out[out.length - 1], 0)) out.pop();
    return out;
  }
  const unpoly = (p, v) => add(p.map((c, i) => mul(c, pow(sym(v), rat(i)))));
  const ratPoly = (p) => p && p.every(isN);
  const trim = (p) => { while (p.length > 1 && is(p[p.length - 1], 0)) p.pop(); return p; };
  function pmul(a, b) { const o = Array(a.length + b.length - 1).fill(ZERO); a.forEach((x, i) => b.forEach((y, j) => { o[i + j] = add(o[i + j], mul(x, y)); })); return trim(o); }
  function pdiv(a, b) {
    const r = a.slice(); const q = [];
    for (let i = r.length - b.length; i >= 0; i -= 1) { const c = expand(div(r[i + b.length - 1], b[b.length - 1])); q[i] = c; b.forEach((y, j) => { r[i + j] = expand(sub(r[i + j], mul(c, y))); }); }
    for (let i = 0; i < q.length; i += 1) if (!q[i]) q[i] = ZERO;
    return [q.length ? trim(q) : [ZERO], trim(r.slice(0, Math.max(1, b.length - 1)))];
  }
  function pgcd(a, b) { while (!(b.length === 1 && is(b[0], 0))) { const r = pdiv(a, b)[1]; a = b; b = r; } const l = a[a.length - 1]; return a.map((c) => div(c, l)); }
  const pdiff = (p) => (p.length < 2 ? [ZERO] : p.slice(1).map((c, i) => mul(c, rat(i + 1))));
  function divisors(n) { n = abs(n); const out = []; for (let i = 1n; i <= 2000n && i <= n; i += 1n) if (n % i === 0n) out.push(i); if (n > 2000n) out.push(n); return out; }
  // 有理係數因式分解：{ c, fs: [[多項式, 次數]] }，分到一次與（有理數上）不可約的二次；更高次不可約的就留著
  function factor(p) {
    const c0 = p[p.length - 1]; let m = p.map((c) => div(c, c0)); const fs = [];
    const put = (f) => { const h = fs.find(([g]) => g.length === f.length && g.every((c, i) => eq(c, f[i]))); if (h) h[1] += 1; else fs.push([f, 1]); };
    for (let guard = 0; guard < 60 && m.length > 2; guard += 1) {
      const den = m.reduce((l, c) => (l * c.d) / gcd(l, c.d), 1n);
      const z = m.map((c) => (c.n * den) / c.d);
      let hit = null;
      if (z[0] === 0n) hit = ZERO;
      else outer: for (const q of divisors(z[z.length - 1])) for (const r of divisors(z[0])) for (const s of [1n, -1n]) {
        let acc = 0n; const a = s * r; const n = z.length - 1; // Horner（乘上 q^n）
        for (let i = n, qq = 1n; i >= 0; i -= 1, qq *= q) acc = acc * a + z[i] * qq;
        if (acc === 0n) { hit = rat(a, q); break outer; }
      }
      if (hit) { const f = [neg(hit), ONE]; put(f); m = pdiv(m, f)[0]; continue; }
      if (m.length === 5) { const f = quartic(m); if (f) { put(f[0]); m = f[1]; continue; } }
      if (m.length > 4) { const g = pgcd(m, pdiff(m)); if (g.length > 1 && g.length < m.length) { put(g); m = pdiv(m, g)[0]; continue; } }
      break;
    }
    if (m.length > 1) put(m);
    return { c: c0, fs };
  }
  // 首一四次沒有有理根：試 (x²+ax+b)(x²+cx+d)，整數係數
  function quartic(m) {
    if (!m.every(isInt)) return null;
    const [s, r, q, p] = m.map((c) => c.n);
    for (const b0 of divisors(s)) for (const sg of [1n, -1n]) { const b = b0 * sg, d = s / b;
      for (let a = -30n; a <= 30n; a += 1n) { const c = p - a; if (b + d + a * c === q && a * d + b * c === r) return [[rat(b), rat(a), ONE], [rat(d), rat(c), ONE]]; } }
    return null;
  }
  // 分子／分母（把和通分）
  function numden(x) {
    if (isN(x)) return [rat(x.n), rat(x.d)];
    if (x.k === "^" && isN(x.e) && x.e.n < 0n) { const [n, d] = numden(x.b); const e = neg(x.e); return [pow(d, e), pow(n, e)]; }
    if (x.k === "^" && x.e.k !== "n" && negative(x.e) && x.e.k === "*") return [ONE, pow(x.b, neg(x.e))];
    if (x.k === "^" && isInt(x.e)) { const [n, d] = numden(x.b); return [pow(n, x.e), pow(d, x.e)]; }
    if (x.k === "*") { const ps = x.a.map(numden); return [mul(ps.map((p) => p[0])), mul(ps.map((p) => p[1]))]; }
    if (x.k === "+") {
      const ps = x.a.map(numden);
      // 公分母：每個底取最高次
      const m = new Map(); let k = 1n;
      const fac = (d) => { const out = []; (d.k === "*" ? d.a : [d]).forEach((f) => { if (isN(f)) return; if (f.k === "^" && isN(f.e)) out.push([f.b, f.e]); else out.push([f, ONE]); }); return out; };
      ps.forEach(([, d]) => { const c = split(d)[0]; k = (k * c.n) / gcd(k, c.n); fac(d).forEach(([b, e]) => { const o = m.get(b.key); if (!o || num(o[1]) < num(e)) m.set(b.key, [b, e]); }); });
      const lcd = mul(rat(abs(k)), ...[...m.values()].map(([b, e]) => pow(b, e)));
      return [add(ps.map(([n, d]) => mul(n, lcd, pow(d, NEG)))), lcd];
    }
    return [x, ONE];
  }
  // 有理函數約分（能約才約）
  function cancel(x, v) {
    const [n, d] = numden(x);
    if (!hasSym(d, v)) return x;
    const p = poly(n, v), q = poly(d, v);
    if (!ratPoly(p) || !ratPoly(q)) return div(n, d);
    const g = pgcd(p, q);
    if (g.length < 2) return div(n, d);
    const P = pdiv(p, g)[0], Q = pdiv(q, g)[0];
    return div(unpoly(P, v), unpoly(Q, v));
  }
  // 和的公因式：c·x^k·(…)
  function content(x) {
    if (x.k !== "+") return x;
    const ms = x.a.map((t) => { const m = new Map(); (t.k === "*" ? t.a : [t]).forEach((f) => { if (isN(f)) return; if (f.k === "^" && isN(f.e)) m.set(f.b.key, [f.b, f.e]); else m.set(f.key, [f, ONE]); }); return m; });
    let gn = 0n, gd = 1n; x.a.forEach((t) => { const c = split(t)[0]; gn = gcd(gn, c.n); gd = (gd * c.d) / gcd(gd, c.d); });
    let out = rat(gn, gd); if (negative(x)) out = neg(out);
    const common = [out];
    ms[0].forEach(([b, e], k) => { if (!ms.every((m) => m.has(k))) return; const low = ms.map((m) => m.get(k)[1]).reduce((a, c) => (num(a) < num(c) ? a : c)); if (!is(low, 0)) common.push(pow(b, low)); });
    const g = mul(common);
    if (is(g, 1)) return x;
    const rest = add(x.a.map((t) => div(t, g)));
    return rest.k === "+" ? mk2(g, rest) : mul(g, rest);
  }
  // c·(和)：mul 會把數字乘進去，這裡保留成乘積
  function mk2(g, s) {
    const [c, r] = split(g);
    const fs = [...(is(r, 1) ? [] : r.k === "*" ? r.a : [r]), s].sort(cmp);
    const head = is(c, 1) ? [] : [c];
    return head.length + fs.length === 1 ? fs[0] : mk({ k: "*", a: head.concat(fs) });
  }
  const recontent = (x) => (x.k === "*" ? mul(x.a.map(content)) : x.k === "^" && isInt(x.e) ? pow(content(x.b), x.e) : content(x));

  // ── TeX ──
  const FN = { Gamma: "\\Gamma", zeta: "\\zeta", ln: "\\ln", sin: "\\sin", cos: "\\cos", tan: "\\tan", asin: "\\arcsin", acos: "\\arccos", atan: "\\arctan", sinh: "\\sinh", cosh: "\\cosh", tanh: "\\tanh", asinh: "\\operatorname{arsinh}" };
  const GREEK = { gam: "\\gamma", pi: "\\pi", theta: "\\theta", oo: "\\infty", phi: "\\varphi" };
  const DISPV = ["x", "t", "u", "w", "s", "theta", "y", "z"];
  function deg(t) { // 排序用：多項式次數高的在前，其他照複雜度
    if (isN(t)) return 0;
    if (!DISPV.some((v) => hasSym(t, v))) return 0.001;
    const fs = t.k === "*" ? t.a : [t]; let d = 0;
    fs.forEach((f) => { if (f.k === "I" || f.k === "D" || f.k === "L") d -= 1000; else if (f.k === "s" && DISPV.includes(f.v)) d += 1; else if (f.k === "^" && f.b.k === "s" && isN(f.e) && DISPV.includes(f.b.v)) d += num(f.e); else if (hasAny(f)) d += 0.1; });
    return d;
  }
  const hasAny = (f) => DISPV.some((v) => hasSym(f, v));
  const ordered = (x) => x.a.map((t, i) => [t, deg(t), i]).sort((p, q) => q[1] - p[1] || p[2] - q[2]).map((r) => r[0]);
  // 升冪顯示 1 − x²：係數全負開頭就換到後面
  function terms(x) {
    const o = ordered(x);
    if (negative(o[0]) && o[0].k !== "I") { const i = o.findIndex((t) => !neg0(t) && !hasPending(t)); if (i > 0) { const [f] = o.splice(i, 1); o.unshift(f); } }
    return o;
  }
  const neg0 = (t) => split(t)[0].n < 0n;
  const hasPending = (t) => { let p = false; walk(t, (y) => { if (y.k === "I" || y.k === "D" || y.k === "L") p = true; }); return p; };
  function tex(x) { return tx(x, 0); }
  function tx(x, prec) { // prec：0 和、1 乘、2 次方底
    if (isN(x)) {
      const s = x.d === 1n ? `${x.n}` : `${x.n < 0n ? "-" : ""}\\frac{${abs(x.n)}}{${x.d}}`;
      return (prec >= 2 && (x.n < 0n || x.d !== 1n)) || (prec >= 1 && x.n < 0n) ? `\\left(${s}\\right)` : s;
    }
    if (x.k === "s") return GREEK[x.v] || x.v;
    if (x.k === "+") {
      const s = terms(x).map((t, i) => { if (!neg0(t)) return (i ? "+" : "") + tx(t, 0); const r = tx(neg(t), neg(t).k === "+" ? 1 : 0); return `-${r}`; }).join("");
      return prec >= 1 ? `\\left(${s}\\right)` : s;
    }
    if (x.k === "*") {
      if (x.a[0].k === "n" && x.a[0].n < 0n) { const r = `-${tx(is(x.a[0], -1) && x.a.length === 2 ? x.a[1] : is(x.a[0], -1) ? mk({ k: "*", a: x.a.slice(1) }) : mk({ k: "*", a: [neg(x.a[0])].concat(x.a.slice(1)) }), 1)}`; return prec >= 1 ? `\\left(${r}\\right)` : r; }
      return prod(x, prec);
    }
    if (x.k === "^") return pw(x, prec);
    if (x.k === "f") return func(x.f, x.a, null, prec);
    if (x.k === "I" && prec >= 2) return `\\left(${tx(x, 0)}\\right)`;
    if (x.k === "I") return `\\int${x.lo ? `_{${tex(x.lo)}}^{${tex(x.hi)}}` : ""} ${is(x.g, 1) ? "" : `${tx(x.g, x.g.k === "+" ? 1 : 0)}\\,`}d${GREEK[x.v] || x.v}`;
    if (x.k === "D") return `\\frac{d}{d${x.v}}\\left[${tex(x.g)}\\right]`;
    return `\\lim_{${x.v}\\to ${tex(x.to)}${x.dir > 0 ? "^{+}" : x.dir < 0 ? "^{-}" : ""}} ${tx(x.g, x.g.k === "+" ? 1 : 0)}`;
  }
  function func(f, a, e, prec) {
    if (f === "Gamma" || f === "zeta") return `${FN[f]}\\left(${tex(a)}\\right)${e ? `^{${tex(e)}}` : ""}`;
    if (f === "abs") { const s = `\\left|${tex(a)}\\right|`; return e ? `${s}^{${tex(e)}}` : s; }
    const h = FN[f] + (e ? `^{${tex(e)}}` : "");
    const simple = a.k === "s" || (a.k === "*" && a.a.length <= 3 && a.a.every((t) => (t.k === "n" && t.d === 1n && t.n > 0n) || t.k === "s")) ;
    const s = simple || (isInt(a) && a.n > 0n) ? `${h} ${tex(a)}` : a.k === "f" && a.f === "abs" ? `${h}${tex(a)}` : `${h}\\left(${tex(a)}\\right)`;
    return prec >= 2 ? `\\left(${s}\\right)` : s;
  }
  function pw(x, prec) {
    if (isN(x.e)) {
      if (x.e.n < 0n) {
        const p = pow(x.b, neg(x.e));
        const t = x.b.k === "f" && isInt(x.e) ? { cos: "\\sec", sin: "\\csc", tan: "\\cot" }[x.b.f] : null;
        if (t) return func2(t, x.b.a, neg(x.e));
        return `\\frac{1}{${tex(p)}}`;
      }
      if (x.e.d !== 1n && x.e.n === 1n) return `\\sqrt${x.e.d === 2n ? "" : `[${x.e.d}]`}{${tex(x.b)}}`;
      if (x.b.k === "f" && isInt(x.e)) return func(x.b.f, x.b.a, x.e, prec);
    }
    const s = `${x.b.k === "f" ? `\\left(${tex(x.b)}\\right)` : x.b.k === "^" ? `\\left(${tex(x.b)}\\right)` : tx(x.b, 2)}^{${x.e.k === "n" && x.e.d !== 1n ? `${x.e.n}/${x.e.d}` : tex(x.e)}}`;
    return s;
  }
  function func2(h, a, e) { const simple = a.k === "s" || (a.k === "*" && a.a.every((t) => (t.k === "n" && t.d === 1n) || t.k === "s")); const p = is(e, 1) ? h : `${h}^{${tex(e)}}`; return simple ? `${p} ${tex(a)}` : `${p}\\left(${tex(a)}\\right)`; }
  function prod(x, prec) {
    const up = [], dn = []; let c = ONE; const rad = [];
    const trigOnly = x.a.filter((f) => f.k === "^" && isN(f.e) && f.e.n < 0n).every((f) => f.b.k === "f" && ["sin", "cos", "tan"].includes(f.b.f) && isInt(f.e)) && !x.a.some((f) => (f.k === "f" && (f.f === "sin" || f.f === "cos")) || (f.k === "^" && f.b.k === "f" && (f.b.f === "sin" || f.b.f === "cos") && isN(f.e) && f.e.n > 0n));
    x.a.forEach((f) => {
      if (isN(f)) c = f;
      else if (f.k === "^" && isN(f.b) && isN(f.e) && f.e.key === "1/2") rad.push(f.b.n);
      else if (f.k === "^" && isN(f.e) && f.e.n < 0n && !trigOnly) dn.push(pow(f.b, neg(f.e)));
      else if (f.k === "^" && f.e.k === "*" && isN(f.e.a[0]) && f.e.a[0].n < 0n && !eq(f.b, E)) dn.push(pow(f.b, neg(f.e)));
      else up.push(f);
    });
    const rank = (f) => (f.k === "I" || f.k === "D" || f.k === "L" ? 9 : !hasAny(f) ? 0 : f.k === "s" ? 1 : f.k === "^" && f.b.k === "s" && isN(f.e) ? 1 : f.k === "^" && eq(f.b, E) ? 3 : f.k === "f" || (f.k === "^" && f.b.k === "f") ? 4 : f.k === "+" ? 5 : 2);
    up.sort((p, q) => rank(p) - rank(q)); dn.sort((p, q) => rank(p) - rank(q));
    const radS = rad.length ? [`\\sqrt{${rad.reduce((p, q) => p * q, 1n)}}`] : [];
    const join = (list, lead) => {
      const parts = lead.slice();
      list.forEach((f, i) => { parts.push(f.k === "+" && list.length === 1 && !lead.length ? tx(f, 0) : tx(f, 1) + (f.k === "L" ? "" : "")); });
      let s = ""; parts.forEach((p) => { s += s && (/^\d/.test(p) || /^\\frac\{?\d/.test(p) && /\d$/.test(s)) ? `\\cdot ${p}` : s ? (/[a-zA-Z]$/.test(s) && /^[a-zA-Z]/.test(p) ? ` ${p}` : s.match(/\\(?:sin|cos|tan|sec|csc|cot|ln)[^()]*$/) && !/\\right\)$/.test(s) ? `\\,${p}` : p) : p; });
      return s;
    };
    const cn = c.n === 1n ? [] : [`${c.n}`];
    if (!dn.length && c.d === 1n) return join(up, cn.concat(radS)) || "1";
    const pend = up.filter((f) => rank(f) === 9); const u2 = up.filter((f) => rank(f) !== 9);
    const big = u2.some((f) => f.k === "+") || (dn.length === 0 && u2.length > 1);
    // 只有數字當分母：1/2 x²；有 + 或很多因子時把係數寫在前面
    if (!dn.length && (big || pend.length)) {
      const front = `\\frac{${c.n === 1n ? (radS[0] || "1") : `${c.n}${radS[0] || ""}`}}{${c.d}}`;
      return front + (u2.length || pend.length ? join(u2.concat(pend), [""]).replace(/^\\cdot /, "") : "");
    }
    const cd = c.d === 1n ? [] : [`${c.d}`];
    const top = join(u2, cn.concat(radS)) || "1";
    const bot = dn.length ? join(dn, cd) : cd[0];
    return `\\frac{${top}}{${bot}}${pend.length ? join(pend, []) : ""}`;
  }
  // 給輸入框、分享連結用的純文字
  function text(x, prec = 0) {
    const par = (s, p) => (prec >= p ? `(${s})` : s);
    if (isN(x)) return x.d === 1n ? (x.n < 0n ? par(`${x.n}`, 1) : `${x.n}`) : par(`${x.n}/${x.d}`, 1);
    if (x.k === "s") return x.v;
    if (x.k === "+") return par(terms(x).map((t, i) => (neg0(t) ? `${i ? " - " : "-"}${text(neg(t), neg(t).k === "+" ? 1 : 0)}` : (i ? " + " : "") + text(t))).join(""), 1);
    if (x.k === "*") { if (is(x.a[0], -1)) return par(`-${text(mul(x.a.slice(1)), 1)}`, 1); return par(x.a.map((t) => text(t, 1)).join("*"), 2); }
    if (x.k === "^") { if (x.e.key === "1/2") return `sqrt(${text(x.b)})`; return par(`${text(x.b, 2)}^${isInt(x.e) && x.e.n >= 0n ? x.e.n : x.e.k === "s" ? x.e.v : `(${text(x.e)})`}`, 2); }
    if (x.k === "f") return `${x.f}(${text(x.a)})`;
    return "?";
  }

  // ── 解析 ──
  const NAMES = ["arcsinh", "arsinh", "infinity", "arcsin", "arccos", "arctan", "asinh", "asin", "acos", "atan", "sinh", "cosh", "tanh", "sqrt", "cbrt", "abs", "exp", "sin", "cos", "tan", "sec", "csc", "cot", "log", "ln", "theta", "phi", "infty", "inf", "oo", "pi"];
  const ALIAS = { arcsinh: "asinh", arsinh: "asinh", infinity: "oo", arcsin: "asin", arccos: "acos", arctan: "atan", log: "ln", infty: "oo", inf: "oo" };
  const FNAME = new Set(["asinh", "asin", "acos", "atan", "sinh", "cosh", "tanh", "sqrt", "cbrt", "abs", "exp", "sin", "cos", "tan", "sec", "csc", "cot", "ln"]);
  const SUP = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-", "ⁿ": "n", "ˣ": "x" };
  function group(s, i) { let d = 0; for (let j = i; j < s.length; j += 1) { if (s[j] === "{") d += 1; else if (s[j] === "}") { d -= 1; if (!d) return [s.slice(i + 1, j), j + 1]; } } throw new Error("括號沒有配對"); }
  function delatex(src) {
    let s = src.replace(/,?\s*\\(?:quad|qquad| )\s*(?:\(|\\left\()?\s*-?[\d.]*\s*\\?[a-zA-Z]+\s*(?:>|<|\\ne|\\neq|\\ge|\\le|\\in)[\s\S]*$/, "").replace(/\\(?:left|right|[bB]igg?[lrm]?)(?![a-zA-Z])\s*/g, "").replace(/\\[,;!: ]/g, " ").replace(/\\(?:quad|qquad|displaystyle|limits|nolimits)(?![a-zA-Z])/g, " ").replace(/\\(?:d?infty)(?![a-zA-Z])/g, " oo ").replace(/\\(?:ar|arc)(sinh|tanh|cosh)(?![a-zA-Z])/g, " a$1 ").replace(/\\[dt]frac(?![a-zA-Z])/g, "\\frac").replace(/\\operatorname\{([a-z]+)\}/g, " $1").replace(/\\(?:mathrm|text|mathop)\{([a-z]+)\}/g, " $1");
    for (let k = 0; k < 60; k += 1) {
      const i = s.search(/\\frac(?![a-zA-Z])/); if (i < 0) break;
      let j = i + 5; const arg = () => { while (s[j] === " ") j += 1; if (s[j] === "{") { const [g, e] = group(s, j); j = e; return g; } if (s[j] === "\\") { const m = /^\\[a-zA-Z]+/.exec(s.slice(j)); j += m[0].length; return m[0]; } j += 1; return s[j - 1]; };
      const a = arg(), b = arg(); s = `${s.slice(0, i)}((${a})/(${b}))${s.slice(j)}`;
    }
    for (let k = 0; k < 60; k += 1) {
      const m = /\\sqrt(?![a-zA-Z])\s*(?:\[([^\]]*)\])?\s*/.exec(s); if (!m) break;
      const j = m.index + m[0].length; let g, e; if (s[j] === "{") [g, e] = group(s, j); else { g = s[j]; e = j + 1; }
      s = `${s.slice(0, m.index)}((${g})^(1/(${m[1] || 2})))${s.slice(e)}`;
    }
    s = s.replace(/\\(?:cdot|times|ast)(?![a-zA-Z])/g, "*").replace(/\\(?:lvert|rvert|vert|mid)(?![a-zA-Z])/g, "|").replace(/\\div(?![a-zA-Z])/g, "/").replace(/\\(?:to|rightarrow)(?![a-zA-Z])/g, "->").replace(/\\(?:var)?phi/g, " phi ").replace(/\\([a-zA-Z]+)/g, (m, w) => { if (!TEXOK.has(w)) throw new Error("看不懂 " + m); return " " + w + " "; }).replace(/\\/g, " ");
    return s.replace(/\{/g, "(").replace(/\}/g, ")");
  }
  const TEXOK = new Set(["sin", "cos", "tan", "sec", "csc", "cot", "ln", "log", "exp", "arcsin", "arccos", "arctan", "arcsinh", "asinh", "sinh", "cosh", "tanh", "pi", "theta", "phi", "lim", "int", "to", "oo", "abs", "alpha", "beta"]);
  function plain(src) {
    let s = String(src);
    if (s.includes("\\") || s.includes("{")) s = delatex(s);
    s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻ⁿˣ]+/g, (m) => `^(${[...m].map((c) => SUP[c]).join("")})`);
    // 全形轉半形
    s = s.replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/　/g, " ");
    return s.replace(/[−–—]/g, "-").replace(/[×·⋅∙]/g, "*").replace(/÷/g, "/").replace(/π/g, " pi ").replace(/θ/g, " theta ").replace(/∞/g, " oo ").replace(/√/g, " sqrt ").replace(/∛/g, " cbrt ").replace(/→/g, "->").replace(/\*\*/g, "^").replace(/\[/g, "(").replace(/\]/g, ")");
  }
  function lex(src) {
    const out = []; let s = src;
    while ((s = s.replace(/^\s+/, "")).length) {
      let m;
      if ((m = /^(?:\d+\.?\d*|\.\d+)/.exec(s))) out.push({ t: "n", v: m[0] });
      else if ((m = /^[a-zA-Z]+/.exec(s))) {
        // 一串字母：先認函數與常數名，其餘一個字母一個變數（xe^x = x·e^x）
        const low = m[0]; let i = 0;
        while (i < low.length) { const name = NAMES.find((n) => low.slice(i).toLowerCase().startsWith(n) && (n.length > 2 || low.slice(i, i + n.length) === n || n === "ln" || n === "pi")); if (name) { out.push({ t: "w", v: ALIAS[name] || name }); i += name.length; } else { out.push({ t: "w", v: low[i] }); i += 1; } }
      } else if ((m = /^[-+*/^()|,∫_]/.exec(s))) out.push({ t: m[0], v: m[0] });
      else throw new Error(`看不懂「${s[0]}」`);
      s = s.slice(m[0].length);
    }
    return out;
  }
  function parse(src) {
    return parseT(lex(plain(src).replace(/(^|[^a-zA-Z])int(?![a-zA-Z])/g, "$1∫")));
  }
  function parseT(T) {
    let i = 0; let bars = 0; let tight = false;
    if (!T.length) throw new Error("還沒有式子");
    if (T.length > 400) throw new Error("式子太長了");
    const peek = () => T[i]; const at = (t) => T[i] && T[i].t === t;
    const starts = () => { const k = peek(); return Boolean(k) && (k.t === "n" || k.t === "w" || k.t === "(" || k.t === "∫" || (k.t === "|" && bars === 0)); };
    function expr() { let x = term(); while (at("+") || at("-")) { const op = T[i].t; i += 1; const y = term(); x = op === "+" ? add(x, y) : sub(x, y); } return x; }
    function term() {
      let x = unary();
      for (;;) {
        if (at("*")) { i += 1; x = mul(x, unary()); }
        else if (at("/")) { i += 1; x = div(x, unary()); }
        else if (starts()) x = mul(x, power());
        else return x;
      }
    }
    function unary() { if (at("-")) { i += 1; return neg(unary()); } if (at("+")) { i += 1; return unary(); } return power(); }
    function power() {
      const b = atom();
      if (!at("^")) return b;
      i += 1; return pow(b, expo());
    }
    function expo() { if (at("-")) { i += 1; return neg(expo()); } if (at("+")) i += 1; const b = atom(); if (at("^")) { i += 1; return pow(b, expo()); } return b; }
    // 夾在式子裡的定積分：∫_a^b … dt。上下限沒括號時 x^3^√x 讀成 x³ 到 √x，0^x^2 讀成 0 到 x²
    function bound() { const m = at("-"); if (m) i += 1; const b = atom(); return m ? neg(b) : b; }
    function integral() {
      i += 1; if (!at("_")) throw new Error("式子裡的 ∫ 要有上下限，例如 ∫_0^x sin(t) dt");
      i += 1; const t0 = tight; tight = true; let lo = bound(); if (!at("^")) throw new Error("∫ 少了上限"); i += 1; let hi = bound();
      if (at("^")) { i += 1; const z = expo(); if (isN(lo) || !hasAny(lo)) hi = pow(hi, z); else { lo = pow(lo, hi); hi = z; } }
      tight = t0;
      let d = 0, need = 1, j = i;
      for (; j < T.length; j += 1) { const t = T[j]; if (t.t === "(") d += 1; else if (t.t === ")") { d -= 1; if (d < 0) break; } else if (t.t === "∫" && !d) need += 1; else if (!d && t.t === "w" && t.v === "d" && T[j + 1] && T[j + 1].t === "w" && /^([a-zA-Z]|theta|phi)$/.test(T[j + 1].v)) { need -= 1; if (!need) break; j += 1; } }
      if (need || !T[j] || T[j].t === ")") throw new Error("∫ 後面少了 dt（對誰積）");
      let v = T[j + 1].v; let g = j > i ? parseT(T.slice(i, j)) : ONE; i = j + 2;
      if (hasSym(lo, v) || hasSym(hi, v)) { const w = ["t", "s", "u", "w"].find((n) => n !== v && !hasSym(g, n) && !hasSym(lo, n) && !hasSym(hi, n)); g = substVar(g, v, sym(w)); v = w; }
      return I(g, v, lo, hi);
    }
    function atom() {
      const k = peek(); if (!k) throw new Error("式子還沒打完");
      if (k.t === "n") { i += 1; const [w, f = ""] = k.v.split("."); return rat(BigInt(`${w}${f}` || "0"), 10n ** BigInt(f.length)); }
      if (k.t === "(") { i += 1; const b0 = bars; bars = 0; const x = expr(); bars = b0; if (!at(")")) throw new Error("少了右括號"); i += 1; return x; }
      if (k.t === "∫") return integral();
      if (k.t === "|") { i += 1; bars += 1; const x = expr(); if (!at("|")) throw new Error("絕對值少了另一邊"); bars -= 1; i += 1; return fn("abs", x); }
      if (k.t === "w") {
        i += 1;
        if (k.v === "i") throw new Error("這裡不做複數（i）");
        if (!FNAME.has(k.v)) return sym(k.v);
        let e = null;
        if (at("^")) { i += 1; e = expo(); }
        let f = k.v;
        if (e && is(e, -1) && ["sin", "cos", "tan", "sinh"].includes(f)) { f = `a${f}`; e = null; }
        let a;
        if (at("(")) a = atom();
        else if (at("|")) a = atom();
        else { // sin 2x、ln x：吃後面相鄰的數字與字母（到 + − * / 或下一個函數為止）
          const parts = []; if (at("-")) { i += 1; parts.push(NEG); }
          let first = true;
          while (peek() && ((peek().t === "n" && !(tight && !first)) || (peek().t === "w" && (first || !(tight || FNAME.has(peek().v) || (peek().v === "e" && T[i + 1] && T[i + 1].t === "^")))))) { parts.push(power()); first = false; }
          if (!parts.length || (parts.length === 1 && parts[0] === NEG)) throw new Error(`${k.v} 後面要接東西，例如 ${k.v}(x)`);
          // sin 2x cos x 的 x 之後是 cos → 上面已停；sin x (x+1) 的括號也不吃
          a = mul(parts);
        }
        const r = f === "cbrt" ? pow(a, rat(1, 3)) : fn(f, a);
        return e ? pow(r, e) : r;
      }
      throw new Error(k.t === ")" ? "多了右括號" : `「${k.v}」前面少了東西`);
    }
    const x = expr();
    if (i < T.length) throw new Error(T[i].t === ")" ? "多了右括號" : `看不懂「${T[i].v}」`);
    return x;
  }

  const api = { Undefined, rat, ZERO, ONE, NEG, TWO, HALF, E, PI, INF, sym, add, mul, pow, fn, neg, sub, div, sqrt, I, D, L, isN, isInt, is, num, eq, split, hasSym, map, subst, substVar, walk, size, ev, derivAt, quad, tanhSinh, close, same, PTS, diff, outer, expand, poly, unpoly, ratPoly, pmul, pdiv, pgcd, pdiff, factor, numden, cancel, content, recontent, mk2, tex, text, terms, parse, plain, negative, positive, hasPending, PARAM };
  root.BuzzCAS = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
