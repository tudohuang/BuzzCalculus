// 從 app.js 搬出去的獨立畫面片段：本週戰報與成就分享卡（canvas 畫 PNG，全部本地），
// 以及題目圖形的 SVG 渲染器（2026-09-21 搬來：script 標籤預算滿了，不開新檔）。
//
// 從 app.js 搬出來（2026-09-16）：app.js 預算到頂，而畫圖這種東西本來就不該住在主程式。
// 資料一律不出裝置：圖在本機畫、本機下載或走系統分享，分不分享由使用者決定。
// 用法：const shareCards = window.BuzzShareCards.create({ loadRecords, showAppNotice, trackEvent,
//   abilityProfile, activityCounts, practiceStreakInfo, activeDaysInLastWeek, localDateKey,
//   activityLevel, xpLevelInfo, siteUrl });

(function () {
  "use strict";
  // 語言層：t() 由 src/kernel/i18n.js 掛在 globalThis；node 的驗證器直接 require 這一支時沒有它，
  // 就原樣印出（佔位符照填），所以每個模組都能單獨載入。
  const t = typeof globalThis.t === "function" ? globalThis.t : (text, vars) => (vars ? String(text).replace(/\{(\w+)(?:\|[^}]*)?\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text);

  function create(deps) {
    const { loadRecords, showAppNotice, abilityProfile, activityCounts, practiceStreakInfo, activeDaysInLastWeek, localDateKey, activityLevel, xpLevelInfo, siteUrl, problemById, problemRank, topicLabel } = deps;

    // 今天答對的題裡最硬的一題：純數字的卡沒有梗，「今天啃下 R5」才有人想試
    function hardestToday(records) {
      const today = localDateKey(new Date());
      let best = null;
      (records.history || []).forEach((session) => {
        if (!session || !session.finishedAt || localDateKey(new Date(session.finishedAt)) !== today) return;
        (session.answers || []).forEach((answer) => {
          if (!answer || !answer.correct) return;
          const problem = problemById(answer.problemId);
          if (!problem) return;
          const rank = problemRank(problem);
          if (!best || rank > best.rank || (rank === best.rank && answer.elapsed < best.elapsed)) {
            best = { rank, elapsed: Number(answer.elapsed || 0), topic: topicLabel(problem.topic) };
          }
        });
      });
      return best;
    }

    // ── 本週戰報（Canvas 生成 PNG，全部本地）──────────────────────
    //
    // 成長要「可見、可分享」才會變成留存與獲客 —— 但資料一律不出裝置：
    // 圖在本機 canvas 畫、本機下載，分不分享由使用者自己決定。
    function weeklyShareData(records) {
      const cutoff = Date.now() - 7 * 86400000;
      let answered = 0;
      let correctCount = 0;
      let seconds = 0;
      (records.history || []).forEach((session) => {
        const at = Date.parse(session.finishedAt || "");
        if (!Number.isFinite(at) || at < cutoff) return;
        (session.answers || []).forEach((answer) => {
          answered += 1;
          if (answer.correct) correctCount += 1;
          seconds += Number(answer.elapsed || 0);
        });
      });
      const profile = abilityProfile(records);
      const counts = activityCounts(records);
      const streak = practiceStreakInfo(records, counts);
      return {
        answered,
        accuracy: answered ? Math.round((correctCount / answered) * 100) : 0,
        minutes: Math.round(seconds / 60),
        days: activeDaysInLastWeek(records),
        streak: streak.streak || 0,
        trend: profile && profile.trend ? profile.trend.d7 : null,
        up: profile && profile.trend ? profile.trend.fastestUp : null,
        counts
      };
    }

    function downloadWeeklyReport() {
      const records = loadRecords();
      const data = weeklyShareData(records);
      if (!data.answered) {
        showAppNotice(t("這七天還沒有作答紀錄 —— 先練一場再來領戰報。"));
        return;
      }
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const ui = "'Segoe UI', 'Noto Sans TC', system-ui, sans-serif";

      // 底：米紙色 + 頂部金帶（跟 app 同一套視覺語言）
      ctx.fillStyle = "#f5f3ed";
      ctx.fillRect(0, 0, 1080, 1350);
      ctx.fillStyle = "#e4b447";
      ctx.fillRect(0, 0, 1080, 14);

      ctx.fillStyle = "#20211f";
      ctx.font = `800 54px ${ui}`;
      ctx.fillText(t("BuzzCalculus 週報"), 72, 128);
      ctx.fillStyle = "#6d6a60";
      ctx.font = `600 30px ${ui}`;
      const end = new Date();
      const start = new Date(end.getTime() - 6 * 86400000);
      const dateOf = (d) => `${d.getMonth() + 1}/${d.getDate()}`;
      ctx.fillText(`${dateOf(start)} – ${dateOf(end)}`, 72, 180);

      const stat = (x, y, value, label) => {
        ctx.fillStyle = "#20211f";
        ctx.font = `800 96px ${ui}`;
        ctx.fillText(String(value), x, y);
        ctx.fillStyle = "#6d6a60";
        ctx.font = `700 32px ${ui}`;
        ctx.fillText(label, x, y + 48);
      };
      stat(72, 340, data.answered, t("題"));
      stat(400, 340, `${data.accuracy}%`, t("正確率"));
      stat(732, 340, data.minutes, t("分鐘"));
      stat(72, 540, data.days, t("天有練"));
      stat(400, 540, data.streak, t("連勝天數"));
      if (data.trend !== null) stat(732, 540, `${data.trend > 0 ? "+" : ""}${data.trend}`, t("能力變化（7 天）"));

      if (data.up) {
        ctx.fillStyle = "#14663f";
        ctx.font = `800 40px ${ui}`;
        ctx.fillText(`${t("本週進步最快：{label} +{delta}", { label: data.up.label, delta: data.up.delta })}`, 72, 700);
      }

      // 七天熱力條
      const todayKeyLocal = new Date();
      todayKeyLocal.setHours(12, 0, 0, 0);
      for (let index = 6; index >= 0; index -= 1) {
        const day = new Date(todayKeyLocal.getTime() - index * 86400000);
        const count = data.counts[localDateKey(day)] || 0;
        const level = activityLevel(count);
        const x = 72 + (6 - index) * 140;
        ctx.fillStyle = ["#e8e4d8", "#f2d9a0", "#eec564", "#e4b447", "#b28d21"][level] || "#e8e4d8";
        ctx.beginPath();
        ctx.roundRect(x, 780, 120, 120, 18);
        ctx.fill();
        ctx.fillStyle = "#6d6a60";
        ctx.font = `700 26px ${ui}`;
        ctx.fillText(dateOf(day), x + 18, 940);
      }

      ctx.fillStyle = "#20211f";
      ctx.font = `700 34px ${ui}`;
      ctx.fillText(t("每一題的答案都經過獨立數值驗算。"), 72, 1180);
      ctx.fillStyle = "#6d6a60";
      ctx.font = `600 30px ${ui}`;
      ctx.fillText("buzz-calculus.vercel.app", 72, 1240);

      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `buzzcalculus-week-${new Date().toISOString().slice(0, 10)}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      }, "image/png");
    }

    // ── 成就分享卡（Canvas 生成 PNG，全部本地）───────────────────
    //
    // 連勝與 XP 只在自己的首頁上看得到的話，它們什麼都不是 —— 它們的意義是「拿去給人看」。
    // 圖在本機畫；手機能走系統分享（navigator.share 帶檔案，直接進 IG／LINE），
    // 不行就下載 PNG。資料一律不出裝置，跟週報同一套原則。
    function achievementShareData(records) {
      const counts = activityCounts(records);
      const streak = practiceStreakInfo(records, counts);
      const level = xpLevelInfo(records.xp);
      const answered = Number(records.totalAnswered || 0);
      const correct = Number(records.totalCorrect || 0);
      return {
        streak: streak.streak || 0,
        level: level.level,
        xp: Math.max(0, Math.floor(Number(records.xp) || 0)),
        answered,
        accuracy: answered ? Math.round((correct / answered) * 100) : 0,
        week: weeklyShareData(records),
        today: hardestToday(records)
      };
    }

    function drawAchievementCard(data) {
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      const ui = "'Segoe UI', 'Noto Sans TC', system-ui, sans-serif";
      // 深底金字：社群動態牆上米紙色會糊掉，深色卡才跳得出來
      ctx.fillStyle = "#20211f";
      ctx.fillRect(0, 0, 1080, 1350);
      ctx.fillStyle = "#e4b447";
      ctx.fillRect(0, 0, 1080, 14);

      ctx.fillStyle = "#f5f3ed";
      ctx.font = `800 54px ${ui}`;
      ctx.fillText("BuzzCalculus", 72, 128);
      ctx.fillStyle = "#b8b3a4";
      ctx.font = `600 30px ${ui}`;
      const today = new Date();
      ctx.fillText(`${t("{getFullYear}/{v}/{getDate} · 微積分反射訓練", { getFullYear: today.getFullYear(), v: today.getMonth() + 1, getDate: today.getDate() })}`, 72, 180);

      ctx.fillStyle = "#e4b447";
      ctx.font = `800 210px ${ui}`;
      ctx.fillText(`Lv.${data.level}`, 64, 470);
      ctx.fillStyle = "#f5f3ed";
      ctx.font = `700 40px ${ui}`;
      ctx.fillText(`${data.xp} XP`, 72, 540);

      const stat = (x, y, value, label) => {
        ctx.fillStyle = "#f5f3ed";
        ctx.font = `800 96px ${ui}`;
        ctx.fillText(String(value), x, y);
        ctx.fillStyle = "#b8b3a4";
        ctx.font = `700 32px ${ui}`;
        ctx.fillText(label, x, y + 48);
      };
      stat(72, 760, data.streak, t("天連勝"));
      stat(400, 760, data.answered, t("題累計"));
      stat(732, 760, `${data.accuracy}%`, t("正確率"));
      stat(72, 960, data.week.answered, t("本週題數"));
      stat(400, 960, data.week.days, t("本週有練的天數"));
      stat(732, 960, data.week.minutes, t("本週分鐘"));

      if (data.today) {
        ctx.fillStyle = "#e4b447";
        ctx.font = `800 40px ${ui}`;
        ctx.fillText(`${t("今天啃下的最硬一題：R{rank} {topic}", { rank: data.today.rank, topic: data.today.topic })}${data.today.elapsed ? ` ${t("· {elapsed} 秒", { elapsed: data.today.elapsed })}` : ""}`, 72, 1100);
      }

      ctx.fillStyle = "#f5f3ed";
      ctx.font = `700 34px ${ui}`;
      ctx.fillText(t("每一題的答案都經過獨立數值驗算。"), 72, 1180);
      ctx.fillStyle = "#b8b3a4";
      ctx.font = `600 30px ${ui}`;
      ctx.fillText("buzz-calculus.vercel.app", 72, 1240);
      return canvas;
    }

    function downloadBlob(blob, fileName) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    }

    function shareAchievementCard(from) {
      const records = loadRecords();
      const data = achievementShareData(records);
      if (!data.answered) {
        showAppNotice(t("還沒有作答紀錄 —— 先練一場，卡片才有東西可以秀。"));
        return;
      }
      const canvas = drawAchievementCard(data);
      if (!canvas) return;
      const fileName = `buzzcalculus-lv${data.level}-${new Date().toISOString().slice(0, 10)}.png`;
      canvas.toBlob((blob) => {
        if (!blob) return;
        const nav = window.navigator;
        const file = typeof File === "function" ? new File([blob], fileName, { type: "image/png" }) : null;
        if (file && nav && typeof nav.share === "function" && typeof nav.canShare === "function" && nav.canShare({ files: [file] })) {
          nav.share({ files: [file], title: "BuzzCalculus", text: `${t("Lv.{level} · 連勝 {streak} 天 · {siteUrl}", { level: data.level, streak: data.streak, siteUrl: siteUrl() })}` })
            .catch(() => { /* 使用者取消分享：不下載、不吵 */ });
          return;
        }
        downloadBlob(blob, fileName);
        showAppNotice(t("成就卡已存成 PNG，貼到 IG 或群組吧。"));
      }, "image/png");
    }

    // 分享一張圖：手機走系統分享（帶檔案與文字），不行就下載 PNG 並呼叫 onFallback（例如順便複製文字）
    function shareCanvas(canvas, fileName, text, onFallback) {
      canvas.toBlob((blob) => {
        if (!blob) return;
        const nav = window.navigator;
        const file = typeof File === "function" ? new File([blob], fileName, { type: "image/png" }) : null;
        if (file && nav && typeof nav.share === "function" && typeof nav.canShare === "function" && nav.canShare({ files: [file] })) {
          nav.share({ files: [file], title: "BuzzCalculus", text }).catch(() => { /* 使用者取消 */ });
          return;
        }
        downloadBlob(blob, fileName);
        if (onFallback) onFallback();
      }, "image/png");
    }

    // ── 每日一題成績卡：跟 Wordle 一樣，一張圖就說完 ──
    // data = { dateKey, emoji, rank, elapsed, correct, streak, text }
    function shareDailyOneCard(data, onFallback) {
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1080;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const ui = "'Segoe UI', 'Noto Sans TC', 'Segoe UI Emoji', 'Apple Color Emoji', system-ui, sans-serif";
      ctx.fillStyle = "#20211f";
      ctx.fillRect(0, 0, 1080, 1080);
      ctx.fillStyle = "#e4b447";
      ctx.fillRect(0, 0, 1080, 14);
      ctx.fillStyle = "#f5f3ed";
      ctx.font = `800 54px ${ui}`;
      ctx.fillText(t("BuzzCalculus 每日一題"), 72, 128);
      ctx.fillStyle = "#b8b3a4";
      ctx.font = `600 34px ${ui}`;
      ctx.fillText(data.dateKey, 72, 184);
      ctx.font = `700 180px ${ui}`;
      ctx.fillStyle = "#f5f3ed";
      ctx.fillText(data.emoji, 64, 470);
      ctx.fillStyle = "#e4b447";
      ctx.font = `800 72px ${ui}`;
      ctx.fillText(data.correct ? `${t("R{rank} · {elapsed} 秒", { rank: data.rank, elapsed: data.elapsed })}` : `${t("R{rank} · 明天再來", { rank: data.rank })}`, 72, 620);
      if (data.streak > 1) {
        ctx.fillStyle = "#f5f3ed";
        ctx.font = `700 48px ${ui}`;
        ctx.fillText(`${t("🔥 連續 {streak} 天", { streak: data.streak })}`, 72, 720);
      }
      ctx.fillStyle = "#f5f3ed";
      ctx.font = `700 34px ${ui}`;
      ctx.fillText(t("全站同一題，一天一次。你來試試？"), 72, 900);
      ctx.fillStyle = "#b8b3a4";
      ctx.font = `600 30px ${ui}`;
      ctx.fillText("buzz-calculus.vercel.app", 72, 960);
      shareCanvas(canvas, `buzzcalculus-daily-${data.dateKey}.png`, data.text, onFallback);
    }

    return { weeklyShareData, downloadWeeklyReport, shareAchievementCard, shareDailyOneCard };
  }

  window.BuzzShareCards = { create };
})();

/* ── 題目圖形：problem.graph → inline SVG（座標軸、格線、折線、函數曲線、塗色區域、點與標籤） ──
   純函式：只讀 problem.graph 與 opts，escapeAttr 由呼叫端傳進來。互動（點位、拖切線）的覆蓋層由 opts.overlay 給。 */
(function () {
  "use strict";
  // 語言層：t() 由 src/kernel/i18n.js 掛在 globalThis；node 的驗證器直接 require 這一支時沒有它，
  // 就原樣印出（佔位符照填），所以每個模組都能單獨載入。
  const t = typeof globalThis.t === "function" ? globalThis.t : (text, vars) => (vars ? String(text).replace(/\{(\w+)(?:\|[^}]*)?\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text);

  // variable：參數曲線與極座標用 t（課程的圖）；題目一律是 x
  function graphCurveFn(expr, variable) {
    const cleaned = String(expr || "");
    if (!/^[0-9x+\-*/().,^\sa-z]*$/i.test(cleaned)) return null;
    try {
      // 一元負號後面接次方：JS 的 -x**2 是語法錯誤，整條曲線默默不見（exp(-x^2) 踩過好幾次）。開頭或 ( , + - * / 後面的負號改成 -1*；^ 後面的（2^-x）不動。
      const body = `"use strict"; const {sin,cos,tan,asin,acos,atan,log,exp,sqrt,abs,pow,sinh,cosh,tanh,PI,E}=Math; return (${cleaned.replace(/(^|[(,+\-*/])(\s*)-(?=\s*[0-9a-z.(])/gi, "$1$2-1*").replace(/\^/g, "**")});`;
      const fn = new Function(variable === "t" ? "t" : "x", body);
      // 探針不能只戳 x=1：1/(x−1) 在那裡是 ∞，會被當成壞式子（作圖題實測抓到）。
      // 三個點都是 ±∞ 才算壞。
      const probes = [1, 0.37, 2.61].map(fn);
      if (probes.every((probe) => !Number.isFinite(probe) && !Number.isNaN(probe))) return null;
      return fn;
    } catch (error) {
      return null;
    }
  }

  function renderProblemGraph(problem, opts, escapeAttr) {
    opts = opts || {};
    const graph = problem && problem.graph;
    if (!graph || !Array.isArray(graph.window) || graph.window.length !== 4) return "";
    const [xmin, xmax, ymin, ymax] = graph.window.map(Number);
    if (!(xmax > xmin) || !(ymax > ymin)) return "";
    const width = 320;
    const pad = 18;
    // equal：x、y 同一個比例尺（極座標的圓要是圓）；高度跟著窗算，夾在 140–360
    const height = graph.equal ? Math.round(Math.max(140, Math.min(360, 2 * pad + ((width - 2 * pad) * (ymax - ymin)) / (xmax - xmin)))) : 220;
    const sx = (x) => pad + ((x - xmin) / (xmax - xmin)) * (width - 2 * pad);
    const sy = (y) => height - pad - ((y - ymin) / (ymax - ymin)) * (height - 2 * pad);
    const parts = [];
    // 題目的窗都在 2–100 之間，照舊的四檔；課程的放大／拉遠鏡頭會到 0.001 或 10⁶，改用 1–2–5 的刻度
    const gridStep = (range) => {
      if (range >= 2 && range <= 100) return range <= 8 ? 1 : range <= 16 ? 2 : range <= 40 ? 5 : 10;
      const raw = range / (range >= 2000 ? 4 : 6); // 大數字的刻度字寬，少放幾個
      const unit = Math.pow(10, Math.floor(Math.log10(raw)));
      return unit * (raw / unit >= 5 ? 5 : raw / unit >= 2 ? 2 : 1);
    };
    const tick = (v) => String(Number(v.toPrecision(6)));
    const gx = gridStep(xmax - xmin);
    const gy = gridStep(ymax - ymin);
    const showTicks = graph.ticks !== false;
    // 刻度數字貼著軸；軸在窗外時貼著窗的邊（不然數字畫到畫布外面去）
    const tickY = Math.min(height - 4, Math.max(pad + 10, sy(0) + 12));
    // y 軸貼著左框（窗從 x = 0 開始）或在窗外時，數字改放到軸的右邊，不壓在軸線上、不被裁掉
    const yTickStart = sx(0) - 5 < pad + 20;
    const tickX = yTickStart ? Math.max(sx(0), pad) + 4 : Math.min(width - 4, sx(0) - 5);
    for (let x = Math.ceil(xmin / gx - 1e-9) * gx; x <= xmax + 1e-9 * gx; x += gx) {
      parts.push(`<line x1="${sx(x)}" y1="${sy(ymin)}" x2="${sx(x)}" y2="${sy(ymax)}" stroke="var(--line)" stroke-width="1"/>`);
      if (showTicks && Math.abs(x) > 1e-9 * gx) parts.push(`<text x="${sx(x)}" y="${tickY}" font-size="9" text-anchor="middle" fill="var(--muted)">${tick(x)}</text>`);
    }
    for (let y = Math.ceil(ymin / gy - 1e-9) * gy; y <= ymax + 1e-9 * gy; y += gy) {
      parts.push(`<line x1="${sx(xmin)}" y1="${sy(y)}" x2="${sx(xmax)}" y2="${sy(y)}" stroke="var(--line)" stroke-width="1"/>`);
      if (showTicks && Math.abs(y) > 1e-9 * gy) parts.push(`<text x="${tickX}" y="${sy(y) + 3}" font-size="9" text-anchor="${yTickStart ? "start" : "end"}" fill="var(--muted)">${tick(y)}</text>`);
    }
    if (ymin <= 0 && ymax >= 0) parts.push(`<line x1="${sx(xmin)}" y1="${sy(0)}" x2="${sx(xmax)}" y2="${sy(0)}" stroke="var(--line-strong)" stroke-width="1.4"/>`);
    if (xmin <= 0 && xmax >= 0) parts.push(`<line x1="${sx(0)}" y1="${sy(ymin)}" x2="${sx(0)}" y2="${sy(ymax)}" stroke="var(--line-strong)" stroke-width="1.4"/>`);
    const strokes = ["var(--blue)", "var(--red)", "var(--green)", "var(--violet)"];
    // 課程的圖用顏色名字（blue／red／…），題目照舊直接寫 var(--x) 或不寫
    const paint = (name, fallback) => (/^(blue|red|green|violet|gold|muted|ink)$/.test(String(name)) ? `var(--${name})` : name || fallback);
    const toPath = (pts) => pts.map((pt, i) => `${i ? "L" : "M"}${sx(pt[0]).toFixed(1)},${sy(pt[1]).toFixed(1)}`).join(" ");
    // 參數曲線 {x, y, t:[a,b]} 與極座標 {r, t:[a,b]}：取樣成點列
    const sampleT = (fx, fy, range, steps) => {
      const pts = [];
      const [a, b] = (range || [0, 2 * Math.PI]).map(Number);
      for (let i = 0; i <= steps; i += 1) { const t0 = a + ((b - a) * i) / steps; pts.push([fx(t0), fy(t0)]); }
      return pts;
    };
    const polarPts = (spec, steps) => {
      const r = graphCurveFn(spec.r, "t");
      return r ? sampleT((t0) => r(t0) * Math.cos(t0), (t0) => r(t0) * Math.sin(t0), spec.t, steps) : null;
    };
    // 塗色區域（面積題）：{ pts } 是多邊形頂點，或 { expr, from, to } 是曲線與 x 軸之間的區域
    // （課程另外有 expr2：兩條曲線之間；polar：極座標扇形區域）
    (graph.fills || []).forEach((fill) => {
      let pts = Array.isArray(fill.pts) ? fill.pts.slice() : null;
      if (!pts && fill.polar) pts = [[0, 0]].concat(polarPts(fill.polar, 120) || []);
      if (!pts && fill.expr) {
        const fn = graphCurveFn(fill.expr);
        const low = fill.expr2 ? graphCurveFn(fill.expr2) : () => 0;
        const a = Number(fill.from); const b = Number(fill.to);
        if (fn && low && Number.isFinite(a) && Number.isFinite(b)) {
          const clampY = (y) => Math.max(ymin, Math.min(ymax, y));
          pts = [[a, clampY(low(a))]];
          for (let i = 0; i <= 80; i += 1) { const x = a + ((b - a) * i) / 80; const y = fn(x); if (Number.isFinite(y)) pts.push([x, clampY(y)]); }
          for (let i = 80; i >= 0; i -= 1) { const x = a + ((b - a) * i) / 80; const y = low(x); if (Number.isFinite(y)) pts.push([x, clampY(y)]); }
        }
      }
      if (!pts || pts.length < 3) return;
      parts.push(`<path d="${toPath(pts)} Z" fill="${paint(fill.color, "var(--blue)")}" fill-opacity="${Number(fill.opacity) || 0.16}" ${fill.stroke ? `stroke="${paint(fill.stroke)}" stroke-width="1" stroke-opacity="0.7"` : `stroke="none"`}/>`);
    });
    (graph.polylines || []).forEach((pts, index) => {
      if (!Array.isArray(pts) || pts.length < 2) return;
      parts.push(`<path d="${toPath(pts)}" fill="none" stroke="${strokes[index % strokes.length]}" stroke-width="2.2" stroke-linejoin="round"/>`);
    });
    (graph.dashed || []).forEach((pts) => {
      if (!Array.isArray(pts) || pts.length < 2) return;
      parts.push(`<path d="${toPath(pts)}" fill="none" stroke="var(--muted)" stroke-width="1.6" stroke-dasharray="5 4"/>`);
    });
    // 作圖題：作答時格子是空的（曲線由作答層疊上去），題庫預覽也是空的（畫出來就是答案）；
    // 只有 opts.reveal 的地方（錯題本回顧）把正解曲線照 pieces 一段一段畫出來（分段畫才不會把漸近線兩側連起來）。
    const sketchCurves = problem.sketch && problem.sketch.expr && opts.reveal && window.BuzzGraphSketch
      ? window.BuzzGraphSketch.piecesOf(problem).map((piece) => ({ expr: problem.sketch.expr, domain: piece }))
      : [];
    // 曲線：{ expr, domain }（題目）；課程另外有 param／polar／pts、color、dashed、width。
    // 跑出窗外或沒定義的地方斷開重起一段 —— 不然漸近線兩側會被一條直線接起來。
    (graph.curves || []).concat(sketchCurves).forEach((curve, index) => {
      if (!curve) return;
      let pts = Array.isArray(curve.pts) ? curve.pts : null;
      if (!pts && curve.param) {
        const fx = graphCurveFn(curve.param.x, "t");
        const fy = graphCurveFn(curve.param.y, "t");
        if (fx && fy) pts = sampleT(fx, fy, curve.param.t, 240);
      }
      if (!pts && curve.polar) pts = polarPts(curve.polar, 240);
      if (!pts) {
        const fn = graphCurveFn(curve.expr);
        if (!fn) return;
        const [a, b] = Array.isArray(curve.domain) ? curve.domain.map(Number) : [xmin, xmax];
        const steps = Number(curve.steps) || 160;
        pts = [];
        for (let i = 0; i <= steps; i += 1) { const x = a + ((b - a) * i) / steps; pts.push([x, fn(x)]); }
      }
      // 進出窗的那一段切在窗邊（線性內插），不是把點壓扁在邊上 —— 壓扁會畫出一截貼著框的平線
      const runs = [];
      let run = [];
      const inside = (p) => Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[1] >= ymin && p[1] <= ymax && p[0] >= xmin - 1e-9 && p[0] <= xmax + 1e-9;
      const edge = (p, q) => {
        const yb = q[1] > ymax ? ymax : ymin;
        const k = (yb - p[1]) / (q[1] - p[1]);
        return [p[0] + k * (q[0] - p[0]), yb];
      };
      // 只在「順著原本的走勢出窗」時切到窗邊；走勢突然反向（跨過垂直漸近線、正負對調）就直接斷開
      const steady = (a, b, c) => !a || !c || !Number.isFinite(a[1]) || !Number.isFinite(c[1]) || Math.sign(b[1] - a[1]) === Math.sign(c[1] - b[1]);
      pts.forEach((p, i) => {
        const prev = pts[i - 1];
        const ok = (q) => q && Number.isFinite(q[0]) && Number.isFinite(q[1]) && (q[1] > ymax || q[1] < ymin);
        if (inside(p)) {
          if (!run.length && ok(prev) && !inside(prev) && prev[0] >= xmin - 1e-9 && steady(prev, p, pts[i + 1])) run.push(edge(p, prev));
          run.push(p);
        } else {
          if (run.length && ok(p) && p[0] <= xmax + 1e-9 && steady(pts[i - 2], prev, p)) run.push(edge(prev, p));
          if (run.length > 1) runs.push(run);
          run = [];
        }
      });
      if (run.length > 1) runs.push(run);
      if (!runs.length) return;
      const stroke = paint(curve.color, strokes[(index + (graph.polylines || []).length) % strokes.length]);
      parts.push(`<path d="${runs.map(toPath).join(" ")}" fill="none" stroke="${stroke}" stroke-width="${Number(curve.width) || 2.2}"${curve.dashed ? ` stroke-dasharray="6 4"` : ""} stroke-linejoin="round"/>`);
    });
    // 箭頭（課程的圖）：{ from:[x,y], to:[x,y], color }，箭頭三角形直接算，不用 <marker>（同頁多張圖的 id 會撞）
    (graph.arrows || []).forEach((arrow) => {
      if (!arrow || !Array.isArray(arrow.from) || !Array.isArray(arrow.to)) return;
      const [x1, y1, x2, y2] = [sx(arrow.from[0]), sy(arrow.from[1]), sx(arrow.to[0]), sy(arrow.to[1])];
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (!(len > 1)) return;
      const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
      const color = paint(arrow.color, "var(--ink)");
      const head = [[x2, y2], [x2 - 8 * ux - 4 * uy, y2 - 8 * uy + 4 * ux], [x2 - 8 * ux + 4 * uy, y2 - 8 * uy - 4 * ux]];
      parts.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${(x2 - 6 * ux).toFixed(1)}" y2="${(y2 - 6 * uy).toFixed(1)}" stroke="${color}" stroke-width="1.6"/><path d="M${head.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" L")} Z" fill="${color}"/>`);
    });
    (graph.points || []).forEach((point) => {
      if (!point || !Number.isFinite(Number(point.x)) || !Number.isFinite(Number(point.y))) return;
      const open = point.open === true;
      const color = paint(point.color, "var(--blue)");
      parts.push(`<circle cx="${sx(point.x)}" cy="${sy(point.y)}" r="3.4" fill="${open ? "var(--panel)" : color}" stroke="${color}" stroke-width="1.6"/>`);
    });
    (graph.labels || []).forEach((label) => {
      if (!label || typeof label.text !== "string") return;
      const anchor = /^(start|middle|end)$/.test(label.anchor) ? ` text-anchor="${label.anchor}"` : "";
      parts.push(`<text x="${sx(label.x) + (Number(label.dx) || 0)}" y="${sy(label.y) + (Number(label.dy) || 0)}" font-size="11"${anchor} fill="${paint(label.color, "var(--ink)")}">${escapeAttr(label.text)}</text>`);
    });
    if (typeof opts.overlay === "function") {
      parts.push(opts.overlay({ sx, sy, xmin, xmax, ymin, ymax }) || "");
    } else if (opts.overlay) {
      parts.push(opts.overlay);
    }
    // 互動圖把座標窗與內距寫在 svg 上，讓 pointer 事件能把
    // 螢幕座標換算回數學座標 —— 這是唯一一份轉換參數，不能散落兩處。
    const interactiveAttrs = opts.interactive
      ? ` data-graph-interactive="${opts.interactive}" data-graph-window="${[xmin, xmax, ymin, ymax].join(",")}" data-graph-pad="${pad}" data-graph-size="${width},${height}"`
      : "";
    return `
      <div class="problem-graph ${opts.interactive ? "is-interactive" : ""}">
        <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${opts.label ? escapeAttr(opts.label) : t("題目附圖")}"${interactiveAttrs}>${parts.join("")}</svg>
      </div>
    `;
  }

  // 迷你繪圖。跟 renderProblemGraph 共用座標與格線的邏輯，
  // 但尺寸小、不畫刻度數字 —— 四張並排的時候刻度只會變成雜訊。
  function renderMiniGraph(expr, windowSpec, domainSpec) {
    const win = Array.isArray(windowSpec) && windowSpec.length === 4 ? windowSpec.map(Number) : [-4, 4, -4, 4];
    const [xmin, xmax, ymin, ymax] = win;
    if (!(xmax > xmin) || !(ymax > ymin)) return "";
    const fn = graphCurveFn(expr);
    if (!fn) return "";
    const width = 150;
    const height = 118;
    const pad = 6;
    const sx = (x) => pad + ((x - xmin) / (xmax - xmin)) * (width - 2 * pad);
    const sy = (y) => height - pad - ((y - ymin) / (ymax - ymin)) * (height - 2 * pad);
    const parts = [];
    if (ymin <= 0 && ymax >= 0) {
      parts.push(`<line x1="${sx(xmin)}" y1="${sy(0)}" x2="${sx(xmax)}" y2="${sy(0)}" stroke="var(--line-strong)" stroke-width="1"/>`);
    }
    if (xmin <= 0 && xmax >= 0) {
      parts.push(`<line x1="${sx(0)}" y1="${sy(ymin)}" x2="${sx(0)}" y2="${sy(ymax)}" stroke="var(--line-strong)" stroke-width="1"/>`);
    }
    // 曲線可能在窗內斷開（極點、定義域邊界）。斷了就開新的一段，
    // 不要用一條直線把兩支接起來 —— 那會把漸近線畫成穿過去，
    // 而「有沒有穿過去」正是這類題目要看的。
    const [a, b] = Array.isArray(domainSpec) && domainSpec.length === 2 ? domainSpec.map(Number) : [xmin, xmax];
    const steps = 220;
    const segments = [];
    let current = [];
    for (let i = 0; i <= steps; i += 1) {
      const x = a + ((b - a) * i) / steps;
      const y = fn(x);
      if (Number.isFinite(y) && y >= ymin && y <= ymax) {
        current.push([x, y]);
      } else {
        if (current.length > 1) segments.push(current);
        current = [];
      }
    }
    if (current.length > 1) segments.push(current);
    segments.forEach((pts) => {
      const path = pts.map((pt, i) => `${i ? "L" : "M"}${sx(pt[0]).toFixed(1)},${sy(pt[1]).toFixed(1)}`).join(" ");
      parts.push(`<path d="${path}" fill="none" stroke="var(--blue)" stroke-width="2" stroke-linejoin="round"/>`);
    });
    return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${t("候選圖形")}">${parts.join("")}</svg>`;
  }

  // 螢幕座標 → 數學座標。轉換參數（窗、內距、畫布大小）由
  // renderProblemGraph 寫在 svg 的 data-* 上，這裡只做反運算。
  function svgGraphContext(svg) {
    const win = String(svg.dataset.graphWindow || "").split(",").map(Number);
    const size = String(svg.dataset.graphSize || "").split(",").map(Number);
    const pad = Number(svg.dataset.graphPad);
    if (win.length !== 4 || size.length !== 2 || !Number.isFinite(pad)) return null;
    const [xmin, xmax, ymin, ymax] = win;
    const [width, height] = size;
    return {
      xmin, xmax, ymin, ymax,
      toMath(event) {
        const rect = svg.getBoundingClientRect();
        const u = ((event.clientX - rect.left) / rect.width) * width;
        const v = ((event.clientY - rect.top) / rect.height) * height;
        return {
          x: xmin + ((u - pad) / (width - 2 * pad)) * (xmax - xmin),
          y: ymin + ((height - pad - v) / (height - 2 * pad)) * (ymax - ymin)
        };
      },
      sx: (x) => pad + ((x - xmin) / (xmax - xmin)) * (width - 2 * pad),
      sy: (y) => height - pad - ((y - ymin) / (ymax - ymin)) * (height - 2 * pad)
    };
  }

  // 題目的曲線函數：有 curves 就編譯式子；折線題（角點、由 f′ 圖找 f 的極值）點到的位置吸附到折線上
  function graphProblemFn(problem) {
    const curve = problem.graph && (problem.graph.curves || [])[0];
    if (curve) return graphCurveFn(curve.expr);
    // 折線題（角點、由 f′ 圖找 f 的極值）：點到的位置吸附到折線上
    const pts = problem.graph && (problem.graph.polylines || [])[0];
    if (!Array.isArray(pts) || pts.length < 2) return null;
    return (x) => {
      for (let i = 0; i + 1 < pts.length; i += 1) {
        const [x0, y0] = pts[i]; const [x1, y1] = pts[i + 1];
        if (x >= x0 - 1e-9 && x <= x1 + 1e-9) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
      }
      return NaN;
    };
  }

  /* 能力雷達圖：六軸、量好的分數進來就畫。純函式 —— 分數怎麼算是 app.js 的事（能力模型），
     這裡只負責把它變成 SVG。escapeHtml／escapeAttr 由呼叫端傳進來。 */
  function renderMasteryRadar(axes, helpers) {
    const escapeHtml = helpers.escapeHtml;
    const escapeAttr = helpers.escapeAttr;
    const measured = axes.filter((axis) => axis.score !== null);
    const n = Math.max(3, axes.length);
    const cx = 140;
    const cy = 120;
    const radius = 80;
    const point = (index, r) => {
      const angle = -Math.PI / 2 + (index * 2 * Math.PI) / n;
      return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
    };
    const ringPoints = (frac) => axes
      .map((_, index) => point(index, radius * frac).map((value) => value.toFixed(1)).join(","))
      .join(" ");
    const rings = [0.25, 0.5, 0.75, 1]
      .map((frac) => `<polygon class="radar-ring" points="${ringPoints(frac)}"></polygon>`)
      .join("");
    const spokes = axes
      .map((_, index) => {
        const [x, y] = point(index, radius);
        return `<line class="radar-spoke" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"></line>`;
      })
      .join("");
    const dataPoints = axes
      .map((axis, index) => point(index, radius * ((axis.score || 0) / 100)).map((value) => value.toFixed(1)).join(","))
      .join(" ");
    const dots = axes
      .map((axis, index) => {
        if (axis.score === null) return "";
        const [x, y] = point(index, radius * (axis.score / 100));
        return `<circle class="radar-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6"></circle>`;
      })
      .join("");
    // 「未測」改成進度。對一個練了兩週的人顯示一圈灰字「未測」，
    // 讀起來像功能沒做；「差 3 題」告訴他離亮起來多近、而且暗示怎麼讓它亮。
    // 軸要 12 次加權作答才算測準（kernel 的 MIN_CONFIDENCE_W）；
    // legacy fallback 沒有 confidence 欄位，那條路維持舊字。
    const remainingFor = (axis) => {
      if (axis.confidence === undefined) return null;
      if (axis.stale) return null;
      const weight = Number(axis.n || 0);
      return Math.max(1, Math.ceil(12 - weight));
    };
    const emptyText = (axis) => {
      if (axis.confidence === undefined) return t("未測");
      // stale = 碰過但信心不足 —— 可能是樣本太少，也可能是太久沒練衰減。
      // 對註冊第一天的人寫「該重測」像在指控他偷懶（實測回報原話：
      // 「這些技巧我從來沒被測過」）。「還測不準」兩種原因都誠實。
      if (axis.stale) return t("還測不準");
      const remaining = remainingFor(axis);
      return remaining >= 12 ? t("未測") : `${t("差 {remaining} 題", { remaining })}`;
    };
    const labels = axes
      .map((axis, index) => {
        const [x, y] = point(index, radius + 16);
        const anchor = Math.abs(x - cx) < 12 ? "middle" : x > cx ? "start" : "end";
        const scoreText = axis.score === null ? emptyText(axis) : String(axis.score);
        return `
          <g class="radar-label ${axis.score === null ? "is-empty" : ""}">
            <title>${escapeHtml(axis.label)}：${axis.score === null ? `${t("{axis}（答滿 12 題就會亮起來）", { axis: emptyText(axis) })}` : `${t("{score} 分", { score: axis.score })}`}</title>
            <text x="${x.toFixed(1)}" y="${(y - 1).toFixed(1)}" text-anchor="${anchor}">${escapeHtml(axis.label)}</text>
            <text class="radar-score" x="${x.toFixed(1)}" y="${(y + 11).toFixed(1)}" text-anchor="${anchor}">${escapeHtml(scoreText)}</text>
          </g>`;
      })
      .join("");

    // 收尾行是一顆可以按的處方，不是一句評語。
    // 優先序：最弱的已測軸 > 最接近亮起來的未測軸 > 從頭開始。
    const weakest = measured.slice().sort((a, b) => a.score - b.score)[0] || null;
    const nearest = axes
      .filter((axis) => axis.score === null && remainingFor(axis) !== null && remainingFor(axis) < 12)
      .sort((a, b) => remainingFor(a) - remainingFor(b))[0] || null;
    let takeaway;
    if (weakest) {
      takeaway = `
        <p class="radar-takeaway">
          ${t("最弱：{label} {score} 分。", { label: escapeHtml(weakest.label), score: weakest.score })}
          <button class="link-button" data-action="practice-axis" data-axis="${escapeAttr(weakest.key)}">${t("練 10 題 →")}</button>
        </p>`;
    } else if (nearest) {
      takeaway = `
        <p class="radar-takeaway">
          ${t("{label}再答 {nearest} 題就會亮起來。", { label: escapeHtml(nearest.label), nearest: remainingFor(nearest) })}
          <button class="link-button" data-action="practice-axis" data-axis="${escapeAttr(nearest.key)}">${t("現在練 →")}</button>
        </p>`;
    } else {
      takeaway = `<p class="radar-takeaway">${t("還沒有雷達資料，先打一輪快速訓練。")}</p>`;
    }
    return `
      <div class="radar-panel">
        <div class="radar-head">
          <strong>${t("技巧精熟雷達")}</strong>
          <span>${t("最近作答加權正確率，久沒練會慢慢褪色。")}</span>
        </div>
        <svg class="radar-svg" viewBox="0 0 280 240" role="img" aria-label="${t("技巧精熟雷達")}">
          ${rings}
          ${spokes}
          ${measured.length ? `<polygon class="radar-data" points="${dataPoints}"></polygon>${dots}` : ""}
          ${labels}
        </svg>
        ${takeaway}
      </div>
    `;
  }

  /* 練習熱力圖：一格一天、顏色深淺是當天題數。純畫面 ——
     哪一天練了幾題、連勝幾天由呼叫端算好傳進來（deps）。 */
  function renderActivityHeatmap(records, deps) {
    const { activityCounts, practiceStreakInfo, localDateKey, startOfWeek, activityLevel, escapeAttr, icon } = deps;
    const HEATMAP_WEEKS = deps.weeks;
    const counts = activityCounts(records);
    const streakInfo = practiceStreakInfo(records, counts);
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const todayKey = localDateKey(today);
    const start = startOfWeek(today);
    start.setDate(start.getDate() - (HEATMAP_WEEKS - 1) * 7);
    const monthCells = [];
    const cells = [];
    let previousMonth = -1;
    for (let week = 0; week < HEATMAP_WEEKS; week += 1) {
      const weekStart = new Date(start);
      weekStart.setDate(start.getDate() + week * 7);
      const month = weekStart.getMonth();
      monthCells.push(`<span>${month !== previousMonth ? `${t("{v}月", { v: month + 1 })}` : ""}</span>`);
      previousMonth = month;
      for (let day = 0; day < 7; day += 1) {
        const date = new Date(weekStart);
        date.setDate(weekStart.getDate() + day);
        const key = localDateKey(date);
        if (key > todayKey) {
          cells.push(`<span class="heatmap-cell is-future" data-level="0"></span>`);
          continue;
        }
        const count = counts[key] || 0;
        const shielded = streakInfo.usedDates.has(key);
        const title = `${t("{key} · {count} 題", { key, count })}${shielded ? t(" · 盾牌保護") : ""}`;
        cells.push(`<span class="heatmap-cell ${shielded ? "is-shielded" : ""}" data-level="${activityLevel(count)}" title="${escapeAttr(title)}"></span>`);
      }
    }
    return `
      <section class="heatmap-panel">
        <div class="heatmap-head">
          <div>
            <p class="section-label">${t("練習熱力圖")}</p>
            <h3>${t("每天至少 1 題")}</h3>
          </div>
          <div class="streak-status">
            <strong>${t("連勝 {streak} 天", { streak: streakInfo.streak })}</strong>
            <span class="shield-chip ${streakInfo.shieldAvailable ? "is-ready" : "is-used"}">${icon("shield")}${t("盾牌")}${streakInfo.shieldAvailable ? t("可用") : t("本週已用")}</span>
          </div>
        </div>
        <div class="heatmap-wrap">
          <div class="heatmap-months" style="grid-template-columns: repeat(${HEATMAP_WEEKS}, 1fr);">${monthCells.join("")}</div>
          <div class="heatmap-grid">${cells.join("")}</div>
          <div class="heatmap-legend">
            <span>${t("少")}</span>
            ${[0, 1, 2, 3, 4].map((level) => `<i class="heatmap-cell" data-level="${level}"></i>`).join("")}
            <span>${t("多")}</span>
          </div>
        </div>
      </section>
    `;
  }

  /* 速度 × 正確率的四象限圖。純畫面：能力剖面由呼叫端算好傳進來。 */
  function renderSpeedQuadrant(profile, helpers) {
    const escapeHtml = helpers.escapeHtml;
    const points = Object.values(profile.skills).filter(
      (entry) => entry.quadrant && entry.speed !== null && entry.pressureAccuracy !== null
    );

    if (!points.length) {
      return `
        <section class="study-card">
          <p class="section-label">${t("速度 × 正確率")}</p>
          <h3>${t("還測不出來")}</h3>
          <p class="panel-note">${t("需要同一個技巧累積 8 題以上的限時作答。多打幾局限時訓練就會出現。")}</p>
        </section>
      `;
    }

    const W = 320;
    const H = 240;
    const pad = 34;
    // 相對耗時超過 1.2 的都畫在最右邊：超時本來就不需要再細分
    const x = (speed) => pad + (Math.min(1.2, speed) / 1.2) * (W - pad - 12);
    const y = (acc) => H - pad - acc * (H - pad - 12);
    const fastLine = x(0.6);
    const accLine = y(0.7);

    const dots = points
      .map((entry) => {
        const cx = x(entry.speed).toFixed(1);
        const cy = y(entry.pressureAccuracy).toFixed(1);
        return `<circle class="quad-dot is-${entry.quadrant.key}" cx="${cx}" cy="${cy}" r="5">
          <title>${t("{label}：{label2} · 正確率 {v}% · 相對耗時 {n}", { label: escapeHtml(entry.label), label2: entry.quadrant.label, v: Math.round(entry.pressureAccuracy * 100), n: entry.speed.toFixed(2) })}</title>
        </circle>`;
      })
      .join("");

    const counts = points.reduce((acc, entry) => {
      acc[entry.quadrant.key] = (acc[entry.quadrant.key] || 0) + 1;
      return acc;
    }, {});
    const legend = [
      { key: "reflex", label: t("反射區"), note: t("快又準") },
      { key: "slow", label: t("會但慢"), note: t("方法對、不熟") },
      { key: "rushed", label: t("衝太快"), note: t("讀題或代數不穩") },
      { key: "unbuilt", label: t("還沒建立"), note: t("缺技巧") }
    ];

    return `
      <section class="study-card quadrant-card">
        <div class="panel-title-row">
          <div>
            <p class="section-label">${t("速度 × 正確率")}</p>
            <h3>${t("你是不會，還是來不及")}</h3>
          </div>
        </div>
        <svg class="quadrant-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t("速度與正確率的四象限圖")}">
          <line class="quad-axis" x1="${pad}" y1="${H - pad}" x2="${W - 8}" y2="${H - pad}"></line>
          <line class="quad-axis" x1="${pad}" y1="8" x2="${pad}" y2="${H - pad}"></line>
          <line class="quad-split" x1="${fastLine}" y1="8" x2="${fastLine}" y2="${H - pad}"></line>
          <line class="quad-split" x1="${pad}" y1="${accLine}" x2="${W - 8}" y2="${accLine}"></line>
          <text class="quad-label" x="${pad}" y="${H - 10}">${t("快")}</text>
          <text class="quad-label" x="${W - 24}" y="${H - 10}">${t("慢")}</text>
          <text class="quad-label" x="6" y="16">${t("準")}</text>
          <text class="quad-label" x="6" y="${H - pad}">${t("錯")}</text>
          ${dots}
        </svg>
        <div class="quad-legend">
          ${legend
            .map(
              (item) => `
                <div class="quad-legend-item is-${item.key}">
                  <span class="quad-swatch"></span>
                  <strong>${item.label}</strong>
                  <small>${t("{note} · {v} 個技巧", { note: item.note, v: counts[item.key] || 0 })}</small>
                </div>`
            )
            .join("")}
        </div>
      </section>
    `;
  }

  /* 技巧掌握度表：一列一個技巧，量到的分數與最近趨勢。純畫面。 */
  function renderSkillTable(profile, helpers) {
    const escapeHtml = helpers.escapeHtml;
    const rows = profile.weakest
      .map((id) => profile.skills[id])
      .filter((entry) => entry && entry.mastery !== null)
      .slice(0, 12);

    const stale = Object.values(profile.skills).filter((entry) => entry.stale);

    if (!rows.length) {
      return `
        <section class="study-card">
          <p class="section-label">${t("技巧")}</p>
          <h3>${t("還沒有技巧測得準")}</h3>
        </section>
      `;
    }

    return `
      <section class="study-card skill-table-card">
        <div class="panel-title-row">
          <div>
            <p class="section-label">${t("技巧精熟度")}</p>
            <h3>${t("從最弱的開始")}</h3>
          </div>
        </div>
        <ul class="skill-rows">
          ${rows
            .map((entry) => {
              const pct = entry.mastery;
              const pa = entry.pressureAccuracy === null ? null : Math.round(entry.pressureAccuracy * 100);
              const ua = entry.untimedAccuracy === null ? null : Math.round(entry.untimedAccuracy * 100);
              return `
                <li class="skill-row is-${entry.state}">
                  <div class="skill-row-head">
                    <strong>${escapeHtml(entry.label)}</strong>
                    <span class="skill-state">${escapeHtml(entry.stateLabel)} ${pct}</span>
                  </div>
                  <div class="skill-bar"><div class="skill-fill" style="width:${pct}%"></div></div>
                  <div class="skill-row-meta">
                    <span>${t("{n} 題", { n: entry.n })}</span>
                    ${pa !== null ? `<span>${t("限時 {pa}%", { pa })}</span>` : ""}
                    ${ua !== null ? `<span>${t("不限時 {ua}%", { ua })}</span>` : ""}
                    ${entry.quadrant ? `<span>${escapeHtml(entry.quadrant.label)}</span>` : ""}
                  </div>
                  ${
                    entry.diagnosis
                      ? `<p class="skill-diagnosis">${escapeHtml(entry.diagnosis.text)} —— ${escapeHtml(entry.diagnosis.advice)}</p>`
                      : ""
                  }
                </li>`;
            })
            .join("")}
        </ul>
        ${
          stale.length
            ? `<p class="panel-note">${t("另外有 {length} 個技巧碰過但還測不準 —— 樣本不夠，或太久沒練已經衰減。多練幾題就會進到這張表。", { length: stale.length })}</p>`
            : ""
        }
      </section>
    `;
  }

  // 立體模型（problem.solid）：題卡上只放一顆按鈕，點了才載 src/solid3d.js（data-lazy="solid"）。
  // 題目、錯題本、題庫三個地方都走 renderProblemGraph，所以掛在這裡一次就到齊；
  // opts.reveal（答完／錯題本）才給截面積與累積體積。
  function renderSolidSlot(problem, opts, escapeAttr) {
    if (!problem || !problem.solid || !Array.isArray(problem.solid.region)) return "";
    const reveal = opts && (opts.reveal || opts.solidReveal) ? "1" : "0";
    return `<div class="solid-slot" data-solid-for="${escapeAttr(problem.id)}" data-reveal="${reveal}">
      <button type="button" class="button solid-open" data-solid-open>${t("轉轉看 3D 模型")}</button>
    </div>`;
  }
  function withSolid(problem, opts, escapeAttr) {
    return renderProblemGraph(problem, opts, escapeAttr) + renderSolidSlot(problem, opts, escapeAttr);
  }
  let solidLoading = null;
  function loadSolid() {
    if (window.BuzzSolid) return Promise.resolve();
    if (solidLoading) return solidLoading;
    const tags = [...document.querySelectorAll('script[type="text/lazy"][data-lazy="solid"]')];
    solidLoading = tags.reduce((chain, tag) => chain.then(() => new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = tag.getAttribute("src");
      script.async = false;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    })), Promise.resolve()).catch((error) => { solidLoading = null; throw error; });
    return solidLoading;
  }
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("click", (event) => {
      const button = event.target && event.target.closest && event.target.closest("[data-solid-open]");
      if (!button) return;
      const slot = button.closest(".solid-slot");
      const problem = (window.BUZZ_PROBLEMS || []).find((p) => p.id === slot.dataset.solidFor);
      if (!problem) return;
      button.disabled = true;
      button.textContent = t("建模中…");
      loadSolid()
        .then(() => window.BuzzSolid.mount(slot, problem, { reveal: slot.dataset.reveal === "1" }))
        .catch(() => { button.disabled = false; button.textContent = t("模型載不進來，再點一次"); });
    });
  }

  window.BuzzGraphRender = { graphCurveFn, renderProblemGraph: withSolid, renderMiniGraph, svgGraphContext, graphProblemFn, renderMasteryRadar, renderActivityHeatmap, renderSpeedQuadrant, renderSkillTable };
})();

