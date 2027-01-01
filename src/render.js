import fs from "node:fs";
import http from "node:http";
import { chromium } from "playwright-core";
import { designs, receipt } from "./thumbnails.js";

const root = new URL("..", import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root));
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const dataUrl = (buf, type = "image/jpeg") => `data:${type};base64,${Buffer.from(buf).toString("base64")}`;

const FONTS = { figtree: "Figtree" };
const fontCss = () => fs.readdirSync(new URL("fonts/", root)).filter((f) => f.endsWith(".woff2")).map((f) => {
  const [, key, ext, weight] = f.match(/^(.+?)-latin(-ext)?-(\d+)-/);
  const range = ext ? "U+0100-02BA,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20C0" : "U+0000-00FF,U+0131,U+0152-0153,U+2000-206F,U+20AC,U+2122";
  return `@font-face{font-family:"${FONTS[key]}";font-weight:${weight};src:url(${dataUrl(read("fonts/" + f), "font/woff2")});unicode-range:${range}}`;
}).join("");
// Names come in every alphabet. Google Fonts fills in whatever the display fonts lack.
const WORLD = "https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@700&family=Noto+Sans+KR:wght@700&family=Noto+Sans+SC:wght@700&family=Noto+Sans+Arabic:wght@700&family=Noto+Sans+Devanagari:wght@700&family=Noto+Sans:wght@700&family=Noto+Color+Emoji&display=swap";

