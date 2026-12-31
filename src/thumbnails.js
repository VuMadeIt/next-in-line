// Every thumbnail design. Each one takes a person and returns a 1280x720 page.
// p = { name, avatar, number, before: [{name}] }   (name is already HTML-safe)
// data-fit="width,height" shrinks text until it fits that box.

const digits = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg" };
const bars = { a: "M14 6h52l-10 12H24z", b: "M70 10v56l-6 6-6-8V22z", c: "M70 134V78l-6-6-6 8v42z", d: "M14 138h52l-10-12H24z", e: "M10 134V78l6-6 6 8v42z", f: "M10 10v56l6 6 6-8V22z", g: "M18 72l8-7h28l8 7-8 7H26z" };
const led = (n) => String(n).padStart(3, "0").split("").map((d) =>
  `<svg viewBox="0 0 80 144" width="150" height="270" aria-hidden="true">${Object.entries(bars).map(([k, path]) => `<path d="${path}" fill="${digits[d].includes(k) ? "#ff3b1f" : "#3a0f0b"}"></path>`).join("")}</svg>`).join("");

const suit = `<svg viewBox="0 0 1280 720" width="1280" height="720" style="position:absolute;left:0;top:0" aria-hidden="true">
<path d="M170 720c10-130 60-190 190-225l170-50h220l170 50c130 35 180 95 190 225z" fill="#22304f"></path>
<path d="M530 445l110 275 110-275-50-35H580z" fill="#f7f7f4"></path>
<path d="M610 500h60l16 40-24 34 26 146h-96l26-146-24-34z" fill="#c8281e"></path>
<path d="M618 574l44 0 5 28-55 22zM607 650l63-26 5 28-73 30z" fill="#f2b32c"></path>
<path d="M530 445l-52 22 26 92-40 20 176 141zM750 445l52 22-26 92 40 20-176 141z" fill="#2d3e66"></path>
<path d="M580 410l60 78-62 40-52-84zM700 410l-60 78 62 40 52-84z" fill="#fff" stroke="#d5d9e2" stroke-width="3"></path>
</svg>`;

export const designs = {
  // Swap the drawn suit for a real photo of you: see "photo" in config.json.
  interview: {
    title: "Your body, their face",
    css: `.iv{position:relative;width:1280px;height:720px;overflow:hidden;background:#7fa3bd radial-gradient(circle at 50% 38%,#c6d9e4 0,#8fb0c6 34%,#5b7f9b 78%)}
.iv .face{position:absolute;border-radius:50%;object-fit:cover;border:14px solid #fff}
.iv .bg{position:absolute;left:0;top:0;width:1280px;height:720px;object-fit:cover}
.iv .plate{position:absolute;left:40px;bottom:36px;background:#fff;color:#111;font:400 92px/1 "Permanent Marker","Noto Sans JP",cursive;padding:18px 34px 20px;transform:rotate(-3deg);white-space:nowrap}`,
    html: (p, c) => { const f = c?.photo ? c.face : { x: 640, y: 250, r: 215 };
      return `<div class="iv">${c?.photo ? `<img class="bg" src="${c.photo}" alt="">` : suit}<img class="face" src="${p.avatar}" alt="" style="left:${f.x - f.r}px;top:${f.y - f.r}px;width:${f.r * 2}px;height:${f.r * 2}px;box-sizing:border-box"><div class="plate" data-fit="560,140">hire me</div></div>`; },
  },
  you: {
    title: "This could be you",
    css: `.yo{position:relative;width:1280px;height:720px;overflow:hidden;background:#1746ff}
.yo img{position:absolute;left:0;top:0;width:720px;height:720px;object-fit:cover}
.yo .t{position:absolute;left:758px;top:44px;width:500px;margin:0;color:#fff;font:400 134px/.98 "Dela Gothic One",sans-serif;letter-spacing:-.03em}
.yo svg{position:absolute;left:600px;top:560px}`,
    html: (p) => `<div class="yo"><img src="${p.avatar}" alt=""><h1 class="t">this<br>could<br>be you</h1><svg width="420" height="140" viewBox="0 0 420 140" aria-hidden="true"><path d="M400 24C330 110 190 128 46 84" fill="none" stroke="#ffe11a" stroke-width="22" stroke-linecap="round"></path><path d="M98 26L36 80l74 46" fill="none" stroke="#ffe11a" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"></path></svg></div>`,
  },
  paper: {
    title: "Front page news",
    css: `.np{position:relative;width:1280px;height:720px;overflow:hidden;background:#3b3f42}
.np .s{position:absolute;left:-40px;top:-14px;width:1370px;height:860px;background:#e4e3dd;color:#161616;transform:rotate(-1.6deg);padding:26px 70px 0;box-sizing:border-box}
.np .m{font:400 66px/1 "Pirata One",serif;text-align:center;border-bottom:5px solid #161616;padding-bottom:12px;margin:0}
.np .h{font:400 212px/.88 "League Gothic",sans-serif;margin:30px 0 0;width:680px;text-transform:uppercase}
.np .ph{position:absolute;right:70px;top:134px;width:510px;height:600px;overflow:hidden;background:#fff}
.np .ph img{width:100%;height:100%;object-fit:cover;filter:grayscale(1) contrast(1.5) brightness(1.08)}
.np .ph i{position:absolute;inset:0;background:radial-gradient(circle,#000 0 1.5px,transparent 1.9px) 0 0/6px 6px;mix-blend-mode:overlay;opacity:.7}`,
    html: (p) => `<div class="np"><div class="s"><p class="m">The Daily Subscriber</p><h1 class="h" data-fit="680,900">local<br>person<br>subscribes</h1><div class="ph"><img src="${p.avatar}" alt=""><i></i></div></div></div>`,
  },
  employee: {
    title: "Employee of the minute",
    css: `.em{position:relative;width:1280px;height:720px;overflow:hidden;background:#d9d3c3}
.em .b{position:absolute;left:40px;top:30px;width:1200px;height:660px;border-radius:14px;background:#6b3a1c repeating-linear-gradient(91deg,rgba(35,14,3,.22) 0 3px,transparent 3px 19px,rgba(255,190,120,.08) 19px 24px,transparent 24px 41px);border:16px solid #4a2510;box-sizing:border-box}
.em .p{position:absolute;left:92px;top:82px;width:520px;height:520px;object-fit:cover;border:14px solid #d6a83f}
.em .n{position:absolute;left:92px;top:586px;width:548px;height:74px;background:#e2b84e;color:#2c1806;font:700 48px/74px "Libre Caslon Text","Noto Sans JP",serif;text-align:center;white-space:nowrap;overflow:hidden}
.em h1{position:absolute;left:676px;top:74px;margin:0;color:#f3cf6b;font:700 88px/1.12 "Libre Caslon Text",serif;letter-spacing:-.02em}
.em .g{position:absolute;left:680px;top:400px;width:510px;display:grid;grid-template-columns:1fr 1fr;gap:14px}
.em .g div{height:72px;background:#c99a35;color:#2c1806;font:400 27px/72px "Libre Caslon Text","Noto Sans JP",serif;text-align:center;overflow:hidden;white-space:nowrap}`,
    html: (p) => `<div class="em"><div class="b"></div><img class="p" src="${p.avatar}" alt=""><div class="n"><span data-fit="520,74">${p.name}</span></div><h1>employee<br>of the<br>minute</h1><div class="g">${Array.from({ length: 6 }, (_, i) => `<div><span data-fit="235,72">${p.before?.[i]?.name ?? ""}</span></div>`).join("")}</div></div>`,
  },
  hired: {
    title: "Hired",
    css: `.hi{position:relative;width:1280px;height:720px;overflow:hidden;background:#2f6b57}
.hi .s{position:absolute;left:150px;top:-60px;width:1010px;height:960px;background:#fff;color:#1a1a1a;transform:rotate(3deg);padding:104px 70px;box-sizing:border-box;font:400 34px/1.35 "Tinos","Noto Sans JP",serif}
.hi .s h1{font-size:92px;line-height:1.05;font-weight:700;margin:0 0 20px;width:450px;overflow-wrap:break-word}
.hi .s h2{font-size:36px;margin:24px 0 2px;border-bottom:3px solid #1a1a1a;width:430px}.hi .s p{margin:6px 0;width:430px}
.hi .p{position:absolute;right:60px;top:96px;width:420px;height:420px;object-fit:cover;border:8px solid #fff;outline:2px solid #ccc}
.hi .k{position:absolute;right:226px;top:52px}
.hi .st{position:absolute;left:236px;top:356px;color:#d3171c;border:18px solid #d3171c;border-radius:22px;padding:0 36px;font:400 226px/1.06 "Saira Stencil One",sans-serif;transform:rotate(-9deg);mix-blend-mode:multiply;letter-spacing:.01em}`,
    html: (p) => `<div class="hi"><div class="s"><h1 data-fit="450,200">${p.name}</h1><h2>Experience</h2><p>Subscribed. Nailed it.</p><img class="p" src="${p.avatar}" alt=""><svg class="k" width="60" height="130" viewBox="0 0 60 130" aria-hidden="true"><path d="M44 34v62c0 26-32 26-32 0V28c0-18 24-18 24 0v60c0 10-12 10-12 0V40" fill="none" stroke="#8b939b" stroke-width="7" stroke-linecap="round"></path></svg></div><div class="st">HIRED</div></div>`,
  },
  call: {
    title: "Incoming call",
    css: `.ca{position:relative;width:1280px;height:720px;overflow:hidden;background:#222;color:#fff;font-family:"Figtree","Noto Sans JP",sans-serif}
.ca .bg{position:absolute;left:-80px;top:-440px;width:1440px;height:1440px;object-fit:cover;filter:blur(46px) brightness(.5) saturate(1.2)}
.ca .f{position:absolute;left:56px;top:64px;width:590px;height:590px;border-radius:50%;object-fit:cover}
.ca .o{position:absolute;left:700px;top:56px;width:540px;height:378px;display:flex;flex-direction:column;justify-content:flex-end;gap:14px}
.ca .n{width:540px;font-size:138px;line-height:1;font-weight:700;letter-spacing:-.035em;margin:0;overflow-wrap:break-word}
.ca .w{font-size:62px;line-height:1.1;font-weight:700;margin:0}
.ca .r{position:absolute;top:470px;width:184px;height:184px;border-radius:50%;display:flex;align-items:center;justify-content:center}`,
    html: (p) => { const phone = (r) => `<svg width="104" height="104" viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(${r}deg)"><path fill="#fff" d="M6.6 10.8a15 15 0 006.6 6.6l2.2-2.2a1 1 0 011-.25 11.400 11.400 0 003.600.57 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.500a1 1 0 011 1 11.400 11.400 0 00.57 3.600 1 1 0 01-.25 1z"></path></svg>`;
      return `<div class="ca"><img class="bg" src="${p.avatar}" alt=""><img class="f" src="${p.avatar}" alt=""><div class="o"><h1 class="n" data-fit="540,280">${p.name}</h1><p class="w">is calling you</p></div><div class="r" style="left:704px;background:#eb3b2f">${phone(135)}</div><div class="r" style="left:968px;background:#2fbf4f">${phone(0)}</div></div>`; },
  },
  museum: {
    title: "In a museum",
    css: `.mu{position:relative;width:1280px;height:720px;overflow:hidden;background:#8c2f2a}
.mu .fl{position:absolute;left:0;top:610px;width:1280px;height:110px;background:#5b3a22}.mu .sk{position:absolute;left:0;top:588px;width:1280px;height:24px;background:#eadfc9}
.mu .fr{position:absolute;left:376px;top:22px;width:528px;height:528px;box-sizing:border-box;border:46px solid;border-color:#e9bd4f #b98222 #a06d18 #d7a437;background:#fff;box-shadow:0 18px 0 -2px rgba(40,8,6,.45)}
.mu .fr:after{content:"";position:absolute;inset:-14px;border:5px solid #7d5210}.mu .fr img{width:100%;height:100%;object-fit:cover;display:block}
.mu .pl{position:absolute;left:944px;top:290px;width:210px;height:104px;background:#f6f1e4;color:#1c1613;font:400 25px/1.25 "Libre Caslon Text","Noto Sans JP",serif;padding:14px 16px;box-sizing:border-box;overflow:hidden;white-space:nowrap}`,
    html: (p) => { const visitor = (x, s, coat, hair, t = "") => `<g transform="translate(${x} 0) scale(${s})"><path d="M-74 420c-6-150 4-196 74-206 70 10 80 56 74 206z" fill="${coat}"></path><path d="M-18 180h36v44h-36z" fill="#b87c55"></path><ellipse cx="0" cy="140" rx="46" ry="56" fill="${hair}"></ellipse>${t}</g>`;
      return `<div class="mu"><div class="sk"></div><div class="fl"></div><div class="fr"><img src="${p.avatar}" alt=""></div><div class="pl"><span data-fit="178,34">${p.name}</span><br>Priceless.</div><svg width="1280" height="720" viewBox="0 0 1280 720" style="position:absolute;left:0;top:0" aria-hidden="true"><g transform="translate(0 318)">${visitor(196, 1, "#24466b", "#1d120d")}${visitor(338, 1.08, "#d9d2c0", "#7b3f1c", '<path d="M-46 140c-6 60 4 96 10 116h72c6-20 16-56 10-116z" fill="#7b3f1c"></path>')}${visitor(1130, 1.12, "#1f2a26", "#c9a24a")}</g></svg></div>`; },
  },
  ticket: {
    title: "Now serving",
    css: `.ti{position:relative;width:1280px;height:720px;overflow:hidden;background:#f2f0ea}
.ti .m{position:absolute;left:36px;top:32px;width:1208px;height:656px;border-radius:34px;background:#c61f26;border-bottom:18px solid #8d1319;box-sizing:border-box}
.ti h1{position:absolute;left:690px;top:62px;margin:0;color:#fff;font:400 150px/.9 "League Gothic",sans-serif;letter-spacing:.005em;white-space:nowrap}
.ti .d{position:absolute;left:684px;top:228px;width:516px;height:310px;background:#160505;border-radius:14px;display:flex;justify-content:center;align-items:center;gap:6px;transform:none}
.ti .a{position:absolute;left:84px;top:78px;width:556px;height:556px;border-radius:26px;background:#160505;padding:16px;box-sizing:border-box}.ti .a img{width:100%;height:100%;object-fit:cover;border-radius:14px;display:block}
.ti .n{position:absolute;left:684px;top:558px;width:516px;height:84px;color:#fff;font:400 84px/84px "League Gothic","Noto Sans JP",sans-serif;white-space:nowrap}`,
    html: (p) => `<div class="ti"><div class="m"></div><div class="a"><img src="${p.avatar}" alt=""></div><h1>now serving</h1><div class="d">${led(p.number)}</div><div class="n"><span data-fit="516,84">${p.name}</span></div></div>`,
  },
};

// The proof picture each person can look up later.
// r = { name, title, number, views, from, thumb }
export const receipt = {
  css: `.re{width:1280px;background:#fff;color:#121212;font-family:"Figtree","Noto Sans JP",sans-serif;padding:44px;box-sizing:border-box}
.re img{display:block;width:1192px;height:670px}.re h1{font-size:50px;line-height:1.15;margin:30px 0 8px;letter-spacing:-.02em;overflow-wrap:anywhere}
.re p{margin:0;font-size:30px;line-height:1.45;color:#4d4d4d}.re .b{margin-top:26px;padding-top:22px;border-top:3px solid #121212;color:#121212}`,
  html: (r) => `<div class="re"><img src="${r.thumb}" alt=""><h1>${r.title}</h1><p>${r.views} views at the time</p><p class="b">You were number ${r.number} in line. This video was yours from ${r.from}.</p></div>`,
};