/* ── 作圖題（answerKind: "sketch"）：在空的格子上把 f 畫出來 ──
   題目資料：sketch = { expr, pieces: [[a,b],…], tolerance }，graph 只給 window（不畫曲線）。
   作答是幾筆折線（數學座標），判分四關：
     1. 函數：同一筆不能往回折（垂直線測試）；
     2. 覆蓋：每一段 pieces 都要畫到，沒定義的縫隙（垂直漸近線）不能穿過去；
     3. 增減：f 的每一個單調段，畫的曲線也要同方向 —— 這是作圖題真正在考的；
     4. 位置：取樣點跟正確曲線的距離在容差內（預設窗高的 10%），八成五以上才過。
   回饋講的是「哪一段該遞增你畫成遞減」「x≈2 附近差最遠、f(2) 應該是 …」，不是一個分數。
   判分是純函式，驗證器與 smoke 在 node 裡直接呼叫；畫面的綁定另外一支。 */
(function () {
  "use strict";
  // 語言層：t() 由 src/kernel/i18n.js 掛在 globalThis；node 的驗證器直接 require 這一支時沒有它，
  // 就原樣印出（佔位符照填），所以每個模組都能單獨載入。
  const t = typeof globalThis.t === "function" ? globalThis.t : (text, vars) => (vars ? String(text).replace(/\{(\w+)(?:\|[^}]*)?\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text);

  const fmt = (x) => {
    const r = Math.round(x * 10) / 10;
    return String(Number.isInteger(r) ? r : r.toFixed(1));
  };

  function parse(input) {
    return String(input || "")
      .split("|")
      .map((stroke) => stroke.split(";").map((pt) => pt.split(",").map(Number)).filter((pt) => pt.length === 2 && pt.every(Number.isFinite)))
      .filter((stroke) => stroke.length >= 2);
  }

  function serialize(strokes) {
    return (strokes || []).map((stroke) => stroke.map((pt) => `${pt[0].toFixed(3)},${pt[1].toFixed(3)}`).join(";")).join("|");
  }

  function piecesOf(problem) {
    const spec = problem.sketch || {};
    const win = windowOf(problem);
    if (Array.isArray(spec.pieces) && spec.pieces.length) return spec.pieces.map((p) => p.map(Number));
    const margin = (win[1] - win[0]) * 0.05;
    return [[win[0] + margin, win[1] - margin]];
  }

  function windowOf(problem) {
    const win = problem.graph && Array.isArray(problem.graph.window) ? problem.graph.window.map(Number) : [-5, 5, -5, 5];
    return win.length === 4 ? win : [-5, 5, -5, 5];
  }

  function curveOf(problem) {
    const render = typeof window !== "undefined" ? window.BuzzGraphRender : null;
    const spec = problem.sketch || {};
    return render && spec.expr ? render.graphCurveFn(spec.expr) : null;
  }

  // 全部判分都在這裡。回傳 { correct, message }，跟其他 checkXxx 一樣。
  function check(problem, input) {
    const fn = curveOf(problem);
    if (!fn) return { correct: false, message: t("這題的曲線式子壞了，不能判分。") };
    const [xmin, xmax, ymin, ymax] = windowOf(problem);
    const W = xmax - xmin;
    const H = ymax - ymin;
    const strokes = parse(input);
    const pts = strokes.flat();
    if (pts.length < 6) return { correct: false, message: t("先在圖上把曲線畫出來，再送出。") };

    // 1. 垂直線測試：一筆之內 x 往回超過窗寬 8% 就不是函數的圖形
    for (const stroke of strokes) {
      const dir = Math.sign(stroke[stroke.length - 1][0] - stroke[0][0]) || 1;
      let peak = stroke[0][0];
      let back = 0;
      stroke.forEach(([x]) => {
        if (dir * (x - peak) > 0) peak = x;
        else back = Math.max(back, dir * (peak - x));
      });
      if (back > 0.08 * W) {
        return { correct: false, message: t("函數的圖形不能往回折：同一個 x 只能對應一個 y。把往回的那一筆退掉重畫。") };
      }
    }

    const sorted = pts.slice().sort((a, b) => a[0] - b[0]);
    const dx = 0.02 * W;
    const userY = (x) => {
      let sum = 0;
      let n = 0;
      for (const p of sorted) {
        if (p[0] < x - dx) continue;
        if (p[0] > x + dx) break;
        sum += p[1];
        n += 1;
      }
      return n ? sum / n : null;
    };
    const pieces = piecesOf(problem);

    // 2a. 覆蓋：每一段都要畫到（兩端各讓 6%：人起筆收筆不會剛好頂到邊）
    for (const [a0, b0] of pieces) {
      const a = a0 + (b0 - a0) * 0.06;
      const b = b0 - (b0 - a0) * 0.06;
      const N = 30;
      const missing = [];
      for (let i = 0; i <= N; i += 1) {
        const x = a + ((b - a) * i) / N;
        if (userY(x) === null) missing.push(x);
      }
      if (missing.length > 0.2 * N) {
        return { correct: false, message: `${t("曲線要畫滿 x 從 {a} 到 {b} 這一段，現在 x ≈ {v} 附近還是空的。", { a: fmt(a), b: fmt(b), v: fmt(missing[0]) })}` };
      }
    }
    // 2b. 段與段之間的縫隙（垂直漸近線、沒定義的地方）不能有點
    for (let i = 0; i + 1 < pieces.length; i += 1) {
      const gapA = pieces[i][1];
      const gapB = pieces[i + 1][0];
      const inner = [gapA + (gapB - gapA) * 0.3, gapB - (gapB - gapA) * 0.3];
      if (sorted.some((p) => p[0] > inner[0] && p[0] < inner[1])) {
        return { correct: false, message: `${t("x ≈ {v} 附近 f 沒有定義（垂直漸近線），曲線不該穿過去 —— 兩邊要分開畫，各自往上或往下衝。", { v: fmt((gapA + gapB) / 2) })}` };
      }
    }

    // 3. 增減：用 f′ 的變號把每一段切成單調段，畫的曲線在每一段都要同方向
    const h = 1e-4 * W;
    const d1 = (x) => (fn(x + h) - fn(x - h)) / (2 * h);
    for (const [a, b] of pieces) {
      const cuts = [a];
      const steps = 240;
      let prev = d1(a + ((b - a) * 1) / steps);
      for (let i = 2; i < steps; i += 1) {
        const x = a + ((b - a) * i) / steps;
        const cur = d1(x);
        if (Number.isFinite(cur) && Number.isFinite(prev) && cur * prev < 0) cuts.push(x);
        if (Number.isFinite(cur)) prev = cur;
      }
      cuts.push(b);
      for (let i = 0; i + 1 < cuts.length; i += 1) {
        const p = cuts[i] + (cuts[i + 1] - cuts[i]) * 0.12;
        const q = cuts[i + 1] - (cuts[i + 1] - cuts[i]) * 0.12;
        if (q - p < 0.06 * W) continue;
        const fy = fn(q) - fn(p);
        if (!Number.isFinite(fy) || Math.abs(fy) < 0.06 * H) continue;
        const up = userY(p);
        const uq = userY(q);
        if (up === null || uq === null) continue;
        const uy = uq - up;
        // 方向對、而且真的有起伏就算：門檻是 f 起伏的兩成或窗高的 8%，取小的 ——
        // 漸近線旁 f 衝到 ±∞（被窗夾住）時「兩成」會大到手畫追不上（模擬 840 筆手畫抓到的）。
        if (uy * fy > 0 && Math.abs(uy) >= Math.min(0.2 * Math.abs(fy), 0.08 * H)) continue;
        const should = fy > 0 ? t("遞增") : t("遞減");
        const drew = uy * fy < 0 ? `${t("往")}${fy > 0 ? t("下") : t("上")}` : t("幾乎是平的");
        return { correct: false, message: `${t("x 從 {v} 到 {v2} 這一段 f 應該{should}（f′", { v: fmt(cuts[i]), v2: fmt(cuts[i + 1]), should })} ${fy > 0 ? ">" : "<"} ${t("0），你畫的{drew}。先找 f′ 的零點，再決定每一段往上還是往下。", { drew })}` };
      }
    }

    // 4. 位置：取樣點到正確曲線的距離（允許 x 方向 5% 的滑動）。
    // 寬鬆度用模擬手畫（手抖、比例偏 15%、整條偏 8%、不到邊）校過：過關率要在九成五以上，
    // 而上下翻轉、整條抬 35% 窗高的要全擋下。
    const tol = (Number(problem.sketch && problem.sketch.tolerance) || 0.12) * H;
    let ok = 0;
    let total = 0;
    let worst = { err: 0, x: null };
    for (const [a, b] of pieces) {
      const N = 40;
      for (let i = 0; i <= N; i += 1) {
        const x = a + ((b - a) * i) / N;
        const uy = userY(x);
        if (uy === null) continue;
        let best = Infinity;
        for (let k = -4; k <= 4; k += 1) {
          const xx = x + (k / 4) * 0.05 * W;
          const y = fn(xx);
          if (!Number.isFinite(y) || y < ymin - 0.5 * H || y > ymax + 0.5 * H) continue;
          best = Math.min(best, Math.abs(uy - Math.max(ymin, Math.min(ymax, y))));
        }
        if (!Number.isFinite(best)) continue;
        total += 1;
        if (best <= tol) ok += 1;
        if (best > worst.err) worst = { err: best, x };
      }
    }
    if (!total) return { correct: false, message: t("畫的地方跟 f 有定義的範圍對不上。") };
    const ratio = ok / total;
    if (ratio < 0.8) {
      const truth = fn(worst.x);
      return {
        correct: false,
        message: `${t("增減方向都對了，但位置差太多：x ≈ {x} 附近離正確曲線最遠。f({x2}) 應該是 {truth}，先把幾個關鍵點（零點、極值、截距）的值算出來再連線。", { x: fmt(worst.x), x2: fmt(worst.x), truth: fmt(truth) })}`
      };
    }
    return { correct: true, message: `${t("圖形正確：每一段的增減都對，{v}% 的取樣點在容差內。", { v: Math.round(ratio * 100) })}` };
  }

  // 畫面：空格子 + 已畫的筆畫；送出後疊上正確曲線（綠虛線）。
  // 筆畫的 path 帶 data-sketch-stroke，橡皮擦拖動時 repaint() 只換這些、不整頁 render。
  function strokePath(ctx, stroke) {
    return stroke.map((p, i) => `${i ? "L" : "M"}${ctx.sx(p[0]).toFixed(1)},${ctx.sy(p[1]).toFixed(1)}`).join(" ");
  }

  function renderControls(problem, strokes, h) {
    const done = Boolean(h.done);
    const erasing = h.tool === "erase" && !done;
    const fn = curveOf(problem);
    const [, , ymin, ymax] = windowOf(problem);
    const overlay = (ctx) => {
      const parts = [];
      if (done && fn) {
        piecesOf(problem).forEach(([a, b]) => {
          const pts = [];
          const steps = 200;
          for (let i = 0; i <= steps; i += 1) {
            const x = a + ((b - a) * i) / steps;
            const y = fn(x);
            if (Number.isFinite(y) && y >= ymin - 1 && y <= ymax + 1) pts.push([x, Math.max(ymin, Math.min(ymax, y))]);
          }
          if (pts.length > 1) parts.push(`<path d="${strokePath(ctx, pts)}" fill="none" stroke="var(--green)" stroke-width="2.2" stroke-dasharray="6 4"/>`);
        });
      }
      (strokes || []).forEach((stroke) => {
        parts.push(`<path data-sketch-stroke d="${strokePath(ctx, stroke)}" fill="none" stroke="var(--gold)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`);
      });
      return parts.join("");
    };
    const count = (strokes || []).reduce((n, s) => n + s.length, 0);
    const pieces = piecesOf(problem);
    const range = pieces.map(([a, b]) => `${t("{a} 到 {b}", { a: fmt(a), b: fmt(b) })}`).join("、");
    const tip = done
      ? t("綠色虛線是正確圖形，金色是你畫的。")
      : erasing
        ? t("橡皮擦：在要擦掉的線上拖過去。再點一次橡皮擦回到畫筆。")
        : `${t("直接在格子上畫出 f 的圖形（x 從 {range}）。可以分好幾筆；斷開的地方就分開畫。", { range })}`;
    return `
      <div class="graph-interactive graph-sketch ${erasing ? "is-erasing" : ""}">
        ${h.renderProblemGraph(problem, { interactive: done ? null : "sketch", overlay })}
        <div class="helper-row">
          <span>${tip}</span>
          <span class="slope-readout">${t("已畫")} <strong data-sketch-count>${(strokes || []).length}</strong> ${t("筆")}</span>
        </div>
        <div class="action-row">
          <button class="button" data-action="submit-sketch" ${!done && count >= 6 ? "" : "disabled"}>${h.icon("check")}${t("送出")}</button>
          <button class="button ghost ${erasing ? "is-active" : ""}" data-action="sketch-tool" data-tool="${erasing ? "draw" : "erase"}" aria-pressed="${erasing ? "true" : "false"}" ${done ? "disabled" : ""}>${h.icon("eraser")}${t("橡皮擦")}</button>
          <button class="button ghost" data-action="undo-sketch" ${done || !(strokes || []).length ? "disabled" : ""}>${t("退一筆")}</button>
          <button class="button ghost" data-action="clear-sketch" ${done || !(strokes || []).length ? "disabled" : ""}>${t("清除")}</button>
        </div>
        ${h.extra || ""}
      </div>
    `;
  }

  // 橡皮擦：把離 (x,y) 太近的點拿掉，一筆可能斷成好幾筆。距離用窗的比例算（x 跟 y 各自正規化），
  // 半徑 3.5% —— 手指的寬度。回傳有沒有擦到東西。
  function eraseAt(strokes, x, y, ctx) {
    const W = ctx.xmax - ctx.xmin;
    const H = ctx.ymax - ctx.ymin;
    const r = 0.035;
    let touched = false;
    const next = [];
    strokes.forEach((stroke) => {
      let run = [];
      stroke.forEach((p) => {
        const d = Math.hypot((p[0] - x) / W, (p[1] - y) / H);
        if (d <= r) { touched = true; if (run.length >= 2) next.push(run); run = []; }
        else run.push(p);
      });
      if (run.length >= 2) next.push(run);
    });
    if (touched) strokes.splice(0, strokes.length, ...next);
    return touched;
  }

  function repaint(svg, ctx, strokes) {
    const NS = "http://www.w3.org/2000/svg";
    svg.querySelectorAll("[data-sketch-stroke]").forEach((node) => node.remove());
    strokes.forEach((stroke) => {
      const path = document.createElementNS(NS, "path");
      path.setAttribute("data-sketch-stroke", "");
      path.setAttribute("d", strokePath(ctx, stroke));
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", "var(--gold)");
      path.setAttribute("stroke-width", "2.8");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("stroke-linejoin", "round");
      svg.appendChild(path);
    });
  }

  // 綁在 svg 上：pointerdown 開新的一筆，move 直接改 path 的 d（不整頁 render），
  // 放手才 onCommit 一次。跟切線題的拖動同一個原則：拖動中換掉 DOM 會丟 pointer capture。
  // 手機：touch-action:none 在 CSS 上，這裡再擋 touchstart／touchmove 的預設動作 ——
  // iOS Safari 手指一動有時先當成捲頁（實測回報「畫圖時頁面被拖」），兩道都要有。
  function bind(svg, ctx, strokes, onCommit, options) {
    if (!svg || !ctx) return;
    const tool = (options && options.tool) || "draw";
    const NS = "http://www.w3.org/2000/svg";
    const block = (event) => { if (event.cancelable) event.preventDefault(); };
    svg.addEventListener("touchstart", block, { passive: false });
    svg.addEventListener("touchmove", block, { passive: false });
    svg.addEventListener("contextmenu", block);
    svg.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      try { svg.setPointerCapture(event.pointerId); } catch (_error) { /* 沒有 capture 就拖出去會斷，可接受 */ }
      const start = ctx.toMath(event);
      if (tool === "erase") {
        let changed = eraseAt(strokes, start.x, start.y, ctx);
        if (changed) repaint(svg, ctx, strokes);
        const move = (ev) => { const pt = ctx.toMath(ev); if (eraseAt(strokes, pt.x, pt.y, ctx)) { changed = true; repaint(svg, ctx, strokes); } };
        const up = () => {
          svg.removeEventListener("pointermove", move);
          svg.removeEventListener("pointerup", up);
          svg.removeEventListener("pointercancel", up);
          if (changed) onCommit();
        };
        svg.addEventListener("pointermove", move);
        svg.addEventListener("pointerup", up);
        svg.addEventListener("pointercancel", up);
        return;
      }
      const stroke = [[start.x, start.y]];
      const path = document.createElementNS(NS, "path");
      path.setAttribute("data-sketch-stroke", "");
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", "var(--gold)");
      path.setAttribute("stroke-width", "2.8");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("stroke-linejoin", "round");
      svg.appendChild(path);
      const draw = () => path.setAttribute("d", strokePath(ctx, stroke));
      const move = (ev) => {
        const pt = ctx.toMath(ev);
        const last = stroke[stroke.length - 1];
        const minStep = (ctx.xmax - ctx.xmin) * 0.004;
        if (Math.hypot(pt.x - last[0], (pt.y - last[1]) * ((ctx.xmax - ctx.xmin) / (ctx.ymax - ctx.ymin))) < minStep) return;
        stroke.push([
          Math.max(ctx.xmin, Math.min(ctx.xmax, pt.x)),
          Math.max(ctx.ymin, Math.min(ctx.ymax, pt.y))
        ]);
        draw();
      };
      const up = () => {
        svg.removeEventListener("pointermove", move);
        svg.removeEventListener("pointerup", up);
        svg.removeEventListener("pointercancel", up);
        if (stroke.length >= 2) strokes.push(stroke);
        else path.remove();
        onCommit();
      };
      draw();
      svg.addEventListener("pointermove", move);
      svg.addEventListener("pointerup", up);
      svg.addEventListener("pointercancel", up);
    });
  }

  // 照著正解描一遍（每段 60 個點）：驗證器拿它當「標準作答」餵判分器，E2E 也用它畫。
  function trace(problem) {
    const fn = curveOf(problem);
    const [, , ymin, ymax] = windowOf(problem);
    if (!fn) return "";
    return serialize(piecesOf(problem).map(([a, b]) => {
      const pts = [];
      for (let i = 0; i <= 60; i += 1) {
        const x = a + ((b - a) * i) / 60;
        const y = fn(x);
        if (Number.isFinite(y)) pts.push([x, Math.max(ymin, Math.min(ymax, y))]);
      }
      return pts;
    }));
  }

  window.BuzzGraphSketch = { parse, serialize, check, renderControls, bind, piecesOf, trace, eraseAt };
})();

