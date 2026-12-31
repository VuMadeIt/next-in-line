import fs from "node:fs";
import { chromium } from "playwright-core";
import { designs, receipt } from "./thumbnails.js";

const root = new URL("..", import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root));
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const dataUrl = (buf, type = "image/jpeg") => `data:${type};base64,${Buffer.from(buf).toString("base64")}`;

const FONTS = { "league-gothic": "League Gothic", "pirata-one": "Pirata One", "permanent-marker": "Permanent Marker", "dela-gothic-one": "Dela Gothic One", "libre-caslon-text": "Libre Caslon Text", "saira-stencil-one": "Saira Stencil One", figtree: "Figtree", tinos: "Tinos" };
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

  async function shoot(css, body, full) {
    css = css.replaceAll('"Noto Sans JP"', '"Noto Sans JP","Noto Sans KR","Noto Sans SC","Noto Sans Arabic","Noto Sans Devanagari","Noto Sans","Noto Color Emoji"');
    await page.setContent(`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="${WORLD}"><style>${fonts}body{margin:0}${css}</style>${body}`, { waitUntil: "load" });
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
    thumbnail: (design, person, config) => {
      const d = designs[design];
      if (!d) throw new Error(`No design called "${design}". Pick from: ${Object.keys(designs).join(", ")}`);
      const before = (person.before ?? []).map((b) => ({ name: esc(b.name) }));
      return shoot(d.css, d.html({ ...person, name: esc(person.name), before }, config), false);
    },
    receipt: (r) => shoot(receipt.css, receipt.html({ ...r, name: esc(r.name), title: esc(r.title) }), true),

    // Is this profile picture safe to put on a public thumbnail?
    async looksSafe(avatar) {
      await page.setContent(`<img id="a" src="${avatar}">`);
      for (const f of ["nsfw-model.min.js", "nsfw-weights.min.js", "nsfwjs.min.js"]) await page.addScriptTag({ content: read("vendor/" + f).toString() });
      const scoring = page.evaluate(async () => {
        const img = document.getElementById("a"); await img.decode();
        const model = await nsfwjs.load("MobileNetV2");
        return Object.fromEntries((await model.classify(img)).map((x) => [x.className, x.probability]));
      });
      const tooLong = new Promise((_, no) => setTimeout(no, 25000, new Error("picture check took too long")).unref());
      const scores = await Promise.race([scoring, tooLong]); // any failure here means we use their initial
      return { ok: scores.Porn + scores.Hentai < 0.25 && scores.Sexy < 0.6, scores };
    },
    close: () => browser.close(),
  };
}

// Stand-in for a profile picture we'd rather not use.
export function letterAvatar(name) {
  const colors = ["#7a3fb8", "#0b7a75", "#c2410c", "#1d4ed8", "#b4235a", "#3f6212"];
  const first = [...name][0]?.toUpperCase() ?? "?";
  const color = colors[[...name].reduce((n, c) => n + c.codePointAt(0), 0) % colors.length];
  return dataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800"><rect width="800" height="800" fill="${color}"/><text x="400" y="560" font-family="Arial,sans-serif" font-size="460" fill="#fff" text-anchor="middle">${esc(first)}</text></svg>`, "image/svg+xml");
}
