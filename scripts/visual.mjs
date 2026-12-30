// Visual playtest: opens one room with several REAL browser clients, each at a
// different screen size, plays the game by clicking random enabled controls, and
// saves screenshots + a layout report (horizontal overflow, clipped elements,
// small touch targets, tiny text, JS errors).
//
//   npm run dev                                   # in another terminal
//   node scripts/visual.mjs                       # every game
//   node scripts/visual.mjs uno skyjo             # only some
//   OUT=/tmp/shots STEPS=30 LOCALE_UI=en node scripts/visual.mjs uno
//   node scripts/visual.mjs home                  # landing, join sheet, lobby
//
// Needs Playwright + Chromium available on the machine.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.env.BASE ?? "http://localhost:5173";
const OUT = process.env.OUT ?? "shots";
const STEPS = Number(process.env.STEPS ?? 14);
const LOCALE = process.env.LOCALE_UI ?? "fr";
const VIEWPORTS = [
  { id: "phone-s", width: 360, height: 640, touch: true },
  { id: "desktop", width: 1440, height: 900 },
  { id: "phone", width: 390, height: 844, touch: true },
  { id: "tablet", width: 768, height: 1024, touch: true },
  { id: "landscape", width: 844, height: 390, touch: true },
  { id: "tiny", width: 320, height: 568, touch: true },
];
// [min, max] players - keep in sync with GAMES in shared/src/types.ts.
const GAMES = {
  bombparty: [2, 16], petitbac: [2, 12], sixquiprend: [2, 10], codenames: [4, 8],
  skyjo: [2, 8], gartic: [2, 12], devine9: [2, 12], spyfall: [3, 10],
  complots: [3, 6], chateau: [2, 5], loveletter: [2, 6], uno: [2, 10], exploding: [2, 5],
};
const NAMES = ["Léa", "Maximilien-Hugo", "Paul", "Inès", "Bob", "Clémentine"];
const AV = ["pousse", "amanite", "minuit", "neige", "couronne", "corne"];
const CO = ["#7fd1c0", "#86bdf0", "#a893ec", "#f09cc0", "#f0b45c", "#9ccb74"];

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });
const problems = [];

async function audit(page, label) {
  // Mobile emulation widens innerWidth when content overflows, so measure
  // against the size we asked for.
  const r = await page.evaluate((vw) => {
    const out = { overflow: document.documentElement.scrollWidth - vw, clipped: [], small: [], tiny: new Set(), faint: new Set(),
      pages: +Math.max(document.documentElement.scrollHeight / window.innerHeight,
        ...[...document.querySelectorAll("main")].map((m) => m.scrollHeight / Math.max(1, m.clientHeight))).toFixed(2) };
    const name = (el) => `${el.tagName.toLowerCase()} "${(el.innerText || el.getAttribute("aria-label") || el.placeholder || "").trim().slice(0, 24).replace(/\n/g, " ")}"`;
    const scrollsX = (el) => {
      for (let p = el.parentElement; p; p = p.parentElement) {
        const o = getComputedStyle(p).overflowX;
        if ((o === "auto" || o === "scroll") && p.scrollWidth > p.clientWidth && p !== document.body && p !== document.documentElement) return true;
      }
      return false;
    };
    for (const el of document.querySelectorAll("#root button, #root input, #root a, #root h1, #root h2, #root p, #root canvas")) {
      const b = el.getBoundingClientRect();
      if (b.width < 2 || b.height < 2 || getComputedStyle(el).visibility === "hidden") continue;
      if ((b.right > vw + 2 || b.left < -2) && !scrollsX(el)) out.clipped.push(name(el));
      if (/BUTTON|INPUT|A/.test(el.tagName) && el.tagName !== "CANVAS" && (b.height < 36 || b.width < 32)) out.small.push(`${name(el)} ${Math.round(b.width)}x${Math.round(b.height)}`);
    }
    // Contrast: the text colour against the solid colours stacked behind it.
    const cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    cv.canvas.width = cv.canvas.height = 1;
    const rgba = (c) => {
      cv.clearRect(0, 0, 1, 1);
      cv.fillStyle = c;
      cv.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = cv.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const lum = (c) => c.slice(0, 3).map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3]));
    const contrast = (el) => {
      const stack = [];
      let alpha = 1;
      for (let p = el; p; p = p.parentElement) {
        const st = getComputedStyle(p), c = rgba(st.backgroundColor);
        if (st.backgroundImage !== "none") return 99;
        stack.push(c);
        if (c[3] > 0.99) break;
      }
      for (let p = el; p; p = p.parentElement) alpha *= +getComputedStyle(p).opacity;
      if (alpha < 0.15) return 99; // fading away
      const back = stack.reverse().reduce((b, c) => over(c, b), [0, 0, 0]), ink = rgba(getComputedStyle(el).color);
      ink[3] *= alpha;
      const a = lum(over(ink, back)), b = lum(back);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };
    const w = document.createTreeWalker(document.querySelector("#root"), NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const s = w.currentNode.textContent.trim();
      if (s.length < 2 || !/[\p{L}\d]/u.test(s)) continue;
      const f = parseFloat(getComputedStyle(w.currentNode.parentElement).fontSize);
      const box = w.currentNode.parentElement.getBoundingClientRect(), k = box.width > 2 && box.height > 2 ? contrast(w.currentNode.parentElement) : 99;
      if (k < (f >= 24 ? 3 : 4.5)) out.faint.add(`${k.toFixed(1)} "${s.slice(0, 18)}"`);
      if (f < 11) out.tiny.add(`${f.toFixed(1)}px "${s.slice(0, 18)}"`);
    }
    out.tiny = [...out.tiny];
    out.faint = [...out.faint];
    return out;
  }, page.viewportSize().width);
  const line = [];
  if (r.overflow > 1) line.push(`H-OVERFLOW +${r.overflow}px`);
  if (r.clipped.length) line.push(`clipped: ${[...new Set(r.clipped)].slice(0, 5).join(", ")}`);
  if (r.small.length) line.push(`small targets(${r.small.length}): ${[...new Set(r.small)].slice(0, 4).join(", ")}`);
  if (r.tiny.length) line.push(`tiny text(${r.tiny.length}): ${r.tiny.slice(0, 3).join(", ")}`);
  if (r.faint.length) line.push(`low contrast(${r.faint.length}): ${r.faint.slice(0, 4).join(", ")}`);
  problems.push(`${label.padEnd(34)} ${String(r.pages).padStart(5)} x stage height  ${line.join(" | ") || "ok"}`);
}