/* ── 導覽（coach marks）：指著畫面上真的那顆按鈕說話 ──────────────────
   為什麼自己寫：站上所有第三方資源都在本地，而 intro.js／shepherd 這類函式庫
   最小的也有 30KB＋自己一套樣式；這裡要的只有「挖洞 + 一張卡 + 上一步/下一步」。
   而且 script 標籤預算滿了，新檔開不了。

   設計上的三個硬條件：
   1. 導覽的 DOM 住在 document.body，不在 #app —— app.js 每次 render 都會
      整個換掉 #app.innerHTML，住在裡面的東西會連同焦點一起消失。
      每次 render 之後呼叫 refresh() 重新量錨點。
   2. 錨點用「一串候選 selector，取第一個看得見的」：手機沒有側欄、
      桌機沒有底部分頁列，同一步在兩種版面上指的是不同元件。
      一個都看不到就跳過那一步，不要指著空氣。
   3. 遮罩吃掉點擊（導覽期間只有導覽的按鈕能按），但 Esc、上一步／下一步、
      方向鍵都要能用，而且焦點不能跑到被遮住的地方。 */

/* ── 計算紙：工具列與畫布 ─────────────────────────────────────────
   純畫面片段。開著沒、用哪支筆、畫了幾筆這些狀態由 app.js 算好傳進來，
   互動（畫線、橡皮擦、全螢幕）仍然在 app.js 綁事件。 */
