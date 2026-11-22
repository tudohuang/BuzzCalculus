// 立體模型（2026-11-22）：題目帶 problem.solid 時，題卡下方有一顆「轉轉看 3D 模型」。
// 延後載入（data-lazy="solid"）：點了才抓這支；沒有 WebGL 就照實說，題目照樣能做。
//
// 為什麼自己寫、不用 Three.js：要的東西很少 —— 一塊由不等式圍成的立體、幾個半透明的「原料」
// （兩根圓柱、一顆球）、一片可以拖的切片。600KB 的函式庫換這些不划算，而且要離線也能用。
//
// 立體的描述跟驗算器（tools/lib/verify_engine.js 的 solidIntegral）是同一份：
//   solid = {
//     region: ["x*x+z*z-1", "y*y+z*z-1"],   // 每一條 g ≤ 0，全部同時成立
//     box: [xmin,xmax, ymin,ymax, zmin,zmax], // 立體一定在盒子裡面（驗算器會檢查沒碰到盒子）
//     ghosts: [{ region: [...], label }],    // 半透明的原料（不算體積，只是讓人看出它從哪裡切出來）
//     profiles: [{ pts: [[x,y,z],…], label }],// 旋轉體的「被轉的那塊平面區域」
//     slice: { axis: "z", note: "…" },        // 切片方向；note 是答完才給的提示（截面長什麼樣）
//   }
// 曲面用 marching tetrahedra 從 F = max(g_i) 的零等值面長出來；法向量是 F 的數值梯度 ——
// 兩條約束交界的稜線上，梯度會選擋住的那一條，所以稜線是銳利的。
// 截面：切面上 F ≤ 0 的部分，把格子的每個三角形用 F 的線性內插裁掉外面那一半（面積順便算）。
(function () {
  "use strict";
  const t = typeof globalThis.t === "function" ? globalThis.t : (text, vars) => (vars ? String(text).replace(/\{(\w+)(?:\|[^}]*)?\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text);

  // 跟 graphCurveFn 同一套白名單：只准數字、xyz、運算子與 Math 的函數名
  function compile(src) {
    const cleaned = String(src || "");
    if (!/^[0-9xyz+\-*/().,^\sa-zA-Z]*$/.test(cleaned)) return null;
    try {
      const body = `"use strict"; const {sin,cos,tan,asin,acos,atan,atan2,log,exp,sqrt,abs,pow,hypot,min,max,PI,E}=Math; return (${cleaned.replace(/\^/g, "**")});`;
      const fn = new Function("x", "y", "z", body);
      fn(0.1, 0.2, 0.3);
      return fn;
    } catch (error) {
      return null;
    }
  }
  function field(region) {
    const gs = (region || []).map(compile);
    if (!gs.length || gs.some((g) => !g)) return null;
    return (x, y, z) => {
      let m = -Infinity;
      for (let i = 0; i < gs.length; i += 1) {
        const v = gs[i](x, y, z);
        if (!(v <= m)) m = v; // NaN 當成在外面
      }
      return Number.isFinite(m) ? m : 1e9;
    };
  }

  // ── marching tetrahedra ──────────────────────────────────
  // 每個立方體切六個四面體（沿 0–6 對角線）。輸出位置與法向量（F 的梯度，指向外面）。
  const CUBE = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
  const TETS = [[0, 5, 1, 6], [0, 1, 2, 6], [0, 2, 3, 6], [0, 3, 7, 6], [0, 7, 4, 6], [0, 4, 5, 6]];
  function mesh(F, box, cells) {
    const [x0, x1, y0, y1, z0, z1] = box;
    const span = Math.max(x1 - x0, y1 - y0, z1 - z0);
    const h = span / cells;
    const nx = Math.max(2, Math.ceil((x1 - x0) / h)), ny = Math.max(2, Math.ceil((y1 - y0) / h)), nz = Math.max(2, Math.ceil((z1 - z0) / h));
    const hx = (x1 - x0) / nx, hy = (y1 - y0) / ny, hz = (z1 - z0) / nz;
    const vals = new Float64Array((nx + 1) * (ny + 1) * (nz + 1));
    const idx = (i, j, k) => (k * (ny + 1) + j) * (nx + 1) + i;
    for (let k = 0; k <= nz; k += 1) for (let j = 0; j <= ny; j += 1) for (let i = 0; i <= nx; i += 1) {
      // 盒子外框一律算外面：立體貼到盒子邊（原料圓柱被盒子截斷）時曲面才會封口
      const edge = i === 0 || j === 0 || k === 0 || i === nx || j === ny || k === nz;
      vals[idx(i, j, k)] = edge ? Math.max(1e-6, F(x0 + i * hx, y0 + j * hy, z0 + k * hz)) : F(x0 + i * hx, y0 + j * hy, z0 + k * hz);
    }
    const pos = [];
    const eps = h * 0.35;
    const grad = (x, y, z) => {
      let gx = F(x + eps, y, z) - F(x - eps, y, z);
      let gy = F(x, y + eps, z) - F(x, y - eps, z);
      let gz = F(x, y, z + eps) - F(x, y, z - eps);
      const n = Math.hypot(gx, gy, gz) || 1;
      return [gx / n, gy / n, gz / n];
    };
    const p = new Array(8), v = new Array(8);
    for (let k = 0; k < nz; k += 1) for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
      let neg = 0;
      for (let c = 0; c < 8; c += 1) {
        const [a, b, d] = CUBE[c];
        v[c] = vals[idx(i + a, j + b, k + d)];
        p[c] = [x0 + (i + a) * hx, y0 + (j + b) * hy, z0 + (k + d) * hz];
        if (v[c] <= 0) neg += 1;
      }
      if (neg === 0 || neg === 8) continue;
      for (const tet of TETS) {
        const ins = tet.filter((c) => v[c] <= 0), outs = tet.filter((c) => v[c] > 0);
        if (!ins.length || !outs.length) continue;
        const cut = (a, b) => { const s = v[a] / (v[a] - v[b]); return [p[a][0] + s * (p[b][0] - p[a][0]), p[a][1] + s * (p[b][1] - p[a][1]), p[a][2] + s * (p[b][2] - p[a][2])]; };
        if (ins.length === 1 || ins.length === 3) {
          const lone = ins.length === 1 ? ins[0] : outs[0];
          const others = ins.length === 1 ? outs : ins;
          pos.push(cut(lone, others[0]), cut(lone, others[1]), cut(lone, others[2]));
        } else {
          const [a, b] = ins, [c, d] = outs;
          const q0 = cut(a, c), q1 = cut(a, d), q2 = cut(b, d), q3 = cut(b, c);
          pos.push(q0, q1, q2, q0, q2, q3);
        }
      }
    }
    const P = new Float32Array(pos.length * 3), N = new Float32Array(pos.length * 3);
    pos.forEach((q, n) => {
      P[3 * n] = q[0]; P[3 * n + 1] = q[1]; P[3 * n + 2] = q[2];
      const g = grad(q[0], q[1], q[2]);
      N[3 * n] = g[0]; N[3 * n + 1] = g[1]; N[3 * n + 2] = g[2];
    });
    return { P, N, count: pos.length };
  }

  // ── 截面：軸 axis 上 = s 的平面，(u, v) 是另外兩軸 ──────────
  const AXES = { x: [0, 1, 2], y: [1, 2, 0], z: [2, 0, 1] };
  function section(F, box, axis, s, cells) {
    const [a, u, w] = AXES[axis];
    const lo = [box[0], box[2], box[4]], hi = [box[1], box[3], box[5]];
    const n = cells;
    const du = (hi[u] - lo[u]) / n, dw = (hi[w] - lo[w]) / n;
    const at = (i, j) => { const q = [0, 0, 0]; q[a] = s; q[u] = lo[u] + i * du; q[w] = lo[w] + j * dw; return q; };
    const vals = new Float64Array((n + 1) * (n + 1));
    for (let j = 0; j <= n; j += 1) for (let i = 0; i <= n; i += 1) vals[j * (n + 1) + i] = F(...at(i, j));
    const tris = [];
    let area = 0;
    // 三角形 (p, f) 只留 f ≤ 0 那一側：Sutherland–Hodgman 對一條線性等值線裁
    const clip = (pts) => {
      const out = [];
      for (let k = 0; k < pts.length; k += 1) {
        const A = pts[k], B = pts[(k + 1) % pts.length];
        if (A[2] <= 0) out.push(A);
        if ((A[2] <= 0) !== (B[2] <= 0)) { const r = A[2] / (A[2] - B[2]); out.push([A[0] + r * (B[0] - A[0]), A[1] + r * (B[1] - A[1]), 0]); }
      }
      return out;
    };
    for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) {
      const c = (ii, jj) => [lo[u] + ii * du, lo[w] + jj * dw, vals[jj * (n + 1) + ii]];
      const q = [c(i, j), c(i + 1, j), c(i + 1, j + 1), c(i, j + 1)];
      for (const tri of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) {
        if (tri.every((r) => r[2] > 0)) continue;
        const poly = tri.every((r) => r[2] <= 0) ? tri : clip(tri);
        for (let k = 1; k + 1 < poly.length; k += 1) {
          const A = poly[0], B = poly[k], C = poly[k + 1];
          area += Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1])) / 2;
          tris.push([A[0], A[1]], [B[0], B[1]], [C[0], C[1]]);
        }
      }
    }
    return { tris, area, u, w, a };
  }

  // ── 小型 WebGL ──────────────────────────────────────────
  const VS = `attribute vec3 p; attribute vec3 n; uniform mat4 M; varying vec3 vn; varying vec3 vp;
    void main(){ vn = n; vp = p; gl_Position = M * vec4(p, 1.0); }`;
  const FS = `precision mediump float; varying vec3 vn; varying vec3 vp; uniform vec4 col; uniform vec3 eye; uniform float lit; uniform vec4 clip;
    void main(){
      if (dot(clip.xyz, vp) > clip.w) discard;
      vec3 N = normalize(vn); vec3 V = normalize(eye - vp);
      if (dot(N, V) < 0.0) N = -N;
      vec3 L = normalize(V + vec3(0.25, 0.2, 0.6));
      float d = max(dot(N, L), 0.0);
      float sp = pow(max(dot(reflect(-L, N), V), 0.0), 24.0);
      vec3 c = col.rgb * (0.38 + 0.62 * d) + vec3(0.18) * sp;
      gl_FragColor = vec4(mix(col.rgb, c, lit), col.a);
    }`;
  function program(gl) {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    return pr;
  }
  function perspective(fov, aspect, near, far) {
    const f = 1 / Math.tan(fov / 2), r = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * r, -1, 0, 0, 2 * far * near * r, 0];
  }
  function lookAt(eye, target, up) {
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((c) => c / l); };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const zA = norm(sub(eye, target)), xA = norm(cross(up, zA)), yA = cross(zA, xA);
    return [xA[0], yA[0], zA[0], 0, xA[1], yA[1], zA[1], 0, xA[2], yA[2], zA[2], 0, -dot(xA, eye), -dot(yA, eye), -dot(zA, eye), 1];
  }
  function mul(a, b) {
    const o = new Array(16).fill(0);
    for (let i = 0; i < 4; i += 1) for (let j = 0; j < 4; j += 1) for (let k = 0; k < 4; k += 1) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k];
    return o;
  }

  const fmt = (v) => (Math.abs(v) >= 100 ? v.toFixed(1) : Math.abs(v) >= 10 ? v.toFixed(2) : v.toFixed(3));
  const css = (name, fallback) => {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return value || fallback;
  };
  const rgb = (hex, alpha) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex);
    const n = m ? parseInt(m[1], 16) : 0x4a7fd0;
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, alpha];
  };

  const live = new Map(); // slot → viewer
  const opened = new Set(); // 這一頁打開過的題（重畫之後自動再掛上去）

  function mount(slot, problem, opts) {
    const solid = problem && problem.solid;
    if (!solid || live.has(slot)) return;
    opened.add(problem.id);
    const reveal = Boolean(opts && opts.reveal);
    const F = field(solid.region);
    const box = solid.box;
    if (!F || !Array.isArray(box) || box.length !== 6) { slot.innerHTML = `<p class="solid-note">${t("這題的立體描述讀不懂，先略過模型。")}</p>`; return; }
    slot.classList.add("is-open");
    // 截面提示是題目內容（不是介面字）：英文介面用 noteEn
    const english = window.BuzzI18n && window.BuzzI18n.lang && window.BuzzI18n.lang !== "zh";
    const noteText = solid.slice ? (english ? solid.slice.noteEn : solid.slice.note) || "" : "";
    const axis = (solid.slice && solid.slice.axis) || "z";
    const [ai] = AXES[axis];
    const sLo = box[2 * ai], sHi = box[2 * ai + 1];
    slot.innerHTML = `
      <div class="solid-stage">
        <canvas class="solid-canvas" width="640" height="460" aria-label="${t("可以拖曳旋轉的立體模型")}"></canvas>
        <p class="solid-hint">${t("拖曳旋轉 · 滾輪或兩指縮放 · 切片拉到最右邊看整塊")}</p>
      </div>
      <div class="solid-controls">
        <label class="solid-slice-row">
          <span>${t("切片 {axis} =", { axis })} <b data-solid-s></b></span>
          <input type="range" min="0" max="1000" value="620" data-solid-range aria-label="${t("切片位置")}" />
        </label>
        <div class="solid-legend">
          <span class="solid-swatch is-solid"></span>${t("要求體積的立體")}
          ${(solid.ghosts || []).length ? `<span class="solid-swatch is-ghost"></span>${t("原料（半透明）")}` : ""}
          ${(solid.profiles || []).length ? `<span class="solid-swatch is-profile"></span>${t("被轉的平面區域")}` : ""}
          <span class="solid-swatch is-cut"></span>${t("截面")}
        </div>
        <div class="solid-panel">
          <canvas class="solid-section" width="300" height="300" aria-label="${t("截面形狀")}"></canvas>
          ${reveal ? `<canvas class="solid-area" width="300" height="200" aria-label="${t("截面積 A 隨切片位置的變化")}"></canvas>` : ""}
          <div class="solid-readout" data-solid-readout></div>
        </div>
        ${reveal && noteText ? `<p class="solid-note">${noteText}</p>` : ""}
        ${reveal ? "" : `<p class="solid-note">${t("截面積與累積體積在答完之後才顯示 —— 先自己想截面長什麼樣子。")}</p>`}
      </div>`;
    const canvas = slot.querySelector(".solid-canvas");
    const gl = canvas.getContext("webgl", { antialias: true, premultipliedAlpha: false }) || canvas.getContext("experimental-webgl");
    if (!gl) { slot.querySelector(".solid-stage").innerHTML = `<p class="solid-note">${t("這個瀏覽器不支援 WebGL，看不到 3D 模型；截面圖照樣可以拖。")}</p>`; }
    const prog = gl && program(gl);

    const span = Math.max(box[1] - box[0], box[3] - box[2], box[5] - box[4]);
    const center = [(box[0] + box[1]) / 2, (box[2] + box[3]) / 2, (box[4] + box[5]) / 2];
    const buffers = [];
    const upload = (m, color, kind) => {
      if (!gl || !m.count) return;
      const pb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, m.P, gl.STATIC_DRAW);
      const nb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, nb); gl.bufferData(gl.ARRAY_BUFFER, m.N, gl.STATIC_DRAW);
      buffers.push({ pb, nb, count: m.count, color, kind, mode: m.mode || (gl && gl.TRIANGLES) });
      return buffers[buffers.length - 1];
    };
    const dark = document.documentElement.dataset.theme === "dark";
    const C = {
      solid: rgb(css("--blue", "#4a7fd0"), 1),
      ghost: dark ? [0.85, 0.85, 0.8, 0.2] : [0.42, 0.45, 0.5, 0.22],
      profile: rgb(css("--violet", "#8a6fd8"), 0.55),
      cut: rgb(css("--gold", "#d49a1f"), 1),
      plane: rgb(css("--gold", "#d49a1f"), 0.14),
      axes: [[0.86, 0.3, 0.3, 1], [0.3, 0.7, 0.4, 1], [0.35, 0.5, 0.9, 1]]
    };

    // 建模（48 格；手機 40 格）
    const cells = window.matchMedia && window.matchMedia("(pointer: coarse)").matches ? 40 : 52;
    upload(mesh(F, box, cells), C.solid, "solid");
    (solid.ghosts || []).forEach((ghost) => {
      const G = field(ghost.region);
      const gb = ghost.box || box;
      if (G) upload(mesh(G, gb, Math.round(cells * 0.8)), C.ghost, "ghost");
    });
    (solid.profiles || []).forEach((profile) => {
      const pts = profile.pts || [];
      if (pts.length < 3) return;
      const c = pts.reduce((s, q) => [s[0] + q[0] / pts.length, s[1] + q[1] / pts.length, s[2] + q[2] / pts.length], [0, 0, 0]);
      const tri = [];
      for (let k = 0; k < pts.length; k += 1) tri.push(c, pts[k], pts[(k + 1) % pts.length]);
      // 法向量用平面本身的（三個不共線的點掃一次），零向量會讓光照變成 NaN、整片發灰
      const e1 = pts[0].map((v, i) => pts[Math.floor(pts.length / 3)][i] - v), e2 = pts[0].map((v, i) => pts[Math.floor((2 * pts.length) / 3)][i] - v);
      const nn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const P = new Float32Array(tri.flat()), N = new Float32Array(tri.flatMap(() => nn));
      upload({ P, N, count: tri.length }, C.profile, "profile");
    });
    // 座標軸：從盒子的角落畫三條短線
    if (gl) {
      const L = span * 0.18, o = [box[0], box[2], box[4]];
      [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((d, i) => {
        const P = new Float32Array([...o, o[0] + d[0] * L, o[1] + d[1] * L, o[2] + d[2] * L]);
        upload({ P, N: new Float32Array(6), count: 2, mode: gl.LINES }, C.axes[i], "axis");
      });
    }
    let cutBuf = null, planeBuf = null;
    const drop = (b) => {
      const at = buffers.indexOf(b);
      if (at < 0) return;
      buffers.splice(at, 1);
      gl.deleteBuffer(b.pb); gl.deleteBuffer(b.nb);
    };

    // 截面積表（答完才畫 A(s) 與累積體積）
    const SAMPLES = 72;
    let table = null;
    const areaTable = () => {
      if (table) return table;
      // 先找立體在這條軸上從哪裡開始、到哪裡結束（A 從 0 跳到 4 的那種平底），再在裡面取樣：
      // 跨著跳點取樣的梯形會把平底切掉半格（扭轉塔的 4 會變成 3.94）
      const A = (s) => section(F, box, axis, s, 140).area;
      const coarse = [];
      for (let k = 0; k <= SAMPLES; k += 1) coarse.push(sLo + ((sHi - sLo) * k) / SAMPLES);
      const on = coarse.map((s) => A(s) > 0);
      const first = on.indexOf(true), last = on.lastIndexOf(true);
      table = [];
      if (first < 0) { coarse.forEach((s) => table.push([s, 0])); return table; }
      const edge = (outS, inS) => { let a = outS, b = inS; for (let i = 0; i < 24; i += 1) { const m = (a + b) / 2; if (A(m) > 0) b = m; else a = m; } return b; };
      const s0 = first > 0 ? edge(coarse[first - 1], coarse[first]) : sLo;
      const s1 = last < SAMPLES ? edge(coarse[last + 1], coarse[last]) : sHi;
      if (s0 > sLo) table.push([sLo, 0], [s0 - 1e-9, 0]);
      for (let k = 0; k <= SAMPLES; k += 1) { const s = s0 + ((s1 - s0) * k) / SAMPLES; table.push([s, A(s)]); }
      if (s1 < sHi) table.push([s1 + 1e-9, 0], [sHi, 0]);
      return table;
    };

    let theta = solid.view ? solid.view[0] : 0.75, phi = solid.view ? solid.view[1] : 0.42, dist = 2.7;
    let s = sLo + 0.62 * (sHi - sLo);
    let showSlice = true;
    let spin = true;

    const setSlice = (value) => {
      s = value;
      slot.querySelector("[data-solid-s]").textContent = fmt(s);
      const sec = section(F, box, axis, s, 110);
      const [a, u, w] = [sec.a, sec.u, sec.w];
      const to3 = (q) => { const r = [0, 0, 0]; r[a] = s; r[u] = q[0]; r[w] = q[1]; return r; };
      if (gl) {
        drop(cutBuf); drop(planeBuf);
        const nrm = [0, 0, 0]; nrm[a] = 1;
        if (sec.tris.length) {
          const P = new Float32Array(sec.tris.flatMap(to3));
          const N = new Float32Array(sec.tris.flatMap(() => nrm));
          cutBuf = upload({ P, N, count: sec.tris.length }, C.cut, "cut");
        } else cutBuf = null;
        const lo = [box[0], box[2], box[4]], hi = [box[1], box[3], box[5]];
        const corner = (cu, cw) => to3([cu ? hi[u] : lo[u], cw ? hi[w] : lo[w]]);
        const quad = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 0), corner(1, 1), corner(0, 1)];
        planeBuf = upload({ P: new Float32Array(quad.flat()), N: new Float32Array(quad.flatMap(() => nrm)), count: 6 }, C.plane, "plane");
      }
      drawSection(sec);
      draw();
    };

    const secCanvas = slot.querySelector(".solid-section");
    const drawSection = (sec) => {
      const ctx = secCanvas.getContext("2d");
      const W = secCanvas.width, H = secCanvas.height;
      ctx.clearRect(0, 0, W, H);
      const lo = [box[0], box[2], box[4]], hi = [box[1], box[3], box[5]];
      const ru = hi[sec.u] - lo[sec.u], rw = hi[sec.w] - lo[sec.w];
      const k = (W - 30) / Math.max(ru, rw);
      const X = (q) => 15 + (q[0] - lo[sec.u]) * k + ((W - 30) - ru * k) / 2;
      const Y = (q) => H - 15 - (q[1] - lo[sec.w]) * k - ((H - 30) - rw * k) / 2;
      ctx.strokeStyle = css("--line", "#ccc"); ctx.lineWidth = 1;
      ctx.strokeRect(X([lo[sec.u], 0]), Y([0, hi[sec.w]]), ru * k, rw * k);
      // 兩條座標軸（在範圍內才畫）
      ctx.strokeStyle = css("--line-strong", "#999");
      if (lo[sec.u] < 0 && hi[sec.u] > 0) { ctx.beginPath(); ctx.moveTo(X([0, 0]), Y([0, lo[sec.w]])); ctx.lineTo(X([0, 0]), Y([0, hi[sec.w]])); ctx.stroke(); }
      if (lo[sec.w] < 0 && hi[sec.w] > 0) { ctx.beginPath(); ctx.moveTo(X([lo[sec.u], 0]), Y([0, 0])); ctx.lineTo(X([hi[sec.u], 0]), Y([0, 0])); ctx.stroke(); }
      ctx.fillStyle = css("--gold", "#d49a1f");
      ctx.beginPath();
      for (let i = 0; i < sec.tris.length; i += 3) {
        ctx.moveTo(X(sec.tris[i]), Y(sec.tris[i]));
        ctx.lineTo(X(sec.tris[i + 1]), Y(sec.tris[i + 1]));
        ctx.lineTo(X(sec.tris[i + 2]), Y(sec.tris[i + 2]));
        ctx.closePath();
      }
      ctx.fill();
      ctx.fillStyle = css("--muted", "#777"); ctx.font = "12px sans-serif";
      const names = "xyz";
      ctx.fillText(names[sec.u] + " →", W - 34, H - 2);
      ctx.fillText(names[sec.w] + " ↑", 2, 12);
      const out = slot.querySelector("[data-solid-readout]");
      if (!reveal) { out.textContent = t("{axis} = {s} 的截面", { axis: names[sec.a], s: fmt(s) }); return; }
      const tab = areaTable();
      let vol = 0;
      for (let i = 1; i < tab.length && tab[i][0] <= s + 1e-12; i += 1) vol += ((tab[i][0] - tab[i - 1][0]) * (tab[i][1] + tab[i - 1][1])) / 2;
      let total = 0;
      for (let i = 1; i < tab.length; i += 1) total += ((tab[i][0] - tab[i - 1][0]) * (tab[i][1] + tab[i - 1][1])) / 2;
      out.innerHTML = `${t("截面積 A({axis}) ≈ {a}", { axis: names[sec.a], a: fmt(sec.area) })}<br>${t("從左端累積到這裡的體積 ≈ {v}（整塊 ≈ {total}）", { v: fmt(vol), total: fmt(total) })}`;
      drawArea(tab, sec.area);
    };
    const areaCanvas = slot.querySelector(".solid-area");
    const drawArea = (tab, current) => {
      if (!areaCanvas) return;
      const ctx = areaCanvas.getContext("2d");
      const W = areaCanvas.width, H = areaCanvas.height, pad = 22;
      ctx.clearRect(0, 0, W, H);
      const amax = Math.max(1e-9, ...tab.map((q) => q[1]));
      const X = (v) => pad + ((v - sLo) / (sHi - sLo)) * (W - 2 * pad);
      const Y = (a) => H - pad - (a / amax) * (H - 2 * pad);
      ctx.fillStyle = rgb(css("--gold", "#d49a1f"), 1).slice(0, 3).reduce((str, c, i) => str + Math.round(c * 255) + (i < 2 ? "," : ",0.28)"), "rgba(");
      ctx.beginPath(); ctx.moveTo(X(sLo), Y(0));
      tab.forEach((q) => { if (q[0] <= s) ctx.lineTo(X(q[0]), Y(q[1])); });
      ctx.lineTo(X(s), Y(current)); ctx.lineTo(X(s), Y(0)); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = css("--ink", "#222"); ctx.lineWidth = 1.6;
      ctx.beginPath(); tab.forEach((q, i) => (i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1])))); ctx.stroke();
      ctx.strokeStyle = css("--line-strong", "#999"); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pad, H - pad); ctx.lineTo(W - pad, H - pad); ctx.stroke();
      ctx.fillStyle = css("--muted", "#777"); ctx.font = "12px sans-serif";
      ctx.fillText(`A(${axis})`, 2, 12);
      ctx.fillText(fmt(sLo), pad - 6, H - 6); ctx.fillText(fmt(sHi), W - pad - 18, H - 6);
      ctx.fillText(axis, W - 10, H - pad + 4);
    };

    let raf = 0;
    const draw = () => {
      if (!gl || !prog || raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const w = canvas.clientWidth || 320, h = canvas.clientHeight || 240;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const R = dist * span;
        const eye = [center[0] + R * Math.cos(phi) * Math.cos(theta), center[1] + R * Math.cos(phi) * Math.sin(theta), center[2] + R * Math.sin(phi)];
        const M = mul(perspective(0.6, canvas.width / canvas.height, span * 0.05, span * 20), lookAt(eye, center, [0, 0, 1]));
        gl.useProgram(prog);
        gl.uniformMatrix4fv(gl.getUniformLocation(prog, "M"), false, new Float32Array(M));
        gl.uniform3fv(gl.getUniformLocation(prog, "eye"), new Float32Array(eye));
        const ap = gl.getAttribLocation(prog, "p"), an = gl.getAttribLocation(prog, "n");
        gl.enableVertexAttribArray(ap); gl.enableVertexAttribArray(an);
        gl.enable(gl.DEPTH_TEST);
        const cl = gl.getUniformLocation(prog, "clip");
        const axisN = [0, 0, 0]; axisN[ai] = 1;
        const pass = (b) => {
          if (b.kind === "solid" && showSlice) gl.uniform4f(cl, axisN[0], axisN[1], axisN[2], s + 1e-6 * span); else gl.uniform4f(cl, 0, 0, 0, 1);
          gl.bindBuffer(gl.ARRAY_BUFFER, b.pb); gl.vertexAttribPointer(ap, 3, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ARRAY_BUFFER, b.nb); gl.vertexAttribPointer(an, 3, gl.FLOAT, false, 0, 0);
          gl.uniform4fv(gl.getUniformLocation(prog, "col"), new Float32Array(b.color));
          gl.uniform1f(gl.getUniformLocation(prog, "lit"), b.kind === "axis" || b.kind === "plane" ? 0 : 1);
          gl.drawArrays(b.mode, 0, b.count);
        };
        // 不透明的先畫（立體、截面、座標軸），半透明的後畫而且不寫深度
        gl.disable(gl.BLEND); gl.depthMask(true);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        buffers.filter((b) => b.kind === "solid" || b.kind === "axis").forEach((b) => { gl.polygonOffset(1, 1); pass(b); });
        gl.polygonOffset(0, 0);
        if (showSlice) buffers.filter((b) => b.kind === "cut").forEach(pass);
        gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
        // 切片平面往後推一點，不跟金色切口搶同一個深度（會出現木紋般的閃爍）
        gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 2);
        if (showSlice) buffers.filter((b) => b.kind === "plane").forEach(pass);
        gl.disable(gl.POLYGON_OFFSET_FILL);
        buffers.filter((b) => b.kind === "profile" || b.kind === "ghost").forEach(pass);
        gl.depthMask(true);
      });
    };

    // 互動：拖曳轉、滾輪／兩指縮放；摸了就停止自轉
    const pointers = new Map();
    let pinch = 0;
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", (event) => { spin = false; pointers.set(event.pointerId, [event.clientX, event.clientY]); canvas.setPointerCapture(event.pointerId); });
    canvas.addEventListener("pointermove", (event) => {
      const prev = pointers.get(event.pointerId);
      if (!prev) return;
      if (pointers.size === 2) {
        pointers.set(event.pointerId, [event.clientX, event.clientY]);
        const [p1, p2] = [...pointers.values()];
        const d = Math.hypot(p1[0] - p2[0], p1[1] - p2[1]);
        if (pinch) dist = Math.min(6, Math.max(1, dist * (pinch / d)));
        pinch = d;
      } else {
        theta -= (event.clientX - prev[0]) * 0.01;
        phi = Math.max(-1.5, Math.min(1.5, phi + (event.clientY - prev[1]) * 0.01));
        pointers.set(event.pointerId, [event.clientX, event.clientY]);
      }
      draw();
    });
    const up = (event) => { pointers.delete(event.pointerId); pinch = 0; };
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("wheel", (event) => { event.preventDefault(); spin = false; dist = Math.min(6, Math.max(1, dist * Math.exp(event.deltaY * 0.001))); draw(); }, { passive: false });
    const range = slot.querySelector("[data-solid-range]");
    range.addEventListener("input", () => setSlice(sLo + ((sHi - sLo) * Number(range.value)) / 1000));

    let last = 0;
    const tick = (now) => {
      if (!live.has(slot)) return;
      if (spin && !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
        if (last) theta += (now - last) * 0.00025;
        draw();
      }
      last = now;
      requestAnimationFrame(tick);
    };
    live.set(slot, { dispose: () => { const ext = gl && gl.getExtension("WEBGL_lose_context"); if (ext) ext.loseContext(); } });
    setSlice(s);
    requestAnimationFrame(tick);
  }

  // 頁面重畫（答題、下一題）會把 slot 換掉：舊的釋放 WebGL，新的如果是打開過的題就自動再掛上去
  function sweep() {
    live.forEach((viewer, slot) => { if (!slot.isConnected) { viewer.dispose(); live.delete(slot); } });
    document.querySelectorAll(".solid-slot[data-solid-for]").forEach((slot) => {
      if (live.has(slot) || !opened.has(slot.dataset.solidFor)) return;
      const problem = (window.BUZZ_PROBLEMS || []).find((p) => p.id === slot.dataset.solidFor);
      if (problem) mount(slot, problem, { reveal: slot.dataset.reveal === "1" });
    });
  }
  if (typeof MutationObserver === "function" && document.body) {
    let queued = false;
    new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; sweep(); }); })
      .observe(document.body, { childList: true, subtree: true });
  }

  window.BuzzSolid = { mount, compile, field, section, mesh };
})();