export async function openStudio() {
  const paths = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean);
  const executablePath = paths.find((p) => fs.existsSync(p));
  const browser = await chromium.launch({ ...(executablePath ? { executablePath } : { channel: "chrome" }), args: ["--disable-3d-apis"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const fonts = fontCss();
  let judge;

  async function shoot(css, body, full, world = "") {
    css = css.replaceAll('"Noto Sans JP"', '"Noto Sans JP","Noto Sans KR","Noto Sans SC","Noto Sans Arabic","Noto Sans Devanagari","Noto Sans","Noto Color Emoji"');
    await page.setContent(`<!doctype html><meta charset="utf-8">${world}<style>${fonts}body{margin:0}${css}</style>${body}`, { waitUntil: "load", timeout: 20000 });
    await page.evaluate(async () => {
      await document.fonts.ready;
      for (const el of document.querySelectorAll("[data-fit]")) {
        const [w, h] = el.dataset.fit.split(",").map(Number);
        if (getComputedStyle(el).display === "inline") el.style.display = "inline-block";
        let size = parseFloat(getComputedStyle(el).fontSize);
        while (size > 14 && (el.scrollWidth > w || el.offsetWidth > w + 1 || (h > 100 && el.scrollHeight > h))) el.style.fontSize = `${(size *= 0.95)}px`;
      }
      await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
    });
    return page.screenshot({ type: "jpeg", quality: 92, fullPage: full });
  }

  return {
    page,
    thumbnail: (design, person) => { // needs nothing from the internet, so it can't get stuck

      const d = designs[design];
      if (!d) throw new Error(`No design called "${design}". Pick from: ${Object.keys(designs).join(", ")}`);
      return shoot(d.css, d.html({ ...person, name: esc(person.name) }), false);
    },
    receipt: (r) => shoot(receipt.css, receipt.html({ ...r, name: esc(r.name), title: esc(r.title) }), true, `<link rel="stylesheet" href="${WORLD}">`),

    // Is this profile picture safe to put on a public thumbnail?
    // A real picture of the video in YouTube's own embedded player. Returns null unless it really shows this thumbnail,
    // because YouTube can take a few minutes to swap the old one out.
    async live(videoId, thumb, { tries = 4, pause = 15000, page: url = `https://www.youtube.com/embed/${videoId}` } = {}) {
      const site = http.createServer((_, res) => { // the player wants to know which page it's on, so it needs a real address
        res.writeHead(200, { "content-type": "text/html", "referrer-policy": "strict-origin-when-cross-origin" });
        res.end(`<body style="margin:0"><iframe width="1280" height="720" style="border:0;display:block" src="${esc(url)}"></iframe>`);
      });
      await new Promise((ok) => site.listen(0, "127.0.0.1", ok));
      try {
        for (let n = 1; n <= tries; n++) {
          const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } }); // a fresh one each time, so nothing is remembered
          try {
            await tab.goto(`http://localhost:${site.address().port}/`, { timeout: 20000 });
            await tab.waitForTimeout(6000);
            const shot = await tab.screenshot({ type: "jpeg", quality: 92 });
            if (await this.same(shot, thumb)) return shot;
          } catch { /* try again */ } finally { await tab.close().catch(() => {}); }
          if (n < tries) await new Promise((ok) => setTimeout(ok, pause));
        }
        return null;
      } finally { site.close(); }
    },
    // Is it the same person? Compares the circle and the arrow, which the player leaves uncovered.
    async same(a, b) {
      const off = await page.evaluate(async (urls) => {
        const px = await Promise.all(urls.map(async (u) => {
          const i = new Image(); i.src = u; await i.decode();
          const c = document.createElement("canvas"); c.width = 128; c.height = 72;
          const x = c.getContext("2d"); x.drawImage(i, 0, 0, 128, 72);
          return [x.getImageData(46, 40, 38, 29).data, x.getImageData(90, 18, 26, 34).data];
        }));
        return px[0].map((d, k) => { let sum = 0; for (let i = 0; i < d.length; i++) sum += Math.abs(d[i] - px[1][k][i]); return sum / d.length; });
      }, [dataUrl(a), dataUrl(b)]);
      return off[0] < 7 && off[1] < 9;
    },
    // It gets its own tab, so if the check ever hangs it can't freeze the drawing. The tab stays open for the next picture.
    async looksSafe(avatar) {
      let timer;
      const tooLong = new Promise((_, no) => { timer = setTimeout(no, 25000, new Error("picture check took too long")); });
      const checking = (async () => {
        if (!judge) {
          judge = await browser.newPage();
          await judge.setContent("<p>");
          for (const f of ["nsfw-model.min.js", "nsfw-weights.min.js", "nsfwjs.min.js"]) await judge.addScriptTag({ content: read("vendor/" + f).toString() });
          await judge.evaluate(async () => { window.model = await nsfwjs.load("MobileNetV2"); });
        }
        return judge.evaluate(async (src) => {
          const img = new Image(); img.src = src; await img.decode();
          return Object.fromEntries((await window.model.classify(img)).map((x) => [x.className, x.probability]));
        }, avatar);
      })();
      checking.catch(() => {});
      try {
        const scores = await Promise.race([checking, tooLong]); // any failure here means we use their initial
        return { ok: scores.Porn + scores.Hentai < 0.25 && scores.Sexy < 0.6, scores };
      } catch (e) { judge?.close().catch(() => {}); judge = null; throw e; }
      finally { clearTimeout(timer); }
    },
    close: () => browser.close(),
  };
}

// Stand-in for a profile picture we'd rather not use: their first letter, or a plain
// silhouette when the letter isn't one every computer has a font for.
export function letterAvatar(name) {
  const colors = ["#7a3fb8", "#0b7a75", "#c2410c", "#1d4ed8", "#b4235a", "#3f6212"];
  const first = [...name][0] ?? "";
  const color = first ? colors[[...name].reduce((n, c) => n + c.codePointAt(0), 0) % colors.length] : "#9a9a9a";
  const inside = /^[\p{Script=Latin}0-9]$/u.test(first)
    ? `<text x="400" y="560" font-family="Arial,sans-serif" font-size="460" fill="#fff" text-anchor="middle">${esc(first.toUpperCase())}</text>`
    : `<g fill="#fff"><circle cx="400" cy="310" r="130"/><path d="M150 680c0-140 110-210 250-210s250 70 250 210z"/></g>`;
  return dataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800"><rect width="800" height="800" fill="${color}"/>${inside}</svg>`, "image/svg+xml");
}