(function () {
  "use strict";
  // 語言層：t() 由 src/kernel/i18n.js 掛在 globalThis；node 的驗證器直接 require 這一支時沒有它，
  // 就原樣印出（佔位符照填），所以每個模組都能單獨載入。
  const t = typeof globalThis.t === "function" ? globalThis.t : (text, vars) => (vars ? String(text).replace(/\{(\w+)(?:\|[^}]*)?\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text);

  function render(o) {
    const { problem, disabled, boardTool, fullscreen, boardOpen, strokeCount,
      boardSurface, penScaleKey, penColorSetting, penNibSetting, highlightColorSetting,
      icon, escapeAttr, escapeHtml, PEN_SCALES, HIGHLIGHT_COLORS,
      PEN_COLORS, BOARD_SURFACES, renderPreviousBoard } = o;
    const surface = boardSurface();
    const surfaceNext = surface === "paper" ? t("換成黑板") : t("換成方格紙");
    const penScale = PEN_SCALES.find((item) => item.key === penScaleKey()) || PEN_SCALES[1];
    const penColor = penColorSetting();
    const penNib = penNibSetting();
    const highlightColor = highlightColorSetting();
    return `
      <section class="scratchboard-shell ${boardOpen ? "is-open" : "is-collapsed"}">
        <div class="scratchboard-summary">
          <div>
            <span>${t("計算紙")}</span>
            <strong data-board-count>${strokeCount ? `${t("{strokeCount} 筆", { strokeCount })}` : t("手寫草稿")}</strong>
          </div>
          <!-- 工具列的邏輯跟 GoodNotes 一樣：一顆工具 = 一個主要動作，
               再點一次已經選中的工具才打開它的細節（顏色、粗細、筆型／紙型）。
               這樣每一顆都保持一個字的寬度，細節不常駐在工具列上。 -->
          <div class="board-tools" aria-label="${t("計算紙工具")}">
            ${
              boardOpen
                ? `
                  <span class="board-tool-group" role="group" aria-label="${t("畫")}">
                    <button class="icon-button tool-pen ${boardTool === "pen" ? "is-active" : ""}" type="button" data-board-action="tool" data-tool="pen" data-color="${escapeAttr(penColor)}" title="${t("筆（再點一次選顏色與粗細）")}" aria-pressed="${boardTool === "pen" ? "true" : "false"}" ${disabled}>${icon("pen")}<i class="tool-swatch" aria-hidden="true"></i></button>
                    <button class="icon-button tool-highlighter ${boardTool === "highlighter" ? "is-active" : ""}" type="button" data-board-action="tool" data-tool="highlighter" data-color="${escapeAttr(highlightColor)}" title="${t("螢光筆（再點一次選顏色）")}" aria-pressed="${boardTool === "highlighter" ? "true" : "false"}" ${disabled}>${icon("highlighter")}<i class="tool-swatch" aria-hidden="true"></i></button>
                    <button class="icon-button ${boardTool === "eraser" ? "is-active" : ""}" type="button" data-board-action="tool" data-tool="eraser" title="${t("橡皮擦")}" aria-pressed="${boardTool === "eraser" ? "true" : "false"}" ${disabled}>${icon("eraser")}</button>
                  </span>
                  <span class="board-tool-group" role="group" aria-label="${t("改")}">
                    <button class="icon-button" type="button" data-board-action="undo" title="${t("復原上一筆（兩指點一下也可以）")}" ${disabled}>${icon("undo")}</button>
                    <button class="icon-button" type="button" data-board-action="redo" title="${t("重做")}" ${disabled}>${icon("redo")}</button>
                  </span>
                  <span class="board-tool-group" role="group" aria-label="${t("紙")}">
                    <button class="icon-button" type="button" data-board-action="clear" title="${t("全部擦掉（可以重做救回來）")}" ${disabled}>${icon("trash")}</button>
                    <button class="icon-button" type="button" data-board-action="surface" title="${t("換紙")}" aria-haspopup="true" ${disabled}>${icon("grid")}</button>
                  </span>
                  <button class="icon-button" type="button" data-board-action="fullscreen" title="${fullscreen ? t("退出全螢幕") : t("全螢幕書寫")}" ${disabled}>${icon(fullscreen ? "minimize" : "maximize")}</button>
                `
                : ""
            }
            <button class="icon-button board-toggle" type="button" data-board-action="toggle" title="${boardOpen ? t("收起計算紙") : t("攤開計算紙")}" ${disabled}>${icon(boardOpen ? "chevron-up" : "chevron-down")}</button>
          </div>
        </div>
        ${
          boardOpen
            ? `<div class="board-surface">
                <canvas class="blackboard" data-blackboard data-surface="${surface}" data-tool="${escapeAttr(boardTool)}" data-problem-id="${escapeAttr(problem.id)}" aria-label="${t("手寫計算紙")}"></canvas>
                <!-- 螢光筆書寫中的即時預覽層：半透明的筆畫不能逐段疊在主畫布上（接點會變深），
                     所以寫的時候畫在這一層，收筆再整筆落到主畫布。 -->
                <canvas class="board-live" data-board-live aria-hidden="true"></canvas>
                <p class="board-empty-hint" data-board-empty-hint ${strokeCount ? "hidden" : ""} aria-hidden="true">${icon("pen")}<span>${t("在這裡算，算完再填答案")}</span></p>
                <div class="board-popover" data-board-popover="pen" hidden>
                  <div class="popover-row" role="group" aria-label="${t("顏色")}">
                    ${PEN_COLORS.map((item) => `<button type="button" class="swatch ${item.key === penColor ? "is-active" : ""}" data-board-action="set-color" data-color="${item.key}" title="${escapeAttr(item.label)}" aria-label="${escapeAttr(item.label)}" style="--swatch:${item.swatch}"></button>`).join("")}
                  </div>
                  <div class="popover-row" role="group" aria-label="${t("粗細")}">
                    ${PEN_SCALES.map((item) => `<button type="button" class="scale-pick ${item.key === penScale.key ? "is-active" : ""}" data-board-action="set-pen-scale" data-scale="${item.key}" title="${escapeAttr(item.label)}" aria-label="${t("筆寬 {label}", { label: escapeAttr(item.label) })}"><i style="--pen-dot:${item.dot}px"></i></button>`).join("")}
                  </div>
                  <div class="popover-row popover-segment" role="group" aria-label="${t("筆型")}">
                    <button type="button" class="${penNib === "fountain" ? "is-active" : ""}" data-board-action="set-nib" data-nib="fountain" aria-pressed="${penNib === "fountain" ? "true" : "false"}">${t("鋼筆")}<small>${t("有粗細")}</small></button>
                    <button type="button" class="${penNib === "ball" ? "is-active" : ""}" data-board-action="set-nib" data-nib="ball" aria-pressed="${penNib === "ball" ? "true" : "false"}">${t("原子筆")}<small>${t("等寬")}</small></button>
                  </div>
                </div>
                <div class="board-popover" data-board-popover="highlighter" hidden>
                  <div class="popover-row" role="group" aria-label="${t("螢光筆顏色")}">
                    ${HIGHLIGHT_COLORS.map((item) => `<button type="button" class="swatch is-highlight ${item.key === highlightColor ? "is-active" : ""}" data-board-action="set-color" data-color="${item.key}" title="${escapeAttr(item.label)}" aria-label="${escapeAttr(item.label)}" style="--swatch:${item.swatch}"></button>`).join("")}
                  </div>
                </div>
                <div class="board-popover" data-board-popover="surface" hidden>
                  <div class="popover-row popover-papers" role="group" aria-label="${t("紙型")}">
                    ${BOARD_SURFACES.map((item) => `<button type="button" class="paper-pick ${item.key === surface ? "is-active" : ""}" data-board-action="set-surface" data-surface="${item.key}" aria-pressed="${item.key === surface ? "true" : "false"}"><i data-surface="${item.key}"></i><span>${escapeHtml(item.label)}</span></button>`).join("")}
                  </div>
                </div>
              </div>`
            : ""
        }
        ${renderPreviousBoard(problem)}
      </section>
    `;
  }

  window.BuzzBoardUI = { render };
})();

/* ── 考卷裡的證明題：作答畫面 ─────────────────────────────────────
   一塊文字板加句型鍵，判分是白話證明的檢查器（呼叫端傳進來）。
   純畫面：spec、文字、報告、要不要即時三色，全部由呼叫端決定。 */
(function () {
  "use strict";
  // 語言層：t() 由 src/kernel/i18n.js 掛在 globalThis；node 的驗證器直接 require 這一支時沒有它，
  // 就原樣印出（佔位符照填），所以每個模組都能單獨載入。
  const t = typeof globalThis.t === "function" ? globalThis.t : (text, vars) => (vars ? String(text).replace(/\{(\w+)(?:\|[^}]*)?\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text);

  const WORDS = [t("任取 "), t("取 "), t("假設 "), t("則 "), t("由定理 "), t("因為 "), t("所以 "), t("故 ")];

  function render(options) {
    const { spec, text, done, live, examMode, report, escapeHtml, escapeAttr, icon, renderVerdict, renderLines, extra } = options;
    return `
      <div class="proof-answer">
        <div class="pl-goal math-block" data-tex="${escapeAttr(spec.prompt)}"></div>
        <p class="panel-note">${escapeHtml(spec.statement)}</p>
        <div class="pl-templates" aria-label="${t("句型")}">
          ${WORDS.map((word) => `<button type="button" class="pl-template" data-action="pl-insert" data-text="${escapeAttr(word)}">${escapeHtml(word.trim())}</button>`).join("")}
        </div>
        <textarea data-proof-answer rows="8" spellcheck="false" placeholder="${t("一行一句。可以用中文、英文或 LaTeX 寫。")}" ${done ? "disabled" : ""}>${escapeHtml(text)}</textarea>
        ${live && report ? `<div class="proof-answer-report">${renderVerdict(report)}${renderLines(report)}</div>` : ""}
        ${examMode && !done ? `<p class="panel-note">${t("模擬考不給即時判讀：寫完按送出，判分跟練習時同一套檢查器。")}</p>` : ""}
        <div class="action-row">
          <button class="button" data-action="submit-proof" ${done || !String(text).trim() ? "disabled" : ""}>${icon("send")}${t("送出證明")}</button>
        </div>
        ${extra || ""}
      </div>
    `;
  }

  window.BuzzProofAnswer = { render };
})();

(function () {
  "use strict";
  // 語言層：t() 由 src/kernel/i18n.js 掛在 globalThis；node 的驗證器直接 require 這一支時沒有它，
  // 就原樣印出（佔位符照填），所以每個模組都能單獨載入。
  const t = typeof globalThis.t === "function" ? globalThis.t : (text, vars) => (vars ? String(text).replace(/\{(\w+)(?:\|[^}]*)?\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text);

  const GUTTER = 12;
  // where：導覽屬於哪一個畫面（開始時的 view）。換到別的畫面就暫停（整個藏起來、不吃按鍵），
  // 回到那個畫面再從同一步接著講 —— 以前它跟著人到別頁，指著空白的地方。
  const state = { steps: [], at: 0, name: "", deps: null, nodes: null, onDone: null, bound: null, where: null, paused: false };
  const here = () => (state.deps && state.deps.view ? state.deps.view() : null);

  function visible(node) {
    if (!node || !node.getBoundingClientRect) return false;
    const rect = node.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return false;
    const style = window.getComputedStyle(node);
    if (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) === 0) return false;
    return rect.bottom > -40 && rect.top < window.innerHeight + 400;
  }

  function anchorOf(step) {
    for (const selector of step.targets || []) {
      const node = document.querySelector(selector);
      if (visible(node)) return node;
    }
    return null;
  }

  function build() {
    const root = document.createElement("div");
    root.className = "tour-root";
    root.innerHTML = `
      <div class="tour-veil" data-tour-veil></div>
      <div class="tour-hole" data-tour-hole aria-hidden="true"></div>
      <section class="tour-card" data-tour-card role="dialog" aria-modal="true" aria-labelledby="tour-title" tabindex="-1">
        <p class="tour-step" data-tour-count></p>
        <h2 id="tour-title" data-tour-title></h2>
        <p class="tour-body" data-tour-body></p>
        <div class="tour-actions">
          <button type="button" class="tour-skip" data-tour-skip>${t("略過")}</button>
          <span class="tour-spacer"></span>
          <button type="button" class="tour-back" data-tour-back>${t("上一步")}</button>
          <button type="button" class="tour-next" data-tour-next></button>
        </div>
      </section>`;
    document.body.appendChild(root);
    return {
      root,
      hole: root.querySelector("[data-tour-hole]"),
      card: root.querySelector("[data-tour-card]"),
      count: root.querySelector("[data-tour-count]"),
      title: root.querySelector("[data-tour-title]"),
      body: root.querySelector("[data-tour-body]"),
      back: root.querySelector("[data-tour-back]"),
      next: root.querySelector("[data-tour-next]"),
      skip: root.querySelector("[data-tour-skip]")
    };
  }

  // 卡片放在錨點的下面；下面塞不下就放上面；兩邊都塞不下（錨點很高或在正中間）
  // 就貼著視窗底部。左右夾在視窗內，兩側各留 12px。
  function place(card, rect) {
    const cw = Math.min(card.offsetWidth || 320, window.innerWidth - GUTTER * 2);
    const ch = card.offsetHeight || 180;
    const safeTop = GUTTER;
    const safeBottom = window.innerHeight - GUTTER;
    let top;
    if (!rect) top = Math.max(safeTop, (window.innerHeight - ch) / 2);
    else if (rect.bottom + 14 + ch <= safeBottom) top = rect.bottom + 14;
    else if (rect.top - 14 - ch >= safeTop) top = rect.top - 14 - ch;
    else top = Math.max(safeTop, safeBottom - ch);
    let left = rect ? rect.left + rect.width / 2 - cw / 2 : (window.innerWidth - cw) / 2;
    left = Math.max(GUTTER, Math.min(left, window.innerWidth - GUTTER - cw));
    card.style.width = cw + "px";
    card.style.top = Math.round(top) + "px";
    card.style.left = Math.round(left) + "px";
  }

  function paint() {
    const step = state.steps[state.at];
    const nodes = state.nodes;
    if (!step || !nodes || state.paused) return;
    const node = anchorOf(step);
    const rect = node ? node.getBoundingClientRect() : null;
    if (rect) {
      const pad = step.pad == null ? 8 : step.pad;
      nodes.hole.style.display = "block";
      nodes.hole.style.top = Math.round(rect.top - pad) + "px";
      nodes.hole.style.left = Math.round(rect.left - pad) + "px";
      nodes.hole.style.width = Math.round(rect.width + pad * 2) + "px";
      nodes.hole.style.height = Math.round(rect.height + pad * 2) + "px";
    } else {
      nodes.hole.style.display = "none";
    }
    nodes.count.textContent = `${t("導覽 {v} / {length}", { v: state.at + 1, length: state.steps.length })}`;
    nodes.title.textContent = step.title;
    nodes.body.textContent = step.body;
    nodes.back.hidden = state.at === 0;
    nodes.next.textContent = state.at === state.steps.length - 1 ? t("開始使用") : t("下一步");
    place(nodes.card, rect);
  }

  function show(index) {
    const total = state.steps.length;
    state.at = Math.max(0, Math.min(index, total - 1));
    const step = state.steps[state.at];
    // 這一步要先換頁（例如「訓練」那一步要站在訓練頁上講）：換完等 render 完成再量。
    if (step.view && state.deps.goto) state.deps.goto(step.view);
    const node = anchorOf(step);
    if (node && node.scrollIntoView) {
      const smooth = !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      try { node.scrollIntoView({ block: "center", behavior: smooth ? "smooth" : "auto" }); } catch (_error) { node.scrollIntoView(); }
    }
    window.setTimeout(paint, node ? 220 : 60);
    paint();
    state.nodes.card.focus();
    if (state.deps.track) state.deps.track({ tour: state.name, step: step.id, index: state.at + 1 });
  }

  function step(delta) {
    const next = state.at + delta;
    if (next >= state.steps.length) return finish("done");
    if (next < 0) return;
    show(next);
  }

  function finish(reason) {
    if (!state.nodes) return;
    if (state.bound) state.bound();
    state.bound = null;
    state.nodes.root.remove();
    state.nodes = null;
    const done = state.onDone;
    const name = state.name;
    state.steps = [];
    state.onDone = null;
    state.name = "";
    state.where = null;
    state.paused = false;
    if (done) done(reason, name);
  }

  function start(name, steps, deps, onDone) {
    if (state.nodes) finish("restart");
    const usable = (steps || []).filter((item) => !item.targets || !item.required || anchorOf(item));
    if (!usable.length) return false;
    state.name = name;
    state.steps = usable;
    state.deps = deps || {};
    state.onDone = onDone;
    state.where = here();
    state.paused = false;
    state.nodes = build();
    const nodes = state.nodes;
    const onKey = (event) => {
      if (state.paused) return;
      if (event.key === "Escape") { event.preventDefault(); finish("skip"); return; }
      if (event.key === "ArrowRight" || event.key === "Enter") { event.preventDefault(); step(1); return; }
      if (event.key === "ArrowLeft") { event.preventDefault(); step(-1); return; }
      // 焦點關在卡片裡：導覽期間 Tab 不該跑到被遮住的按鈕上
      if (event.key === "Tab") {
        const focusables = [...nodes.card.querySelectorAll("button:not([hidden])")];
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === nodes.card)) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    const onResize = () => paint();
    nodes.next.addEventListener("click", () => step(1));
    nodes.back.addEventListener("click", () => step(-1));
    nodes.skip.addEventListener("click", () => finish("skip"));
    nodes.root.addEventListener("pointerdown", (event) => { if (event.target === nodes.root || event.target.hasAttribute("data-tour-veil")) event.preventDefault(); });
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    state.bound = () => {
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize, true);
    };
    show(0);
    return true;
  }

  // 兩段導覽的步驟表。錨點一律寫成候選清單：手機是底部分頁列、桌機是左側欄，
  // 同一步在兩種版面上是不同的元件；一個都看不到就跳過那一步。
  const STEPS = {
    home: () => [
      {
        id: "today",
        view: "home",
        targets: ['[data-action="start-planned"]', '[data-action="start-mode"]', ".home-primary"],
        title: t("每天從這裡開始"),
        body: t("今天的訓練已經排好：到期的錯題、你最弱的技巧、一點新東西。按下去就開始，不用自己挑。")
      },
      {
        id: "course",
        targets: ['.nav-button[data-action="open-course"]'],
        title: t("課程從觀念教起"),
        body: t("一課一個觀念：讀、看範例、做小測，再練推薦題。地圖上看得到每一課接到哪裡。")
      },
      {
        id: "train",
        targets: ['.nav-button[data-action="open-train"]', '[data-action="open-train"]'],
        title: t("想練特定的東西就進訓練"),
        body: t("四種練法：照主線走、補弱點、模擬考、挑戰題。難度會跟著你的表現自己調。")
      },
      {
        id: "library",
        targets: ['.nav-button[data-action="open-library"]', '[data-action="open-library"]'],
        title: t("題庫可以自己挑題"),
        body: t("搜技巧、搜題號都可以，找到的題目可以直接開一局。證明訓練也在這一區。")
      },
      {
        id: "insights",
        targets: ['.nav-button[data-action="open-insights"]', '[data-action="open-insights"]'],
        title: t("數據會說你是哪一種錯"),
        body: t("分得出「不會」還是「來不及」，也看得到哪個技巧在退步。錯題會自動排程回鍋。")
      },
      {
        id: "settings",
        targets: ['.nav-button[data-action="open-settings"]', '[data-action="open-settings"]'],
        title: t("紀錄只存在這台裝置"),
        body: t("不用註冊。要換裝置就在設定頁匯出備份，導覽也可以在這裡再看一次。")
      }
    ],
    quiz: () => [
      {
        id: "prompt",
        targets: [".quiz-screen .prompt", ".problem-card"],
        title: t("一次一題，答完就知道對錯"),
        body: t("答錯不會只跟你說錯：下面會一段一段揭解法，你可以只看第一段就自己接下去。")
      },
      {
        id: "hint",
        targets: ['[data-action="show-hint"]', ".problem-tools"],
        title: t("卡住先看提示，不要硬撐"),
        body: t("提示分層給，一次一層。練習模式不扣分，正式局才會記。")
      },
      {
        id: "board",
        targets: ['[data-board-action="toggle"]', ".scratchboard-summary", ".scratchboard-shell"],
        title: t("計算紙在這裡"),
        body: t("手寫算式不用另外拿紙。打開計算紙的時候這一題的倒數會暫停，寫算不會被秒數懲罰。")
      }
    ]
  };

  window.BuzzTour = {
    steps: (name) => (STEPS[name] ? STEPS[name]() : []),
    start,
    stop: () => finish("stop"),
    // 暫停中的不算在跑：別的導覽（例如作答導覽）可以接手，暫停的那一段收掉（reason "restart"，不記成看過）
    running: () => Boolean(state.nodes) && !state.paused,
    paused: () => Boolean(state.nodes) && state.paused,
    // app.js 每次 render 之後呼叫：錨點的元素是新的，位置要重量；畫面換了就暫停、換回來就接著講
    refresh: () => {
      if (!state.nodes) return;
      const away = state.where !== null && here() !== state.where;
      if (away && !state.paused) {
        state.paused = true;
        state.nodes.root.hidden = true;
        return;
      }
      if (away) return;
      if (state.paused) {
        state.paused = false;
        state.nodes.root.hidden = false;
        show(state.at);
        return;
      }
      paint();
    }
  };
})();

/* ── 出題工作坊：表單 ──────────────────────────────────────────
   純畫面（下拉、輸入框、預覽格）。草稿、編輯中的題號、主題表都由呼叫端傳進來；
   驗證與存檔仍在 app.js。2026-09-24 從 app.js 搬出來（主程式撞 720KB 預算）。 */
(function () {
  "use strict";
  // 語言層：t() 由 src/kernel/i18n.js 掛在 globalThis；node 的驗證器直接 require 這一支時沒有它，
  // 就原樣印出（佔位符照填），所以每個模組都能單獨載入。
  const t = typeof globalThis.t === "function" ? globalThis.t : (text, vars) => (vars ? String(text).replace(/\{(\w+)(?:\|[^}]*)?\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text);
  function render(options) {
    const { draft, editingId, topics, answerKindLabel, escapeHtml, escapeAttr, icon } = options;
    const needsVariable = draft.answerKind === "expression" || draft.answerKind === "antiderivative";
    const answerHelp = {
      numeric: t("數值答案，可用 1/2、pi/4、sqrt(2)、ln(2) 這類寫法。"),
      expression: t("寫成變數的函數，例如 2*x*cos(x^2)。系統會多點代入判分。"),
      antiderivative: t("原函數，可省略 +C，例如 x*ln(x)-x。判分時檢查是否只差常數。"),
      text: t("判定型答案，用逗號列出所有可接受的寫法，例如：收斂, converges。")
    }[draft.answerKind];
    const difficultyLabels = { 1: t("R1 暖身"), 2: t("R2 基礎"), 3: t("R3 標準"), 4: t("R4 進階") };
    return `
      <section class="study-card creator-form">
        <div class="panel-title-row">
          <div>
            <p class="section-label">${editingId ? t("編輯題目") : t("新題目")}</p>
            <h3>${editingId ? escapeHtml(editingId) : t("先驗證，才進題庫")}</h3>
          </div>
          ${editingId ? `<button class="button ghost" data-action="creator-new">${icon("x")}${t("取消編輯")}</button>` : ""}
        </div>
        <div class="creator-fields">
          <label>
            <span>${t("主題")}</span>
            <select data-creator-field="topic">
              ${Object.entries(topics)
                .filter(([key]) => key !== "all")
                .map(([key, topic]) => `<option value="${key}" ${draft.topic === key ? "selected" : ""}>${topic.label}</option>`)
                .join("")}
            </select>
          </label>
          <label>
            <span>${t("難度")}</span>
            <select data-creator-field="difficulty">
              ${[1, 2, 3, 4].map((level) => `<option value="${level}" ${String(draft.difficulty) === String(level) ? "selected" : ""}>${difficultyLabels[level]}</option>`).join("")}
            </select>
          </label>
          <label>
            <span>${t("作答型態")}</span>
            <select data-creator-field="answerKind">
              ${["numeric", "expression", "antiderivative", "text"].map((kind) => `<option value="${kind}" ${draft.answerKind === kind ? "selected" : ""}>${answerKindLabel(kind)}</option>`).join("")}
            </select>
          </label>
          <label>
            <span>${t("時限（秒）")}</span>
            <input type="number" min="10" max="600" data-creator-field="timeLimit" value="${escapeAttr(draft.timeLimit)}" />
          </label>
          ${
            needsVariable
              ? `<label><span>${t("變數")}</span><input maxlength="1" data-creator-field="variable" value="${escapeAttr(draft.variable)}" placeholder="x" /></label>`
              : ""
          }
          <label class="creator-wide">
            <span>${t("題目（LaTeX，不用寫 $）")}</span>
            <textarea data-creator-field="prompt" rows="3" placeholder="\\lim_{x \\to 0}\\frac{\\sin x}{x}">${escapeHtml(draft.prompt)}</textarea>
          </label>
          <div class="creator-preview creator-wide">
            <span>${t("預覽")}</span>
            <div class="math-block" data-creator-preview data-tex="${escapeAttr(draft.prompt)}"></div>
          </div>
          <label class="creator-wide">
            <span>${t("答案")}</span>
            <input data-creator-field="answer" value="${escapeAttr(draft.answer)}" placeholder="${draft.answerKind === "text" ? t("收斂, converges") : t("例如 1/2 或 pi/4")}" />
          </label>
          <p class="panel-note creator-wide">${escapeHtml(answerHelp)}</p>
          <label class="creator-wide">
            <span>${t("解說（答錯的人會看到，建議寫）")}</span>
            <textarea data-creator-field="solution" rows="2" placeholder="${t("為什麼答案是這個？一兩句就好。")}">${escapeHtml(draft.solution)}</textarea>
          </label>
        </div>
        <div class="action-row">
          <button class="button" data-action="creator-save">${icon("check")}${t("驗證並")}${editingId ? t("更新") : t("加入")}</button>
        </div>
      </section>
    `;
  }

  window.BuzzCreatorForm = { render };
})();

/* ── ε-δ 挑戰：把定義變成一個可以玩的東西 ─────────────────────────
   「對任意 ε 存在 δ」這句話，學生背得出來、也考得過，但多數人從來沒有
   真的「找過一個 δ」。這個題型把量詞的順序做成遊戲規則：
     系統先給 ε（畫成一條水平帶 L±ε），你拖 δ（垂直帶 x₀±δ），
     曲線在垂直帶裡的部分必須整段落在水平帶內。過關之後 ε 縮小，再來一次。
   三關全過才算答對 —— 那正是 ∀ε 的意思：一次成功不算，要每一個 ε 都行。

   判分不在畫面上做：checkEpsilon 會拿使用者用過的 δ 重新掃一遍。
   畫面只是讓人看見自己在做什麼。 */
(function () {
  "use strict";
  // 語言層：t() 由 src/kernel/i18n.js 掛在 globalThis；node 的驗證器直接 require 這一支時沒有它，
  // 就原樣印出（佔位符照填），所以每個模組都能單獨載入。
  const t = typeof globalThis.t === "function" ? globalThis.t : (text, vars) => (vars ? String(text).replace(/\{(\w+)(?:\|[^}]*)?\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text);

  const WIDTH = 340;
  const HEIGHT = 250;
  const PAD = 22;

  function compile(expr) {
    const cleaned = String(expr || "");
    if (!/^[0-9x+\-*/().,^\sa-z]*$/i.test(cleaned)) return null;
    try {
      // 一元負號後面接次方：JS 的 -x**2 是語法錯誤，整條曲線默默不見（exp(-x^2) 踩過好幾次）。開頭或 ( , + - * / 後面的負號改成 -1*；^ 後面的（2^-x）不動。
      const body = `"use strict"; const {sin,cos,tan,asin,acos,atan,log,exp,sqrt,abs,pow,sinh,cosh,tanh,PI,E}=Math; return (${cleaned.replace(/(^|[(,+\-*/])(\s*)-(?=\s*[0-9a-z.(])/gi, "$1$2-1*").replace(/\^/g, "**")});`;
      return new Function("x", body);
    } catch (_error) { return null; }
  }

  // 這個 δ 過不過關：在 0<|x−x₀|≤δ 上掃一遍，回報最遠的那一點。
  // 取樣刻意往 x₀ 兩側加密 —— 1/x 這種函數的麻煩都在最靠近的地方。
  function evaluate(spec, delta, eps) {
    const f = compile(spec.f);
    if (!f || !(delta > 0)) return { ok: false, worstX: null, worstGap: Infinity };
    const at = Number(spec.at);
    const limit = Number(spec.limit);
    let worstGap = 0;
    let worstX = null;
    const steps = 600;
    for (let side of [-1, 1]) {
      for (let i = 1; i <= steps; i += 1) {
        // t³ 讓取樣點往 x₀ 擠：邊界與極靠近的地方都要看得到
        const t = i / steps;
        const x = at + side * delta * (0.02 + 0.98 * Math.pow(t, 0.7));
        const y = f(x);
        if (!Number.isFinite(y)) return { ok: false, worstX: x, worstGap: Infinity };
        const gap = Math.abs(y - limit);
        if (gap > worstGap) { worstGap = gap; worstX = x; }
      }
    }
    return { ok: worstGap < eps, worstX, worstGap };
  }

  // 使用者三關用過的 δ，序列化成一個字串（判分與紀錄都吃這個）
  const serialize = (deltas) => deltas.map((d) => Number(d).toFixed(4)).join("|");
  const parse = (input) => String(input || "").split("|").map(Number).filter((d) => Number.isFinite(d));

  // 判分：拿使用者用過的 δ 重新掃一遍，每一關都要真的過。
  function check(problem, input) {
    const spec = problem.epsilon || {};
    const levels = spec.levels || [];
    const deltas = parse(input);
    // 先驗交出來的每一個 δ —— 卡在哪一關要講清楚。
    // 「關數不夠」只有在交出來的那幾關都成立時才是真正的原因（例如中途離開）。
    for (let i = 0; i < Math.min(deltas.length, levels.length); i += 1) {
      const result = evaluate(spec, deltas[i], levels[i]);
      if (!result.ok) {
        return {
          correct: false,
          message: `${t("第 {v} 關（ε={v2}）的 δ={v3} 不成立：x≈{n} 時 |f(x)−L|≈{n2} 已經超出 ε。", { v: i + 1, v2: levels[i], v3: deltas[i], n: Number(result.worstX).toFixed(3), n2: Number(result.worstGap).toFixed(3) })}`
        };
      }
    }
    if (deltas.length < levels.length) {
      return {
        correct: false,
        message: `${t("前 {length} 關成立，但還有 {v} 關沒完成 —— ∀ε 的意思是每一個 ε 都要行。", { length: deltas.length, v: levels.length - deltas.length })}`
      };
    }
    return { correct: true, message: `${t("{length} 關都成立：ε 每縮一次你都找得到對應的 δ —— 那就是「極限存在」的定義。", { length: levels.length })}` };
  }

  function curvePath(f, spec, sx, sy, win, inside) {
    const [xmin, xmax, ymin, ymax] = win;
    const segments = [];
    let current = [];
    const steps = 420;
    for (let i = 0; i <= steps; i += 1) {
      const x = xmin + ((xmax - xmin) * i) / steps;
      const near = Math.abs(x - Number(spec.at)) <= 1e-9;
      const y = near && spec.hole ? NaN : f(x);
      const within = inside === null ? true : (Math.abs(x - Number(spec.at)) <= inside) === true;
      if (!Number.isFinite(y) || y < ymin || y > ymax || !within) {
        if (current.length > 1) segments.push(current);
        current = [];
        continue;
      }
      current.push(`${current.length ? "L" : "M"}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`);
    }
    if (current.length > 1) segments.push(current);
    return segments.map((s) => s.join(" ")).join(" ");
  }

  // 兩條帶＋曲線的畫法。挑戰題與課程的示範圖（course_v2_ui 的 epsilon-delta 圖）共用這一份。
  function draw(spec, delta, eps, windowSpec) {
    const win = windowSpec || [Number(spec.at) - 2, Number(spec.at) + 2, Number(spec.limit) - 2, Number(spec.limit) + 2];
    const [xmin, xmax, ymin, ymax] = win.map(Number);
    const sx = (x) => PAD + ((x - xmin) / (xmax - xmin)) * (WIDTH - 2 * PAD);
    const sy = (y) => HEIGHT - PAD - ((y - ymin) / (ymax - ymin)) * (HEIGHT - 2 * PAD);
    const f = compile(spec.f);
    const at = Number(spec.at);
    const limit = Number(spec.limit);
    const probe = f ? evaluate(spec, delta, eps) : { ok: false, worstGap: Infinity, worstX: null };

    const parts = [];
    // 水平帶：|f−L| < ε
    parts.push(`<rect x="${sx(xmin)}" y="${sy(limit + eps)}" width="${sx(xmax) - sx(xmin)}" height="${Math.max(1, sy(limit - eps) - sy(limit + eps))}" fill="var(--green)" opacity="0.14"/>`);
    parts.push(`<line x1="${sx(xmin)}" y1="${sy(limit)}" x2="${sx(xmax)}" y2="${sy(limit)}" stroke="var(--green)" stroke-width="1.2" stroke-dasharray="4 3"/>`);
    // 垂直帶：0<|x−x₀| < δ
    parts.push(`<rect x="${sx(at - delta)}" y="${sy(ymax)}" width="${Math.max(1, sx(at + delta) - sx(at - delta))}" height="${sy(ymin) - sy(ymax)}" fill="var(--blue)" opacity="0.12"/>`);
    parts.push(`<line x1="${sx(at)}" y1="${sy(ymin)}" x2="${sx(at)}" y2="${sy(ymax)}" stroke="var(--blue)" stroke-width="1.2" stroke-dasharray="3 3"/>`);
    // 座標軸
    if (ymin <= 0 && ymax >= 0) parts.push(`<line x1="${sx(xmin)}" y1="${sy(0)}" x2="${sx(xmax)}" y2="${sy(0)}" stroke="var(--line-strong)" stroke-width="1.2"/>`);
    if (xmin <= 0 && xmax >= 0) parts.push(`<line x1="${sx(0)}" y1="${sy(ymin)}" x2="${sx(0)}" y2="${sy(ymax)}" stroke="var(--line-strong)" stroke-width="1.2"/>`);
    if (f) {
      // 帶外的整條曲線畫淡的，帶內那一段畫粗 —— 眼睛要看的就是那一段有沒有跑出水平帶
      parts.push(`<path d="${curvePath(f, spec, sx, sy, [xmin, xmax, ymin, ymax], null)}" fill="none" stroke="var(--muted)" stroke-width="1.2" opacity="0.5"/>`);
      parts.push(`<path d="${curvePath(f, spec, sx, sy, [xmin, xmax, ymin, ymax], delta)}" fill="none" stroke="${probe.ok ? "var(--green)" : "var(--red)"}" stroke-width="2.4"/>`);
    }
    if (spec.hole) parts.push(`<circle cx="${sx(at)}" cy="${sy(limit)}" r="3.2" fill="var(--bg)" stroke="var(--muted)" stroke-width="1.4"/>`);
    if (!probe.ok && Number.isFinite(probe.worstX) && probe.worstX >= xmin && probe.worstX <= xmax) {
      parts.push(`<line x1="${sx(probe.worstX)}" y1="${sy(ymin)}" x2="${sx(probe.worstX)}" y2="${sy(ymax)}" stroke="var(--red)" stroke-width="1" stroke-dasharray="2 3"/>`);
    }
    parts.push(`<text x="${sx(at)}" y="${HEIGHT - 6}" font-size="10" text-anchor="middle" fill="var(--muted)">x₀=${at}</text>`);
    parts.push(`<text x="${WIDTH - 6}" y="${sy(limit) - 5}" font-size="10" text-anchor="end" fill="var(--muted)">L=${limit}</text>`);
    return { svg: parts.join(""), probe, width: WIDTH, height: HEIGHT, xmin, xmax };
  }

  function render(options) {
    const { problem, state, done, icon, escapeHtml } = options;
    const spec = problem.epsilon || {};
    const levels = spec.levels || [];
    const level = Math.min(state.level || 0, levels.length - 1);
    const eps = Number(levels[level]);
    const delta = Number(state.delta || spec.maxDelta || 1);
    const { svg, probe, xmin, xmax } = draw(spec, delta, eps, problem.graph && problem.graph.window);

    const max = Number(spec.maxDelta || Math.max(0.5, (xmax - xmin) / 4));
    const step = max / 200;
    const passed = (state.passed || []).length;
    const tries = state.tries || 0;
    return `
      <section class="epsilon-game">
        <div class="eps-levels" role="status">
          ${levels.map((value, index) => `
            <span class="eps-level ${index < passed ? "is-done" : index === level ? "is-now" : ""}">
              ${index < passed ? icon("check") : ""}ε=${value}
            </span>`).join("")}
        </div>
        <svg class="eps-svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img"
          aria-label="${t("第 {v} 關：ε={eps}，目前 δ={n}，", { v: level + 1, eps, n: delta.toFixed(3) })}${probe.ok ? t("曲線都在帶內") : t("有一段跑出帶外")}">
          ${svg}
        </svg>
        <p class="eps-status ${probe.ok ? "is-ok" : "is-bad"}">
          ${probe.ok
            ? `${t("這個 δ 成立：帶內最遠也只差 {n} &lt; ε", { n: probe.worstGap.toFixed(4) })}`
            : `${t("還不行：x≈{v} 時差了 {v2}，超過 ε={eps}", { v: Number.isFinite(probe.worstX) ? Number(probe.worstX).toFixed(3) : "?", v2: Number.isFinite(probe.worstGap) ? probe.worstGap.toFixed(4) : "∞", eps })}`}
        </p>
        ${done ? "" : `
          <label class="eps-slider">
            <span>δ = ${delta.toFixed(3)}</span>
            <input type="range" data-eps-delta min="${(step * 2).toFixed(5)}" max="${max}" step="${step.toFixed(5)}" value="${delta}">
          </label>
          <div class="action-row eps-actions">
            <button class="button" data-action="epsilon-submit">${icon("check")}${t("這一關用這個 δ")}</button>
            <span class="eps-tries">${tries ? `${t("這一關試過 {tries} 次", { tries })}` : t("把 δ 拖到曲線整段落在綠帶裡")}</span>
          </div>`}
        ${state.note ? `<p class="eps-note">${escapeHtml(state.note)}</p>` : ""}
      </section>
    `;
  }

  // 每一關的最大可用 δ（二分）。用在三個地方：
  //   validate_answer_checker 的標準作答、E2E 的「照正解玩一遍」、以及題目資料的驗算。
  // 回傳的 δ 刻意取最大值的八成 —— 邊界上的值在不同取樣密度下會擺動，
  // 標準作答不該卡在容差邊緣。
  function maxDelta(spec, eps) {
    let lo = 0;
    let hi = Number(spec.maxDelta || 1);
    if (evaluate(spec, hi, eps).ok) return hi;
    for (let i = 0; i < 60; i += 1) {
      const mid = (lo + hi) / 2;
      if (evaluate(spec, mid, eps).ok) lo = mid; else hi = mid;
    }
    return lo;
  }

  function solve(problem) {
    const spec = problem.epsilon || {};
    return serialize((spec.levels || []).map((eps) => maxDelta(spec, Number(eps)) * 0.8));
  }

  window.BuzzEpsilonGame = { render, draw, evaluate, check, serialize, parse, maxDelta, solve };
})();

/* ── 互動圖形題的作答區：點位與選圖（2026-09-25 從 app.js 搬出來）──
   app.js 撞 720KB 預算，而這兩段是純畫面：已標的點、正解位置、被選錯的那個
   選項都由呼叫端算好傳進來。判分、吸附、狀態都還在 app.js。 */
(function () {
  "use strict";
  // 語言層：t() 由 src/kernel/i18n.js 掛在 globalThis；node 的驗證器直接 require 這一支時沒有它，
  // 就原樣印出（佔位符照填），所以每個模組都能單獨載入。
  const t = typeof globalThis.t === "function" ? globalThis.t : (text, vars) => (vars ? String(text).replace(/\{(\w+)(?:\|[^}]*)?\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text);

  // 點位題：圖上點出位置。overlay 會畫已標的點（金色）與送出後的正解（綠圈）。
  function renderTap(options) {
    const { problem, marks, targets, fn, done, renderProblemGraph, icon, shell, extra } = options;
    const overlay = (ctx) => {
      const parts = [];
      const dotY = (x) => {
        const y = fn ? fn(x) : 0;
        return Number.isFinite(y) ? Math.max(ctx.ymin, Math.min(ctx.ymax, y)) : 0;
      };
      if (done) {
        targets.forEach((x) => {
          parts.push(`<line x1="${ctx.sx(x)}" y1="${ctx.sy(ctx.ymin)}" x2="${ctx.sx(x)}" y2="${ctx.sy(ctx.ymax)}" stroke="var(--green)" stroke-width="1.4" stroke-dasharray="4 3"/>`);
          parts.push(`<circle cx="${ctx.sx(x)}" cy="${ctx.sy(dotY(x))}" r="5" fill="none" stroke="var(--green)" stroke-width="2"/>`);
        });
      }
      marks.forEach((x) => {
        parts.push(`<line x1="${ctx.sx(x)}" y1="${ctx.sy(ctx.ymin)}" x2="${ctx.sx(x)}" y2="${ctx.sy(ctx.ymax)}" stroke="var(--gold)" stroke-width="1.2" stroke-dasharray="3 3"/>`);
        parts.push(`<circle cx="${ctx.sx(x)}" cy="${ctx.sy(dotY(x))}" r="4.4" fill="var(--gold)" stroke="var(--ink)" stroke-width="1.2"/>`);
      });
      return parts.join("");
    };
    const controls = `
      <div class="graph-interactive">
        ${renderProblemGraph(problem, { interactive: done ? null : "tap", overlay })}
        <div class="helper-row">
          <span>${done ? t("綠圈是正確位置，對照一下你標的點。") : `${t("直接點在圖上（點到的位置會吸附到曲線）· 已標 {length} / {length2}，點錯再點一次取消", { length: marks.length, length2: targets.length })}`}</span>
        </div>
        <div class="action-row">
          <button class="button" data-action="submit-graphtap" ${!done && marks.length === targets.length ? "" : "disabled"}>${icon("check")}${t("送出")}</button>
          <button class="button ghost" data-action="clear-graphtap" ${done || !marks.length ? "disabled" : ""}>${t("清除重點")}</button>
        </div>
      </div>
    `;
    return shell(controls, extra);
  }

  // 選圖題：四張小圖選一張。答錯時只在被選到的那一張下面印出「錯在哪」。
  function renderChoice(options) {
    const { choices, disabled, wrongExpr, window: win, domain, renderMiniGraph, escapeAttr, escapeHtml, extra } = options;
    return `
      <div class="graph-choice-grid" role="radiogroup" aria-label="${t("選擇正確的圖形")}">
        ${choices
          .map((choice, index) => {
            const letter = String.fromCharCode(65 + index);
            const wrong = wrongExpr !== null && wrongExpr === choice.expr;
            return `
              <button class="graph-choice ${wrong ? "is-wrong" : ""}" type="button"
                data-action="choose-answer" data-choice="${escapeAttr(choice.expr)}" ${disabled}
                aria-label="${t("選項 {letter}", { letter })}">
                <span class="graph-choice-letter">${letter}</span>
                ${renderMiniGraph(choice.expr, win, domain)}
                ${wrong && choice.why ? `<small class="graph-choice-why">${escapeHtml(choice.why)}</small>` : ""}
              </button>`;
          })
          .join("")}
      </div>
      <div class="helper-row">
        <span>${t("四張圖只有一張的 f′、f″ 與定義域全部對得上")}</span>
      </div>
      ${extra}
    `;
  }

  window.BuzzGraphAnswerUI = { renderTap, renderChoice };
})();

/* ── 題包挑選器（2026-09-25 取代那個 47 個選項的下拉）────────────
   舊版是一個 <select>：47 個選項、六個 optgroup、標籤寫著「LM」「King's」
   「Mobile Sprint」，而且在手機上是一個系統原生的滾輪。實際的使用流程是
   「我想練級數判別」→ 拉開 → 猜它在哪一組 → 找到「審斂」→ 不確定是不是同一件事。

   新版三件事：
     1. 每一包印出**說明**（note 本來就有，只是沒顯示）與**目前篩選下的題數**，
        點之前就知道會得到什麼；0 題的直接告訴你是哪個條件卡住。
     2. 面板裡有自己的搜尋框，打「分部」就只剩分部積分 —— 不必記得它在哪一組。
     3. 最近用過的三包釘在最上面。挑題包這件事重複性很高。 */
(function () {
  "use strict";
  // 語言層：t() 由 src/kernel/i18n.js 掛在 globalThis；node 的驗證器直接 require 這一支時沒有它，
  // 就原樣印出（佔位符照填），所以每個模組都能單獨載入。
  const t = typeof globalThis.t === "function" ? globalThis.t : (text, vars) => (vars ? String(text).replace(/\{(\w+)(?:\|[^}]*)?\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text);

  function matches(pack, key, query) {
    if (!query) return true;
    const haystack = `${pack.label} ${pack.note || ""} ${key} ${(pack.tags || []).join(" ")}`.toLowerCase();
    return query.toLowerCase().split(/\s+/).filter(Boolean).every((word) => haystack.includes(word));
  }

  function card(key, pack, options) {
    const { selected, counts, escapeHtml, escapeAttr, icon } = options;
    const count = counts[key];
    const active = selected === key;
    const empty = count === 0;
    return `
      <button type="button" class="pack-card ${active ? "is-active" : ""} ${empty ? "is-empty" : ""}"
        data-action="library-pack-pick" data-pack="${escapeAttr(key)}"
        aria-pressed="${active ? "true" : "false"}">
        <span class="pack-card-top">
          <strong>${escapeHtml(pack.label)}</strong>
          <span class="pack-card-count">${empty ? "0" : count}</span>
        </span>
        ${pack.note ? `<small>${escapeHtml(pack.note)}</small>` : ""}
        ${active ? `<span class="pack-card-mark">${icon("check")}${t("正在用")}</span>` : ""}
      </button>`;
  }

  function render(options) {
    const { packs, groups, selected, counts, query, recent, open, escapeHtml, escapeAttr, icon, activeFilters } = options;
    const current = packs[selected] || packs.all;
    const q = String(query || "").trim();
    // 目前篩選下 0 題的包全部收到最底下一個摺疊區。
    // 實測：主題選「級數」加難度 R1，47 包裡有 41 包是 0 —— 全部攤開的話
    // 面板變成一片灰卡，真正能點的六包反而找不到。
    const empties = [];
    const shownGroups = groups
      .map((group) => {
        const keys = group.keys.filter((key) => packs[key] && matches(packs[key], key, q));
        const live = keys.filter((key) => counts[key] !== 0);
        keys.filter((key) => counts[key] === 0 && key !== selected).forEach((key) => empties.push(key));
        return live.length ? { group, keys: live } : null;
      })
      .filter(Boolean);
    const hitCount = shownGroups.reduce((sum, row) => sum + row.keys.length, 0) + empties.length;
    const recentKeys = (recent || []).filter((key) => packs[key] && key !== "all" && matches(packs[key], key, q)).slice(0, 3);

    return `
      <details class="pack-chooser" data-keep="pack-picker" ${open ? "open" : ""}>
        <summary>
          <span class="pack-chooser-label">${t("題包")}</span>
          <strong>${escapeHtml(current.label)}</strong>
          <span class="pack-chooser-count">${counts[selected] === undefined ? "" : `${t("{v} 題", { v: counts[selected] })}`}</span>
          ${icon("chevron-down")}
        </summary>
        <div class="pack-panel">
          <label class="pack-search">
            <span class="sr-only">${t("搜尋題包")}</span>
            ${icon("search")}
            <input data-pack-search type="search" value="${escapeAttr(q)}" placeholder="${t("打「分部」「級數」或「Taylor」")}" />
          </label>
          ${selected !== "all" ? `
            <div class="pack-current">
              <span>${t("正在用：")}<strong>${escapeHtml(current.label)}</strong></span>
              <button type="button" class="button ghost" data-action="library-pack-pick" data-pack="all">${icon("x")}${t("不限題包")}</button>
            </div>` : ""}
          ${recentKeys.length ? `
            <section class="pack-group">
              <h4>${t("最近用過")}</h4>
              <div class="pack-grid">${recentKeys.map((key) => card(key, packs[key], options)).join("")}</div>
            </section>` : ""}
          ${shownGroups.map(({ group, keys }) => `
            <section class="pack-group">
              <h4>${escapeHtml(group.label)}${group.note ? `<small>${escapeHtml(group.note)}</small>` : ""}</h4>
              <div class="pack-grid">${keys.map((key) => card(key, packs[key], options)).join("")}</div>
            </section>`).join("")}
          ${hitCount ? "" : `<p class="pack-none">${t("沒有題包叫「{q}」。試試「分部」「級數」「多變數」。", { q: escapeHtml(q) })}</p>`}
          ${empties.length ? `
            <details class="pack-empty-more">
              <summary>${t("另有 {length} 包在目前的篩選下是 0 題", { length: empties.length })}</summary>
              <div class="pack-grid">${empties.map((key) => card(key, packs[key], options)).join("")}</div>
            </details>` : ""}
          ${activeFilters ? `<p class="pack-hint">${escapeHtml(activeFilters)}<button type="button" class="link-button" data-action="library-clear-filters">${t("清掉這些條件")}</button></p>` : ""}
        </div>
      </details>
    `;
  }

  window.BuzzPackPicker = { render, matches };
})();

/* ── 打字作答區（2026-09-25 從 app.js 搬出來）───────────────────
   輸入框、語法狀態 pill、數學鍵盤、可接受的寫法範例。
   app.js 撞 720KB 預算，而這一段是純畫面：草稿、鍵盤開合、回饋狀態
   都由呼叫端傳進來（quiz.systemKeyboard / quiz.keypadOpen 的預設值仍在 app.js 決定）。 */
(function () {
  "use strict";
  // 語言層：t() 由 src/kernel/i18n.js 掛在 globalThis；node 的驗證器直接 require 這一支時沒有它，
  // 就原樣印出（佔位符照填），所以每個模組都能單獨載入。
  const t = typeof globalThis.t === "function" ? globalThis.t : (text, vars) => (vars ? String(text).replace(/\{(\w+)(?:\|[^}]*)?\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text);

  function render(options) {
    const {
      problem, disabled, previewTex, compact, draft, feedback, systemKeyboard, keypadOpen,
      touchDevice, answerSyntaxInfo, answerExamples, answerKindLabel, placeholderFor,
      renderLiteTex, escapeAttr, escapeHtml, icon, canReadInk, webworkKeys, formatHelp, renderStepChecker
    } = options;
    const quiz = { draft, feedback, systemKeyboard, keypadOpen };
    // 已判定（答對/答錯/逾時）之後，「可送出」是謊話 —— 送出鈕已 disable，
    // 但綠色的狀態 pill 還在慫恿人按（二輪實測：逾時後照樣寫著可送出）。
    const syntax = quiz.feedback
      ? { label: t("已判定"), className: "is-empty" }
      : answerSyntaxInfo(problem, quiz.draft);
    const examples = answerExamples(problem);

    // 觸控裝置預設不叫系統鍵盤。
    //
    // iPad 上點一下輸入框，系統鍵盤就蓋掉半個畫面 —— 蓋住的正是剛剛寫滿算式的
    // 計算紙，而且你得先放下筆。既然畫面上已經有一套數學鍵盤（現在含數字），
    // 那才是這個裝置上正確的輸入法。
    //
    // inputmode="none" 是標準做法：「我自己提供輸入介面，不要跳虛擬鍵盤」。
    // 但一定要留逃生門 —— 有人接了實體鍵盤，也有人就是想用系統鍵盤打字，
    // 所以旁邊有一顆可以切回去，而且選擇會記在這一局裡。
    const suppressKeyboard = touchDevice && !quiz.systemKeyboard;
    const hasDraft = Boolean(quiz.draft.trim());

    // 鍵盤／範例收在「輸入工具」抽屜裡；窄畫面預設收起來，讓題目與答案欄先站穩。
    //
    // 這裡**不能**因為「鍵盤是唯一輸入法」就預設展開：手機版的
    // .webwork-answer 是 position:fixed 的底部浮條，把鍵盤攤在裡面會讓
    // 浮條撐到 641px，直接蓋掉題目與計算紙（實測 390×844 整個版面爛掉）。
    // 正確做法是互動而不是預設值 —— 點答案欄就叫鍵盤出來，
    // 跟真的鍵盤一樣（見 openKeypadForInput）。
    // 2026-09-15：桌機也預設收起。有實體鍵盤的人直接打字比點鍵快，
    // 而攤開的鍵盤把題目、計算紙、逐步驗證全推到第二屏；符號鍵與範例
    // 一鍵就開（觸控裝置點答案欄也會自動開，見 openKeypadForInput）。
    const extrasOpen = quiz.keypadOpen;
    const previewBlock = `
        <div class="answer-preview webwork-preview">
          <span>${t("預覽")}</span>
          <div class="answer-preview-math math-inline ${hasDraft ? "" : "is-empty"}" data-answer-preview data-tex="${escapeAttr(previewTex)}">${renderLiteTex(previewTex, false)}</div>
        </div>`;
    return `
      <section class="webwork-answer ${compact ? "is-docked" : ""}">
        <div class="webwork-head">
          <div>
            <span>${t("作答")}</span>
            <strong>${answerKindLabel(problem.answerKind)}</strong>
          </div>
          <span class="syntax-pill ${syntax.className}" data-syntax-status>${syntax.label}</span>
        </div>
        <form class="answer-panel webwork-form" data-action="submit-answer">
        <label class="sr-only" for="answer">${t("答案")}</label>
        <input id="answer" class="answer-input ${quiz.feedback ? (quiz.feedback.status === "correct" ? "is-correct" : "is-wrong") : ""}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" inputmode="${suppressKeyboard ? "none" : "text"}" value="${escapeAttr(quiz.draft)}" placeholder="${placeholderFor(problem)}" ${disabled} />
        ${
          touchDevice
            ? `<button class="icon-button keyboard-toggle ${quiz.systemKeyboard ? "is-active" : ""}" type="button" data-action="toggle-system-keyboard" title="${quiz.systemKeyboard ? t("改用畫面上的數學鍵盤") : t("叫出系統鍵盤")}" aria-pressed="${quiz.systemKeyboard ? "true" : "false"}" ${disabled}>${icon("keyboard")}</button>`
            : ""
        }
        <button class="button" type="submit" ${disabled}>${icon("send")}${t("送出")}</button>
        </form>
        <!-- 預覽：打了東西才出現在抽屜外面。它回答的是「我打的被讀成什麼」，
             那是送出前唯一能自我檢查的地方，收進抽屜等於沒有；但空的時候
             只會寫「尚未輸入」，白佔一條 —— 而手機版這整塊是 fixed 的底部
             浮條，每多一條就少一條螢幕。
             全螢幕書寫例外：那個版面把每像素給書寫板，預覽留在抽屜裡
             （手寫 E2E 量到板子被壓成 353px 就是這樣抓到的）。 -->
        ${!compact && hasDraft ? previewBlock : ""}
        <button class="webwork-extras-toggle" type="button" data-action="toggle-keypad" aria-expanded="${extrasOpen ? "true" : "false"}" ${disabled}>
          <span>${icon(extrasOpen ? "chevron-up" : "chevron-down")}${suppressKeyboard ? t("數學鍵盤") : t("輸入工具")}</span>
          <small>${extrasOpen ? t("符號鍵 · 範例") : suppressKeyboard ? t("點開才能打字") : t("符號鍵 · 範例")}</small>
        </button>
        <div class="webwork-extras ${extrasOpen ? "is-open" : "is-collapsed"}">
          ${compact ? previewBlock : ""}
          <div class="webwork-examples" aria-label="${t("常用答案格式")}">
            ${examples.map((item) => `<button type="button" data-insert-example="${escapeAttr(item)}" ${disabled}>${escapeHtml(item)}</button>`).join("")}${canReadInk(problem) ? `<button type="button" class="ink-read-button" data-action="read-ink" ${disabled}>${t("讀取手寫 →")}</button>` : ""}
            <button type="button" data-action="clear-answer" ${disabled}>${t("清除")}</button>
          </div>
          ${(() => {
            const keys = webworkKeys(problem);
            const button = (key) => `<button type="button" data-insert="${escapeAttr(key.insert)}" ${disabled}>${escapeHtml(key.label)}</button>`;
            return `
          <div class="keypad webwork-keypad" aria-label="${t("快速輸入")}">
            ${keys.digits.length ? `<div class="keypad-digits">${keys.digits.map(button).join("")}</div>` : ""}
            <div class="keypad-rest">
              ${keys.rest.map(button).join("")}<button type="button" class="keypad-backspace" data-action="answer-backspace" title="${t("退格")}" ${disabled}>⌫</button>
            </div>
          </div>`;
          })()}
          <div class="helper-row webwork-helper">
            <span>${formatHelp(problem.answerKind)}</span>
            <span>${t("不定積分可省略 +C")}</span>
            <span>${t("送出前先看預覽")}</span>
          </div>
        </div>
        ${compact ? "" : renderStepChecker(problem)}
      </section>
    `;
  }

  // 計算紙的工具列與畫布在 share_cards.js（從 app.js 搬出去的獨立畫面片段）。
  // 這一段是純畫面：狀態（開著沒、哪支筆、幾筆）由呼叫端算好傳進去。

  window.BuzzAnswerWorkspace = { render };
})();

// ── 模擬考面板 ──────────────────────────────────────────────
// 訓練頁的「模擬考」區：範圍卷、風格卷、20 講隨堂測驗（固定卷）三排卡片。
// 純畫面：卷的定義（NAMED_EXAMS）與紀錄由 app.js 傳進來；2026-09-29 app.js 撞頂時搬出來的。
(function () {
  "use strict";
  const t = typeof globalThis.t === "function" ? globalThis.t : (text, vars) => (vars ? String(text).replace(/\{(\w+)(?:\|[^}]*)?\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text);

  const GROUP_LABEL = {
    scope: () => t("依考試範圍"),
    style: () => t("依考卷風格"),
    lecture: () => t("依講次：微積分 20 講隨堂測驗（固定卷，60 分鐘）")
  };

  function render(records, { NAMED_EXAMS, escapeHtml, escapeAttr }) {
    const stats = (records && records.namedExams) || {};
    return `
      <section class="named-exam-panel" aria-label="${t("模擬考")}">
        <div class="named-exam-head">
          <p class="section-label">${t("模擬考")}</p>
          <h3>${t("整份限時，考前拿這幾張卷自我檢測")}</h3>
          <span>${t("期中與期末的差別是")}<strong>${t("範圍")}</strong>${t("不是難度：期中考極限與微分，期末考積分與級數。每份卷會混進圖形題，依範圍的三張最後一題是證明題。同一次挑戰抽題固定；重考會換一份新卷。及格線 60%。")}</span>
        </div>
        ${["scope", "style", "lecture"].map((group) => {
          const cards = Object.entries(NAMED_EXAMS).filter(([, config]) => (config.group || "style") === group);
          if (!cards.length) return "";
          return `
        <p class="section-label named-exam-group">${GROUP_LABEL[group]()}</p>
        <div class="named-exam-grid ${group === "lecture" ? "is-lecture" : ""}">
          ${cards.map(([id, config]) => {
            const stat = stats[id];
            const line = stat && stat.attempts
              ? t("最佳 {v}% · 上次 {v2} · 已考 {v3} 次", { v: Math.round(Number(stat.best || 0)), v2: String(stat.lastAt || "").slice(0, 10) || "—", v3: Number(stat.attempts || 0) })
              : t("尚未挑戰");
            return `
                <button class="named-exam-card" data-action="start-named-exam" data-exam-id="${escapeAttr(id)}">
                  <strong>${escapeHtml(config.label)}</strong>
                  <span>${escapeHtml(config.note)}</span>
                  ${config.scopeNote ? `<em>${escapeHtml(config.scopeNote)}</em>` : ""}
                  <small>${escapeHtml(line)}</small>
                </button>`;
          }).join("")}
        </div>`;
        }).join("")}
      </section>
    `;
  }

  // 微積分 20 講的講次標題（大綱在 GPA 戰士的 SYLLABUS.md）
  const LECTURE_TITLES = {
    "01": () => t("極限與連續"), "02": () => t("導數與微分法則"), "03": () => t("隱微分、反函數與超越函數"), "04": () => t("微分的應用 I：函數的形狀"),
    "05": () => t("微分的應用 II：最佳化、L'Hôpital 與近似"), "06": () => t("定積分與微積分基本定理"), "07": () => t("積分技巧 I：分部、三角積分、三角代換"),
    "08": () => t("積分技巧 II 與瑕積分"), "09": () => t("積分的幾何應用"), "10": () => t("參數曲線、極座標與物理應用"), "11": () => t("數列"),
    "12": () => t("級數與收斂判別 I"), "13": () => t("收斂判別 II"), "14": () => t("冪級數"), "15": () => t("Taylor 與 Maclaurin 級數"),
    "16": () => t("空間向量與多變數函數"), "17": () => t("可微性、連鎖律與梯度"), "18": () => t("多變數極值"), "19": () => t("重積分"), "20": () => t("向量微積分")
  };

  // 20 張固定卷的 NAMED_EXAMS 定義：題序來自 window.BUZZ_LECTURE_PAPERS（problem_lecture_pack.js）。
  // 固定卷不抽籤：app.js 的 buildNamedExamPaper 看到 fixed 就照題序給。
  function lectureExams(papers) {
    const exams = {};
    Object.entries(papers || {}).forEach(([lecture, paper]) => {
      if (!paper || !Array.isArray(paper.ids) || !paper.ids.length) return;
      exams[`lecture_${lecture}`] = {
        label: t("第 {n} 講隨堂測驗", { n: Number(lecture) }),
        note: LECTURE_TITLES[lecture] ? LECTURE_TITLES[lecture]() : "",
        count: paper.ids.length,
        durationSec: 60 * 60,
        group: "lecture",
        lecture,
        fixed: paper.ids.slice(),
        minRank: 1,
        maxRank: 6
      };
    });
    return exams;
  }

  window.BuzzNamedExamPanel = { render, lectureExams };
})();