async function newClient(browser, i, url) {
  const v = VIEWPORTS[i];
  const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, hasTouch: !!v.touch, isMobile: !!v.touch, reducedMotion: process.env.MOTION ? undefined : "reduce" });
  await ctx.addInitScript(([n, a, c, loc, i]) => {
    if (!localStorage.getItem("pebble.identity.v1"))
      localStorage.setItem("pebble.identity.v1", JSON.stringify({ sessionId: `v-${i}-${Math.random()}`, name: n, avatar: a, color: c }));
    localStorage.setItem("pebble.locale", loc);
  }, [NAMES[i], AV[i], CO[i], LOCALE, i]);
  const page = await ctx.newPage();
  page.vid = v.id;
  page.on("pageerror", (e) => problems.push(`!! ${v.id} JS ERROR: ${e.message.slice(0, 200)}`));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource|ERR_|fontshare/.test(m.text()) && problems.push(`!! ${v.id} console: ${m.text().slice(0, 200)}`));
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await wait(400);
  return page;
}
const shot = async (page, label, fullPage = true) => {
  await page.screenshot({ path: `${OUT}/${label}-${page.vid}.png`, fullPage });
  await audit(page, `${label}-${page.vid}`);
};

/** Drive the socket store directly: faster and independent of lobby markup. */
const store = (page, fn, arg) => page.evaluate(async ([f, a]) => {
  return new Function("s", "a", `return (${f})(s, a)`)(window.__pebble.getState(), a);
}, [fn.toString(), arg]);

async function openRoom(browser, n) {
  const host = await newClient(browser, 0, BASE);
  const res = await store(host, (s) => s.createRoom());
  const code = res.room.code;
  const pages = [host];
  for (let i = 1; i < n; i++) {
    const p = await newClient(browser, i, BASE);
    await store(p, (s, c) => s.joinRoom(c), code);
    pages.push(p);
  }
  await wait(400);
  return pages;
}

async function monkey(page) {
  // Click one random enabled control of the stage; type a word if there's a field.
  await page.evaluate(() => {
    const vis = (e) => e.offsetParent !== null && !e.disabled;
    const scope = document.querySelector("main") ?? document.body;
    const bs = [...scope.querySelectorAll("button, [role=button]")].filter(vis)
      .filter((b) => !/quitter|leave|terminer la partie|end game|lobby|salon|r[eè]gles|rules/i.test(b.innerText + (b.getAttribute("aria-label") ?? "")));
    if (bs.length) bs[Math.floor(Math.random() * bs.length)].click();
  }).catch(() => {});
}

async function playGame(browser, id) {
  const [, max] = GAMES[id];
  const pages = await openRoom(browser, Math.min(max, VIEWPORTS.length, Number(process.env.PLAYERS ?? 6)));
  await store(pages[0], (s, g) => s.selectGame(g), id);
  await wait(300);
  const r = await store(pages[0], (s) => s.start());
  if (!r.ok) problems.push(`!! ${id} could not start: ${r.reason}`);
  await wait(1200);
  await Promise.all(pages.map((p) => shot(p, `${id}-1start`)));
  for (let i = 0; i < STEPS; i++) {
    await Promise.all(pages.map(monkey));
    await wait(220);
    if (i === Math.floor(STEPS / 2)) await Promise.all(pages.map((p) => shot(p, `${id}-2mid`)));
  }
  await wait(500);
  await Promise.all(pages.map((p) => shot(p, `${id}-3late`)));
  await Promise.all(pages.map((p) => p.context().close()));
}

async function home(browser) {
  await Promise.all(VIEWPORTS.map(async (_, i) => {
    const p = await newClient(browser, i, BASE);
    await shot(p, "home-1landing");
    await p.goto(`${BASE}/r/ABCD`); await wait(900);
    await shot(p, "home-2join");
    await p.context().close();
  }));
  const pages = await openRoom(browser, 6);
  await Promise.all(pages.map((p) => shot(p, "home-3lobby")));
}

const args = process.argv.slice(2);
const list = args.length ? args : ["home", ...Object.keys(GAMES)];
const browser = await chromium.launch();
for (const g of list) {
  try { g === "home" ? await home(browser) : await playGame(browser, g); }
  catch (e) { problems.push(`!! ${g} harness: ${e.message.slice(0, 300)}`); }
}
await browser.close();
console.log(problems.join("\n"));
