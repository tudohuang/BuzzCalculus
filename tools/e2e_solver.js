// 丟一題進來（解題機）的 E2E：首頁大輸入框 → 打題目 → 一行一行寫、展開為什麼、換我選、對答案、同型練習、連結、解不出來。
// 桌機與手機（390）各走一次，量橫向溢出。用法：node tools/e2e_solver.js（--shots 資料夾：另存截圖）
"use strict";
const fs = require("fs");
const path = require("path");
const { launch, sleep, ciFail } = require("./lib/cdp.js");
const staticServer = require("./lib/static_server.js");

const ROOT = path.join(__dirname, "..");
const at = process.argv.indexOf("--shots");
const SHOTS = at > 0 ? process.argv[at + 1] : "";
const SEED = { records: {}, totalAnswered: 60, totalCorrect: 40, onboarded: true, onboardingDone: true, history: [], mistakes: {}, settings: { lang: "zh" } };
let passed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log(`  ok   ${name}${detail ? `  —— ${detail}` : ""}`); } else { failures.push(`${name}${detail ? `（${detail}）` : ""}`); ciFail(name, detail); console.log(`  XX   ${name}${detail ? `  —— ${detail}` : ""}`); }
}

async function run() {
  const server = await staticServer.start(ROOT, 0);
  const chrome = await launch();
  const ev = (c) => chrome.evaluate(c);
  const waitFor = async (expr, ms = 20000) => { for (let t = 0; t < ms; t += 150) { if (await ev(`return Boolean(${expr});`)) return true; await sleep(150); } return false; };
  const shot = async (name) => { if (!SHOTS) return; const r = await chrome.send("Page.captureScreenshot", { format: "png" }); fs.mkdirSync(SHOTS, { recursive: true }); fs.writeFileSync(path.join(SHOTS, `${name}.png`), Buffer.from(r.data, "base64")); };
  // 真的點：捲到看得到、確認那個點最上層就是它
  const tap = async (sel) => {
    const p = await ev(`const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; const top = document.elementFromPoint(x, y); return { x, y, hit: Boolean(top && (top === el || el.contains(top))) };`);
    if (!p || !p.hit) return false;
    for (const type of ["mousePressed", "mouseReleased"]) await chrome.send("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
    await sleep(250);
    return true;
  };
  const type = async (sel, text) => { await ev(`const i = document.querySelector(${JSON.stringify(sel)}); i.focus(); i.select(); return 1;`); await chrome.send("Input.insertText", { text }); await sleep(250); };
  const solve = async (text) => { await type("[data-sv-src]", text); await tap('[data-sv-form] button'); return waitFor(`document.querySelector(".sv-ln, .sv-none, .sv-pick")`); };
  try {
    for (const W of [1280, 390]) {
      const tag = W < 500 ? "手機" : "桌機";
      await chrome.send("Emulation.setDeviceMetricsOverride", { width: W, height: 860, deviceScaleFactor: 1, mobile: W < 500 });
      await chrome.navigate(`${server.url}/index.html`);
      await ev(`localStorage.clear(); localStorage.setItem("buzzcalculus.records.v1", ${JSON.stringify(JSON.stringify(SEED))}); return 1;`);
      await chrome.navigate(`${server.url}/index.html`);
      await waitFor(`document.querySelector("#app .screen")`);
      await sleep(900);
      // 開局流程／導覽若出現就關掉（不是這支要測的）
      await ev(`const b = document.querySelector('[data-tour="skip"], [data-action="skip-onboarding"], [data-action="skip-tour"]'); if (b) b.click(); return 1;`);
      await sleep(400);
      const card = await ev(`const c = document.querySelector(".solve-card"); if (!c) return null; const r = c.getBoundingClientRect(); return { top: Math.round(r.top), w: Math.round(r.width) };`);
      check(`${tag}：首頁第一屏看得到大輸入框`, card && card.top < 700, JSON.stringify(card));
      await shot(`${W}-home`);
      await type('[data-solve-form] input', "∫ x^2 e^x dx");
      await tap('[data-solve-form] button');
      check(`${tag}：送出就開解題機、寫出第一行`, await waitFor(`document.querySelectorAll(".sv-ln").length === 1`));
      await sleep(900);
      const first = await ev(`const l = document.querySelector(".sv-ln"); return { t: l.querySelector(".sv-h").textContent, why: Boolean(l.querySelector(".sv-w")), ok: Boolean(l.querySelector("em")), kat: Boolean(l.querySelector(".sv-t .katex")) };`);
      check(`${tag}：第一行寫用分部、說明展開、打勾`, /分部/.test(first.t) && first.why && first.ok && first.kat, JSON.stringify(first));
      await tap('[data-sv="next"]'); await tap('[data-sv="next"]');
      check(`${tag}：寫完出現答案`, await waitFor(`document.querySelector(".sv-done")`));
      await sleep(1200);
      await shot(`${W}-done`);
      check(`${tag}：圖畫出來、拖著有讀數`, await ev(`return document.querySelectorAll("[data-sv-plot] path").length > 2 && /f = /.test(document.querySelector("[data-sv-read]").textContent);`));
      const over = await ev(`const o = document.querySelector(".sv-ov"); return o.scrollWidth - o.clientWidth;`);
      check(`${tag}：沒有橫向溢出`, over <= 1, `多 ${over}px`);
      await type("[data-sv-mine]", "(x^2-2x+2)e^x"); await tap("[data-sv-judge] button");
      check(`${tag}：寫法不同的正確答案判對`, await waitFor(`document.querySelector(".sv-res.is-ok")`, 3000));
      await type("[data-sv-mine]", "-(x^2-2x+2)e^x"); await tap("[data-sv-judge] button");
      check(`${tag}：差一個負號說得出來`, await waitFor(`/負號/.test((document.querySelector(".sv-res.is-no") || {}).textContent || "")`, 3000));
      // 換我選
      await tap('[data-sv="pick"]');
      check(`${tag}：換我選 → 四個選項`, await waitFor(`document.querySelectorAll("[data-sv-opt]").length === 4`, 3000));
      await shot(`${W}-pick`);
      const wrongSel = await ev(`const b = [...document.querySelectorAll("[data-sv-opt]")].find((x) => !/分部/.test(x.textContent)); return '[data-sv-opt="' + b.dataset.svOpt + '"]';`);
      await tap(wrongSel);
      check(`${tag}：選錯劃掉、不前進`, await ev(`return document.querySelectorAll("[data-sv-opt].is-no").length === 1 && document.querySelectorAll(".sv-ln").length === 0;`));
      await tap('[data-sv-opt="分部積分"]');
      check(`${tag}：選對寫出那一行`, await waitFor(`document.querySelectorAll(".sv-ln").length === 1`, 3000));
      await tap('[data-sv="pick"]');
      // 讀不同寫法：LaTeX、極限、微分
      for (const [src, want] of [["\\int_0^1 \\frac{1}{1+x^2}\\,dx", "π"], ["lim x->0 (x - sin x)/x^3", "6"], ["d/dx x^x", "ln"], ["lim x->0 |x|/x", "不存在"]]) {
        await solve(src); await tap('[data-sv="all"]');
        const ans = await waitFor(`document.querySelector(".sv-done") && document.querySelector(".sv-done").textContent.includes(${JSON.stringify(want)})`, 6000);
        check(`${tag}：${src}`, ans);
      }
      // 只打式子 → 選要做什麼
      await type("[data-sv-src]", "x^3-3x"); await tap('[data-sv-mode="curve"]'); await tap("[data-sv-form] button");
      await waitFor(`document.querySelector(".sv-ln")`); await tap('[data-sv="all"]');
      check(`${tag}：曲線分析找到極大極小`, await waitFor(`/極大/.test(document.querySelector(".sv-paper").textContent) && /極小/.test(document.querySelector(".sv-paper").textContent)`, 4000));
      await sleep(300); await shot(`${W}-curve`);
      // 解不出來要老實
      await solve("∫ e^(-x^2) dx");
      check(`${tag}：沒有初等反導函數 → 說清楚、不給假答案`, await ev(`return /初等函數/.test(document.querySelector(".sv-paper").textContent) && !document.querySelector(".sv-done");`));
      await type("[data-sv-src]", "∫ foo( dx"); await sleep(200);
      check(`${tag}：看不懂會說`, await ev(`return document.querySelector("[data-sv-prev]").classList.contains("is-bad") && document.querySelector("[data-sv-prev]").textContent.length > 2;`));
      await chrome.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      check(`${tag}：Esc 關掉`, await waitFor(`!document.querySelector(".sv-ov")`, 3000));
      // 連結
      await ev(`window.location.hash = "#solve=" + encodeURIComponent("∫ sin(x)^3 dx"); return 1;`);
      check(`${tag}：#solve= 連結直接開`, await waitFor(`document.querySelectorAll(".sv-ln").length >= 1`));
      await tap('[data-sv="all"]');
      const hasPractice = await waitFor(`document.querySelector('[data-sv="practice"]')`, 4000);
      check(`${tag}：有同型練習`, hasPractice);
      await tap('[data-sv="practice"]');
      check(`${tag}：練三題真的開一局`, await waitFor(`document.querySelector(".topbar.is-quiz") && !document.querySelector(".sv-ov")`, 5000));
    }
    const errors = await ev(`return (window.__buzzErrors || []).length;`);
    check("沒有未捕捉的例外", !errors, errors ? `${errors} 個` : "");
  } finally {
    await chrome.close();
    await server.stop();
  }
  console.log(`\nE2E 丟一題進來: ${passed}/${passed + failures.length} 通過`);
  if (failures.length) { failures.forEach((f) => console.error("  " + f)); process.exit(1); }
  console.log("solver OK");
}
run().catch((e) => { console.error(e); process.exit(1); });
