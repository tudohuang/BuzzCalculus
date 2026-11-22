// ∭_R f dV，R = { g_i ≤ 0 }（全部同時成立）—— 立體體積包（sv-）的獨立驗算。
// 不等式跟題目的 3D 模型（problem.solid.region，src/solid3d.js 畫的那一份）是同一串；
// 這裡不看作者的截面公式，直接從不等式數值積分。
//
// 三層都「先找結構再積分」：
//   內層 z：取樣找變號、二分出端點 → 每段的長度（或 ∫f dz）是精確的；端點上「是哪一條 g 在擋」記成簽名。
//   中層 y、外層 x：取樣看簽名哪裡變（段數變了＝支撐開始或結束；擋的那條換人＝扭折），
//   二分出斷點，每一塊光滑的段用 tanh-sinh（端點的 √ 型奇異它不怕）。
// 這樣扭折不會落在積分段內部，也不會因為某一層的節點全部踩空而安靜地算成 0。
"use strict";
const compile = (src) => new Function("x", "y", "z",
  `"use strict"; const {sin,cos,tan,asin,acos,atan,atan2,log,exp,sqrt,abs,pow,hypot,PI,E}=Math; return (${String(src).replace(/\^/g, "**")});`);

// tanh-sinh 節點（t ∈ [−3, 3]，步長 1/8）
const TS = (() => {
  const nodes = [];
  const h = 1 / 8;
  for (let k = -24; k <= 24; k++) {
    const t = k * h;
    const u = (Math.PI / 2) * Math.sinh(t);
    const x = Math.tanh(u);
    const w = (h * (Math.PI / 2) * Math.cosh(t)) / (Math.cosh(u) ** 2);
    nodes.push([x, w]);
  }
  return nodes;
})();
const tanhSinh = (f, a, b) => {
  const c = (a + b) / 2, r = (b - a) / 2;
  let s = 0;
  for (const [x, w] of TS) { const p = c + r * x; if (p > a && p < b) s += w * f(p); }
  return s * r;
};

