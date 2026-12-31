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

// An original crown, drawn about 650 wide, then scaled and placed by the bottom middle of its band.
const crown = (x, y, scale) => {
  const ball = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#ball)" stroke="#a65c00" stroke-width="5"/><ellipse cx="${cx - r * 0.32}" cy="${cy - r * 0.4}" rx="${r * 0.32}" ry="${r * 0.22}" fill="#fff" opacity=".95"/>`;
  const spike = (left, tip, top, right) => `<path d="M${left}-70L${tip} ${top} ${right}-70z" fill="url(#gold)"/><path d="M${tip} ${top}L${right}-70 ${tip + (right - tip) * 0.25}-70z" fill="#d97900" opacity=".5"/><path d="M${tip} ${top + 26}L${left + (tip - left) * 0.45}-74 ${left + (tip - left) * 0.72}-74z" fill="#fff6c4" opacity=".75"/>`;
  const gem = (cx, cy, color, light) => `<g transform="translate(${cx} ${cy})"><path d="M0-27L25 0 0 27-25 0z" fill="${color}" stroke="#a65c00" stroke-width="5"/><path d="M0-19L-17 0 0-3z" fill="${light}"/></g>`;
  return `<svg width="1280" height="720" viewBox="0 0 1280 720" aria-hidden="true"><defs>
<linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe873"/><stop offset=".55" stop-color="#ffbe12"/><stop offset="1" stop-color="#ef8600"/></linearGradient>
<linearGradient id="band" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d97700"/><stop offset=".22" stop-color="#ffe579"/><stop offset=".45" stop-color="#ffc21a"/><stop offset=".8" stop-color="#ffb000"/><stop offset="1" stop-color="#c96a00"/></linearGradient>
<radialGradient id="ball" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#fff3a8"/><stop offset=".5" stop-color="#ffc61f"/><stop offset="1" stop-color="#dd7a00"/></radialGradient>
<filter id="drop" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="12" stdDeviation="12" flood-color="#5a2c00" flood-opacity=".45"/></filter></defs>
<g transform="translate(${x} ${y}) scale(${scale})" stroke-linejoin="round" filter="url(#drop)">
<g fill="#c56b00" stroke="#a65c00" stroke-width="5"><path d="M-205-70L-168-238-120-70zM120-70L168-238 205-70zM-60-70L0-250 60-70z"/></g>${ball(-168, -244, 19)}${ball(168, -244, 19)}
<g stroke="#a65c00" stroke-width="9"><path d="M-262-70L-306-258-150-130-100-318 0-140 100-318 150-130 306-258 262-70z" fill="url(#gold)"/></g>
<clipPath id="inside"><path d="M-262-70L-306-258-150-130-100-318 0-140 100-318 150-130 306-258 262-70z"/></clipPath><g clip-path="url(#inside)">${spike(-262, -306, -258, -150)}${spike(-150, -100, -318, 0)}${spike(0, 100, -318, 150)}${spike(150, 306, -258, 262)}</g>
<path d="M-262-70L-306-258-150-130-100-318 0-140 100-318 150-130 306-258 262-70" fill="none" stroke="#a65c00" stroke-width="7"/>
<path d="M-268-92Q0-36 268-92L256 0Q0 52-256 0z" fill="url(#band)" stroke="#a65c00" stroke-width="8"/>
<path d="M-262-82Q0-28 262-82L260-68Q0-14-260-68z" fill="#fff4b8" opacity=".85"/><path d="M-256-14Q0 36 256-14L255-2Q0 48-255-2z" fill="#b95f00" opacity=".55"/>
${gem(-178, -27, "#e01e3c", "#ff8c9d")}${gem(-90, -14, "#1c6fff", "#96c1ff")}${gem(0, -9, "#e01e3c", "#ff8c9d")}${gem(90, -14, "#1c6fff", "#96c1ff")}${gem(178, -27, "#e01e3c", "#ff8c9d")}
${ball(-306, -266, 27)}${ball(-100, -328, 32)}${ball(100, -328, 32)}${ball(306, -266, 27)}</g></svg>`;
};

export const designs = {
  crown: { css, html: (p) => `<div class="t"><h1 style="top:22px;font-size:130px">latest subscriber</h1>${circle(p, 436, 272)}${arrow}${crown(640, 362, 0.54)}</div>` },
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
  html: (r) => `<div class="re"><img src="${r.thumb}" alt=""><h1>${r.title}</h1><p>${r.views} views at the time</p><p class="b">${r.name}, you were number ${r.number} in line. Your turn started ${r.from.replace(/\.$/, "")}.</p></div>`,
};
