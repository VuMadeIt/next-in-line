import fs from "node:fs";
// Thumbnail designs: a white page, their profile picture in a circle, a few words.
// Each one takes a person and returns a 1280x720 page.
// p = { name, avatar, number }   (name is already HTML-safe)

const css = `.t{position:relative;width:1280px;height:720px;overflow:hidden;background:#fff;color:#0d0d0d}
.t img{position:absolute;border-radius:50%;object-fit:cover;box-shadow:0 0 0 3px #dcdcdc}
.t h1{position:absolute;left:0;top:34px;width:1280px;margin:0;text-align:center;font:700 138px/1 "Figtree",sans-serif;letter-spacing:-.045em;white-space:nowrap}
.t svg{position:absolute;left:0;top:0}`; // the thin grey ring keeps white pictures visible on white

const circle = (p, size, top) => `<img src="${p.avatar}" alt="" style="left:${640 - size / 2}px;top:${top}px;width:${size}px;height:${size}px">`;
const arrow = `<svg width="1280" height="720" viewBox="0 0 1280 720" aria-hidden="true"><g fill="none" stroke="#f0260f" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"><path d="M1120 206C1136 330 1060 420 926 432"></path><path d="M990 366L922 432l78 56"></path></g></svg>`;
const words = (text) => (p) => `<div class="t"><h1>${text}</h1>${circle(p, 496, 198)}${arrow}</div>`;

// An original 3D crown, modelled in Blender. Its bottom edge is cut to sit on the circle.
const crownPicture = `data:image/png;base64,${fs.readFileSync(new URL("../assets/crown.png", import.meta.url)).toString("base64")}`;
const crown = (width, top) => `<img src="${crownPicture}" alt="" style="left:${640 - width / 2}px;top:${top}px;width:${width}px;border-radius:0;box-shadow:none;filter:drop-shadow(0 7px 9px rgba(90,40,0,.35))">`;

export const designs = {
  crown: { css, html: (p) => `<div class="t"><h1 style="top:22px;font-size:130px">latest subscriber</h1>${circle(p, 420, 290)}${arrow}${crown(430, 146)}</div>` },
  latest: { css, html: words("latest subscriber") },
  next: { css, html: words("you\u2019re next") },
  plain: { css, html: (p) => `<div class="t">${circle(p, 640, 40)}</div>` },
};

// The proof picture each person can look up later.
// r = { name, title, number, views, from, thumb }
export const receipt = {
  css: `.re{width:1280px;background:#fff;color:#121212;font-family:"Figtree","Noto Sans JP",sans-serif;padding:44px;box-sizing:border-box}
.re img{display:block;width:1192px;height:670px}.re h1{font-size:50px;line-height:1.15;margin:30px 0 8px;letter-spacing:-.02em;overflow-wrap:anywhere}
.re p{margin:0;font-size:30px;line-height:1.45;color:#4d4d4d}.re .b{margin-top:26px;padding-top:22px;border-top:3px solid #121212;color:#121212}`,
  html: (r) => `<div class="re"><img src="${r.thumb}" alt=""><h1>${r.title}</h1>${r.views === undefined ? "" : `<p>${r.views} views at the time${r.live ? ". Captured live from YouTube" : ""}</p>`}<p class="b">${r.name}, ${r.from ? `you were number ${r.number} in line. Your turn started ${r.from.replace(/\.$/, "")}.` : `you're number ${r.number}. Your turn on the real video is coming.`}</p></div>`,
};