function makeSolid(spec) {
  // order：積分順序（外、中、內）。預設 xyz。對 z 軸旋轉對稱的立體用 zxy —— 讓旋轉軸當最外層，
  // 中、內兩層看到的是圓盤／圓環，結構的變化都在內層精確解得出的地方。
  const order = spec.order || "xyz";
  const pick = [...order].map((c) => "xyz".indexOf(c));
  const back = (o, m, n) => { const q = [0, 0, 0]; q[pick[0]] = o; q[pick[1]] = m; q[pick[2]] = n; return q; };
  const wrap = (g) => (o, m, n) => { const q = back(o, m, n); return g(q[0], q[1], q[2]); };
  const gs = spec.region.map(compile).map(wrap);
  const f = spec.f ? wrap(compile(spec.f)) : null;
  const [x0, x1, y0, y1, z0, z1] = pick.flatMap((k) => [spec.box[2 * k], spec.box[2 * k + 1]]);
  const K = spec.samples || 24;
  const F = (x, y, z) => { let m = -Infinity; for (const g of gs) { const v = g(x, y, z); if (!(v <= m)) m = v; } return m; };
  const inside = (x, y, z) => F(x, y, z) <= 0;
  // 哪一條在擋：|g| 最小的那條。兩條幾乎一樣小（剛好在稜線上）時取編號小的 —— 不然稜線附近的簽名會隨機跳，
  // 外層的二分逼近稜線時每一步都看到「結構變了」，整個積分卡死（立方體繞對角線就是這樣卡住的）
  const active = (x, y, z) => { const v = gs.map((g) => Math.abs(g(x, y, z))); const best = Math.min(...v); return v.findIndex((w) => w <= best + 1e-9); };
  const golden = (h, a, b) => {
    const r = (Math.sqrt(5) - 1) / 2;
    let c = b - r * (b - a), d = a + r * (b - a), fc = h(c), fd = h(d);
    for (let i = 0; i < 40; i++) {
      if (fc < fd) { b = d; d = c; fd = fc; c = b - r * (b - a); fc = h(c); }
      else { a = c; c = d; fc = fd; d = a + r * (b - a); fd = h(d); }
      if (Math.min(fc, fd) < 0) break;
    }
    return fc < fd ? [c, fc] : [d, fd];
  };
  // 取樣＋「局部最小值往下探」：兩個取樣點之間藏著一小段（取樣全踩空）時，F 在那附近會有個正的小谷底，
  // 用黃金分割往下找，找到負的就當成多一個取樣點。回傳排好序的 [t, 值] 與最小值。
  const probe = (h, a, b, n, gaps) => {
    const pts = [];
    for (let j = 0; j <= n; j++) { const t = j === 0 ? a : j === n ? b : a + ((b - a) * (j - 0.3137 + 0.0419 * Math.sin(7.3 * j))) / n; pts.push([t, h(t)]); }
    const extra = [];
    for (let j = 0; j <= n; j++) {
      const v = pts[j][1];
      if (!(v > 0)) continue;
      const left = j > 0 ? pts[j - 1][1] : Infinity, right = j < n ? pts[j + 1][1] : Infinity;
      if (v <= left && v <= right) {
        const lo = pts[Math.max(0, j - 1)][0], hi = pts[Math.min(n, j + 1)][0];
        const [t, w] = golden(h, lo, hi);
        extra.push([t, w]);
      }
    }
    // 反過來也要看：兩個「在裡面」的取樣點之間夾著一道窄縫（甜甜圈的洞剛好在兩點之間），
    // F 在那裡有個負的小山頂 —— 往上找，翻到正的就多一個取樣點
    if (gaps) for (let j = 1; j < n; j++) {
      const v = pts[j][1];
      if (!(v <= 0) || v < pts[j - 1][1] || v < pts[j + 1][1]) continue;
      const [t, w] = golden((q) => -h(q), pts[j - 1][0], pts[j + 1][0]);
      extra.push([t, -w]);
    }
    const all = pts.concat(extra).sort((p, q) => p[0] - q[0]);
    let depth = Infinity; for (const p of all) if (p[1] < depth) depth = p[1];
    return { all, depth };
  };
  // 內層：回傳 { v, sig, depth }
  const inner = (x, y) => {
    const { all, depth } = probe((z) => F(x, y, z), z0, z1, K, true);
    let v = 0, sig = "";
    const root = (a, b, inA) => { for (let i = 0; i < 44; i++) { const m = (a + b) / 2; if (inside(x, y, m) === inA) a = m; else b = m; } return (a + b) / 2; };
    let prevZ = all[0][0], prevIn = all[0][1] <= 0, start = prevIn ? z0 : null, startAct = "B";
    for (let i = 1; i < all.length; i++) {
      const [z, val] = all[i];
      const isIn = val <= 0;
      if (isIn !== prevIn) {
        const zc = root(prevZ, z, prevIn);
        if (isIn) { start = zc; startAct = active(x, y, zc); }
        else { v += f ? tanhSinh((t) => f(x, y, t), start, zc) : zc - start; sig += startAct + "-" + active(x, y, zc) + ";"; start = null; }
      }
      prevZ = z; prevIn = isIn;
    }
    if (start !== null) { v += f ? tanhSinh((t) => f(x, y, t), start, z1) : z1 - start; sig += startAct + "-B;"; }
    return { v, sig, depth };
  };
  // 一層：找斷點 → 分段 tanh-sinh。g(t) 回傳 { v, sig, depth }
  const layer = (g, a, b, n, budget) => {
    const memo = new Map();
    // 斷點清單要排序（findCuts 只往右推，本來就單調；保險起見）
    const G = (t) => { let r = memo.get(t); if (!r) { r = g(t); memo.set(t, r); } return r; };
    const { all, depth } = probe((t) => G(t).depth, a, b, n);
    const cuts = [a];
    // 兩個取樣點之間可能不只一個斷點（窄條：一進一出都夾在同一格裡）。
    // 二分找到第一個之後，從它右邊重新看一次，直到右端的簽名對上為止。
    const findCuts = (lo, hi, sa, sb, guard) => {
      while (sa !== sb && guard-- > 0) {
        let l = lo, h = hi;
        for (let i = 0; i < 44; i++) { const m = (l + h) / 2; if (G(m).sig === sa) l = m; else h = m; }
        cuts.push((l + h) / 2);
        lo = h; sa = G(h).sig;
      }
    };
    for (let j = 0; j + 1 < all.length; j++) findCuts(all[j][0], all[j + 1][0], G(all[j][0]).sig, G(all[j + 1][0]).sig, 4);
    cuts.push(b);
    cuts.sort((p, q) => p - q);
    // 一塊一塊積。tanh-sinh 的節點順便當檢查：節點的簽名跟這一塊不一樣，
    // 表示裡面藏著一段沒被取樣看到的結構（A→B→A：前後同簽名、中間夾一段別的），切開重積。
    const piece = (lo, hi, sig, budget) => {
      const c = (lo + hi) / 2, r = (hi - lo) / 2;
      let s = 0; const seen = [];
      for (const [x, w] of TS) { const p = c + r * x; if (!(p > lo && p < hi)) continue; const R = G(p); if (Math.abs(x) < 0.999) seen.push([p, R.sig]); s += w * R.v; }
      if (budget <= 0 || seen.every((q) => q[1] === sig)) return s * r;
      const inner = [lo];
      for (let i = 0; i + 1 < seen.length; i++) {
        if (seen[i][1] === seen[i + 1][1]) continue;
        let l = seen[i][0], h = seen[i + 1][0];
        for (let k = 0; k < 44; k++) { const m = (l + h) / 2; if (G(m).sig === seen[i][1]) l = m; else h = m; }
        inner.push((l + h) / 2);
      }
      if (seen[0][1] !== sig || seen[seen.length - 1][1] !== sig) { /* 端點附近的節點不一樣：交給遞迴自己找 */ }
      inner.push(hi);
      let total = 0;
      for (let i = 0; i + 1 < inner.length; i++) {
        if (!(inner[i + 1] > inner[i])) continue;
        const ms = G(inner[i] + 0.3819660113 * (inner[i + 1] - inner[i])).sig;
        if (inner[i + 1] - inner[i] > 1e-10 * (b - a)) total += piece(inner[i], inner[i + 1], ms, budget - 1);
      }
      return total;
    };
    let v = 0; const sigs = [];
    for (let i = 0; i + 1 < cuts.length; i++) {
      if (!(cuts[i + 1] > cuts[i])) continue;
      const mid = G(cuts[i] + 0.3819660113 * (cuts[i + 1] - cuts[i]));
      if (cuts[i + 1] - cuts[i] < 1e-10 * (b - a)) continue;
      // 空的段也記一個 _：兩塊同簽名但中間隔著空隙（甜甜圈的兩邊）跟連成一塊是不同的結構
      const tag = mid.sig || "_";
      if (sigs[sigs.length - 1] !== tag) sigs.push(tag);
      if (!mid.sig && G(cuts[i] + 0.7236 * (cuts[i + 1] - cuts[i])).sig === "") continue;
      v += piece(cuts[i], cuts[i + 1], mid.sig, budget);
    }
    while (sigs[0] === "_") sigs.shift();
    while (sigs[sigs.length - 1] === "_") sigs.pop();
    return { v, sig: sigs.join("|"), depth };
  };
  const M = spec.grid || 32;
  const middle = (x) => layer((y) => inner(x, y), y0, y1, M, 2);
  return {
    integral: () => layer(middle, x0, x1, spec.outerGrid || 2 * M, 0).v,
    touchesBox: () => {
      const n = 40, L = (p, q, t) => p + (q - p) * t;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
        const u = i / n, w = j / n;
        const pts = [[x0, L(y0, y1, u), L(z0, z1, w)], [x1, L(y0, y1, u), L(z0, z1, w)], [L(x0, x1, u), y0, L(z0, z1, w)], [L(x0, x1, u), y1, L(z0, z1, w)], [L(x0, x1, u), L(y0, y1, w), z0], [L(x0, x1, u), L(y0, y1, w), z1]];
        for (const p of pts) if (inside(...p)) return p;
      }
      return null;
    }
  };
}
// 踩過的坑（每一條都是一個很有自信的錯數字）：
//   · 立體在兩個取樣點之間的窄條（邊緣一進一出都夾在同一格）：只找到一個斷點，整條被跳過 → findCuts 要往右再看
//   · 拿段的正中間判斷「這段是空的」：正中間常常剛好是對稱軸（y = 0 時鑽穿的圓木量零）→ 用黃金比例點
//   · 甜甜圈的洞剛好在兩個 z 取樣點之間 → 內層也要往上找「負的小山頂」
//   · 兩塊同簽名、中間隔著空隙 vs 連成一塊 → 簽名裡空段記成 _
//   · 取樣格點跟對角線扭折重合（x、y 用同一組格點，y = x 上兩條約束同時擋）→ 格點加無理偏移
//   · 繞 z 軸對稱的立體用 xyz 順序會在外層撞到圓的切點（誤差 5e-4）→ 題目的 verify 指定 order: zxy
// 盒子必須完整包住立體：碰到盒子＝立體被截斷，算出來的數不能信 → 呼叫端回報無法驗證。
module.exports = { makeSolid, compile };

