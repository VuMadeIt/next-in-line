// One pass: find new subscribers, join them to the line, give the next person their turn.
import fs from "node:fs";
import { cleanName, isRude, makeTitle } from "./names.js";
import { signIn, youtube, records } from "./google.js";

const HOUR = 3600e3;
const pacificDay = (now) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(now); // when YouTube's allowance resets
const clock = (now) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", dateStyle: "medium", timeStyle: "short" }).format(now);

export const newState = () => ({ videoId: "", since: null, line: [], seen: [], turns: 0, current: null, day: "", today: 0, sweptOn: "", waitUntil: 0, lastTurn: 0, quotaDay: "", paused: false, removing: false, asked: {}, checks: 0, owed: [], files: null });

// Accepts a video id or any kind of YouTube link.
export function videoIdFrom(text) {
  const t = String(text ?? "").trim();
  const id = t.match(/(?:v=|youtu\.be\/|\/shorts\/|\/live\/|\/embed\/|\/video\/)([\w-]{11})/)?.[1] ?? t;
  if (!/^[\w-]{11}$/.test(id)) throw new Error("Put your video's id in config.json first. It's the 11 characters after v= in the link.");
  return id;
}

const outOfUnits = (e) => ["quotaExceeded", "dailyLimitExceeded"].includes(e.reason);
const slowDown = (e) => e.status === 429 || ["uploadRateLimitExceeded", "rateLimitExceeded", "userRateLimitExceeded"].includes(e.reason);
const badTitle = (e) => e.status === 400 && /title/i.test(`${e.reason} ${e.message}`);

// YouTube's list of new subscribers can be hours behind. So also ask about each person who commented: do they subscribe?
async function fromComments(yt, me, state, config, now, log) {
  let people;
  try { people = await yt.commenters(config.videoId); }
  catch (e) { log(`Couldn't read the comments (${e.message}).`); return []; }
  const seen = new Set(state.seen), found = [];
  let asks = 0;
  for (const p of people) {
    const before = state.asked[p.id];
    if (p.id === me || seen.has(p.id) || (before && (before.tries >= 6 || now < before.next))) continue;
    if (asks >= 15 || state.checks >= 600) break; // each question costs 1 of the day's units
    seen.add(p.id); asks++; state.checks++;
    let at;
    try { at = await yt.subscribed(p.id, me); }
    catch (e) { if (outOfUnits(e)) break; if (e.status !== 403 && e.status !== 404) { log(`Couldn't ask about a commenter (${e.message}).`); continue; } } // 403: their subscriptions are private
    if (at) { found.push({ ...p, at }); delete state.asked[p.id]; }
    else { const tries = (before?.tries ?? 0) + 1; state.asked[p.id] = { tries, next: now + [0.1, 0.5, 2, 8, 24, 0][tries - 1] * HOUR }; } // they might change the setting, so ask again later
  }
  if (asks) log(`Asked YouTube about ${asks} ${asks === 1 ? "person" : "people"} who commented. ${found.length} can join.`);
  return found;
}

// Everybody new goes to the back of the line, in the order they subscribed.
export async function joinTheLine(yt, state, config, now, log = () => {}, me = null) {
  const seen = new Set(state.seen);
  const first = !state.since;
  // Once a day look through the whole list, to catch people who only just made their subscriptions public.
  const sweep = state.sweptOn !== pacificDay(now);
  const found = [];
  let page, pages = 0;
  do {
    const { people, next } = await yt.subscribers(page);
    const fresh = people.filter((p) => !seen.has(p.id));
    found.push(...fresh);
    fresh.forEach((p) => seen.add(p.id));
    page = next;
    pages++;
    if (first || (!sweep && !fresh.length)) break;
    if (people.length && people.every((p) => p.at < state.since)) break;
  } while (page && pages < 20);

  if (me && !first) for (const p of await fromComments(yt, me, state, config, now, log)) if (!found.some((f) => f.id === p.id)) found.push(p);
  const allowed = (p) => { const name = cleanName(p.name); return name && !isRude(name, config.blockedWords ?? []); };
  let joining;
  if (first) { // first run: start with the newest person, don't queue your whole history
    joining = found.sort((a, b) => b.at - a.at).filter(allowed).slice(0, 1);
    state.since = joining[0]?.at ?? now - 24 * HOUR; // nobody yet: YouTube's list can lag, so don't miss whoever subscribed just before this
  } else joining = found.filter((p) => p.at >= state.since).sort((a, b) => a.at - b.at);

  let joined = 0;
  for (const p of joining) {
    state.seen.push(p.id);
    if (!allowed(p)) { log("Skipped someone because of their channel name."); continue; }
    state.line.push({ id: p.id, name: cleanName(p.name), avatar: p.avatar, at: p.at });
    joined++;
  }
  state.sweptOn = pacificDay(now);
  return joined;
}

export async function run({ env, config, state, studio, now = Date.now(), rightNow = false, log = console.log, fetchPicture = getPicture, save = () => {} }) {
  if (state.videoId && state.videoId !== config.videoId) { // a different video starts its own line
    log("New video, so the line starts fresh.");
    Object.assign(state, newState());
  }
  state.videoId = config.videoId;
  if (state.paused && !state.removing) return log("Paused.");
  const day = pacificDay(now);
  if (state.quotaDay === day) return log("YouTube's daily allowance is used up. The line carries on after midnight Pacific time.");
  if (state.day !== day) Object.assign(state, { day, today: 0, checks: 0 });

  // A turn costs about 50 of YouTube's 10,000 daily units, or 100 if the title changes too.
  const perDay = Math.min(config.perDay ?? 170, config.title.includes("{name}") ? 86 : 170);
  const each = (config.minutesEach ?? 8) * 60e3;
  let joined = 0;
  try {
    const yt = youtube(env, await signIn(env, env.YOUTUBE_REFRESH_TOKEN));
    if (state.removing) await cover(yt);
    state.me ??= (await yt.channel()).id;
    if (state.owed.length) await keepRecords(true); // last chance for a live picture before the next person takes over
    joined = await joinTheLine(yt, state, config, now, log, state.me);
    log(`${joined} joined. ${state.line.length} in line.`);

    if (state.paused) log("Paused.");
    else if (!state.line.length) log("Nobody is waiting.");
    else if (now < state.waitUntil) log("YouTube asked us to slow down with thumbnails. Trying again later.");
    else if (!rightNow && now - state.lastTurn < each - 20e3) log(`${state.current?.name ?? "Someone"} still has ${Math.ceil((each - now + state.lastTurn) / 60e3)} minutes.`);
    else if (state.today >= perDay) log("Used up today's turns. The line carries on tomorrow.");
    else for (let n = 0; n < 5 && state.line.length; n++) if (await giveTurn(yt, state.line[0])) break;
  } catch (e) {
    if (!outOfUnits(e)) throw e;
    state.quotaDay = day; // nobody loses their place
    log("YouTube's daily allowance is used up. The line carries on after midnight Pacific time.");
  }
  await keepRecords();

  // Someone was removed. First get their name and picture off the video, then let the line carry on.
  async function cover(yt) {
    const old = await yt.video(config.videoId);
    const title = config.title.includes("{name}") ? config.emptyTitle ?? "You could be my latest subscriber" : config.title;
    if (old.snippet.title !== title) { await yt.retitle(config.videoId, old.snippet, title); log("Took their name off the video."); }
    const { letterAvatar } = await import("./render.js");
    try {
      await yt.thumbnail(config.videoId, await (await studio()).thumbnail(config.design, { name: "", avatar: letterAvatar(""), number: 0 }));
    } catch (e) {
      if (!slowDown(e)) throw e;
      return log("YouTube won't take a new thumbnail yet, so their picture is still up. Trying again every run. To fix it now, change the thumbnail in YouTube Studio.");
    }
    state.removing = false;
    state.owed = []; // and don't file a picture of them either
    state.lastTurn = 0; // the next person doesn't have to wait
    save();
    log("Took their picture off the video.");
  }

  // True when this run is finished, false to try the next person right away.
  async function giveTurn(yt, person) {
    const number = state.turns + 1;
    const s = await studio();
    const thumb = await s.thumbnail(config.design, { ...person, avatar: await safePicture(person), number });
    const old = await yt.video(config.videoId);
    const title = makeTitle(config.title, person.name);
    try {
      await yt.thumbnail(config.videoId, thumb);
    } catch (e) {
      if (!slowDown(e)) throw e;
      state.waitUntil = now + 2 * HOUR; // they keep their place at the front
      log("YouTube says too many thumbnails lately. Waiting two hours.");
      return true;
    }
    try { if (old.snippet.title !== title) await yt.retitle(config.videoId, old.snippet, title); } // a title without {name} is only set once
    catch (e) {
      if (!badTitle(e)) throw e;
      state.line.shift(); // one odd name can't be allowed to hold up everyone behind it
      log("YouTube refused a title with that name in it. Moving on to the next person.");
      return false;
    }

    state.line.shift();
    state.turns = number;
    state.today++;
    state.lastTurn = now;
    state.current = { id: person.id, name: person.name };
    if (env.SHEET_REFRESH_TOKEN && state.owed.length < 20) state.owed.push({ number, name: person.name, title, from: clock(now), views: Number(old.statistics?.viewCount ?? 0), thumb: Buffer.from(thumb).toString("base64") });
    save(); // so a crash after this point can't give them a second turn
    log(`Turn ${number}: ${person.name}`);
    return true;
  }

  async function safePicture(person) {
    const { letterAvatar } = await import("./render.js");
    try {
      const picture = await fetchPicture(person.avatar);
      const { ok } = await (await studio()).looksSafe(picture);
      if (ok) return picture;
      log("Skipped a profile picture that didn't look safe. Used their initial instead.");
    } catch (e) { log(`Couldn't use a profile picture (${e.message}). Used their initial instead.`); }
    return letterAvatar(person.name);
  }

  // The sheet is a bonus. If Google Drive has a bad day, the video still updates and the records catch up next time.
  async function keepRecords(lastChance = false) {
    if (!env.SHEET_REFRESH_TOKEN || (!state.owed.length && !joined && !state.line.some((p) => !p.card))) return;
    try {
      const r = records(env, await signIn(env, env.SHEET_REFRESH_TOKEN));
      state.files ??= await r.create();
      for (const t of state.owed.slice(0, 3)) {
        const s = await studio(), up = t.number === state.turns && state.current;
        // While they're still up, get a picture of the real thing. If YouTube still shows the old one, try again next run.
        const live = !t.picture && up && s.live ? await s.live(config.videoId, Buffer.from(t.thumb, "base64")).catch(() => null) : null;
        if (!live && !t.picture && up && s.live && !lastChance) { log("YouTube hasn't swapped the thumbnail everywhere yet. Their live picture comes next time."); break; }
        t.picture ??= await r.savePicture(state.files.folder, `${String(t.number).padStart(5, "0")}.jpg`,
          await s.receipt({ ...t, live: !!live, thumb: `data:image/jpeg;base64,${live ? Buffer.from(live).toString("base64") : t.thumb}`, views: t.views.toLocaleString("en-CA") }));
        await r.addTurn(state.files.sheet, t);
        state.owed.shift();
      }
      // Everyone waiting gets their picture early, so they can share it long before their turn. As many as fit in two minutes.
      const start = Date.now();
      for (const [i, p] of state.line.entries()) {
        if (p.card) continue;
        if (Date.now() - start > (config.pictureSeconds ?? 120) * 1000) break;
        const s = await studio(), number = state.turns + i + 1;
        const thumb = await s.thumbnail(config.design, { ...p, avatar: await safePicture(p), number });
        p.card = await r.savePicture(state.files.folder, `early-${String(number).padStart(5, "0")}.jpg`,
          await s.receipt({ number, name: p.name, title: makeTitle(config.title, p.name), thumb: `data:image/jpeg;base64,${Buffer.from(thumb).toString("base64")}` }));
      }
      const when = (place) => { // a guess, rounded down so nobody who shows up on time has already missed it
        const gap = Math.max(each, 24 * HOUR / perDay), at = Math.floor((Math.max(state.lastTurn, now - each) + (place + 1) * gap) / 60e3) * 60e3;
        const show = (o) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", ...o }).format(at);
        return at - now < 36 * HOUR ? `around ${show({ weekday: "short", hour: "numeric", minute: "2-digit" })}` : `around ${show({ month: "short", day: "numeric" })}`;
      };
      await r.showLine(state.files.sheet, state.line, when);
      log(`Sheet: https://docs.google.com/spreadsheets/d/${state.files.sheet}`);
    } catch (e) { log(`Records will catch up next time (${e.message}).`); }
  }
}

async function getPicture(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || !type.startsWith("image/")) throw new Error(`picture ${res.status}`);
  return `data:${type.split(";")[0]};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
}

// Looks at the real channel and video without changing anything.
export async function check({ env, config, studio, log = console.log, fetchPicture = getPicture }) {
  let yt, me, first;
  const steps = {
    "YouTube sign-in works": async () => { yt = youtube(env, await signIn(env, env.YOUTUBE_REFRESH_TOKEN)); me = await yt.channel(); return `signed in as "${me.name}"`; },
    "Found your video": async () => {
      if (!config.videoId) throw new Error("No video in config.json yet.");
      const v = await yt.video(config.videoId);
      if (v.snippet.channelId !== me.id) throw new Error(`"${v.snippet.title}" belongs to "${v.snippet.channelTitle}", but you signed in as "${me.name}". Run npm run connect and pick the other channel.`);
      return `"${v.snippet.title}", ${v.statistics?.viewCount ?? 0} views`;
    },
    "Channel can use custom thumbnails": async () => { if (!me.verified) throw new Error("Your channel doesn't look phone verified. Do that at youtube.com/verify, then check again."); },
    "Title fits": async () => { if (!config.title?.trim() || config.title.length > 100) throw new Error("The title in config.json has to be 1 to 100 characters."); return makeTitle(config.title, "someone"); },
    "Can see subscribers": async () => {
      const recent = await yt.subscribers(), all = await yt.subscribers(undefined, "mySubscribers");
      const day = (p) => new Date(p.at).toISOString().slice(0, 16).replace("T", " ");
      log(`      recent list: ${recent.people.length} shown, newest ${recent.people[0] ? day(recent.people[0]) : "none"}. full list: ${all.people.length} shown of ${all.total ?? "?"}, newest ${all.people.length ? day(all.people.toSorted((a, b) => b.at - a.at)[0]) : "none"}`);
      first = recent.people[0]; if (!first) throw new Error("YouTube shows nobody with public subscriptions yet. Ask a friend to subscribe with theirs public."); return `newest is ${cleanName(first.name)}`; },
    ...(config.friend && { "Can see your friend": async () => {
      const at = await yt.subscribed(config.friend, me.id);
      if (!at) throw new Error("YouTube says that channel isn't subscribed to yours.");
      return `subscribed ${new Date(at).toISOString().slice(0, 16).replace("T", " ")}`;
    } }),
    "Can draw their thumbnail": async () => {
      const s = await studio();
      let note = "picture passed the safety check", avatar;
      try { avatar = await fetchPicture(first?.avatar); if (!(await s.looksSafe(avatar)).ok) note = "picture failed the safety check, so it would use their initial"; }
      catch (e) { note = `couldn't use their picture (${e.message}), so it would use their initial`; avatar = (await import("./render.js")).letterAvatar("A"); }
      await s.thumbnail(config.design, { name: "", avatar, number: 1 });
      return note;
    },
    "Sheet sign-in works": async () => { await signIn(env, env.SHEET_REFRESH_TOKEN); },
  };
  let good = true;
  for (const [name, step] of Object.entries(steps)) {
    try { const note = await step(); log(`OK    ${name}${note ? `: ${note}` : ""}`); }
    catch (e) { good = false; log(`FAIL  ${name}: ${e.message}`); if (!me) break; }
  }
  log(good ? "Ready. Nothing was changed." : "Not ready yet. Nothing was changed.");
  return good;
}

// Buttons you can press from the GitHub app: Actions, Next in line, Run workflow.
export function press(button, state) {
  if (button === "pause") state.paused = true;
  if (button === "resume") state.paused = false;
  if (button === "remove-current" && state.current) { state.removing = true; state.current = null; } // they never come back, because they're already in seen
}

if (process.argv[1]?.endsWith("run.js")) {
  const config = JSON.parse(fs.readFileSync("config.json"));
  let open;
  const studio = async () => (open ??= await (await import("./render.js")).openStudio());
  if (process.env.BUTTON === "check") {
    try { config.videoId = videoIdFrom(config.videoId); } catch { config.videoId = ""; } // check says so itself
    const good = await check({ env: process.env, config, studio });
    await open?.close();
    process.exit(good ? 0 : 1);
  }
  config.videoId = videoIdFrom(config.videoId);
  const state = { ...newState(), ...(fs.existsSync("state.json") && JSON.parse(fs.readFileSync("state.json"))) };
  const save = () => { fs.writeFileSync("state.json.new", JSON.stringify(state, null, 1) + "\n"); fs.renameSync("state.json.new", "state.json"); };
  press(process.env.BUTTON, state);
  try { await run({ env: process.env, config, state, studio, save, rightNow: process.env.BUTTON === "run" }); }
  catch (e) { console.error(`Stopped: ${e.message}`); process.exitCode = 1; }
  finally { save(); await open?.close().catch(() => {}); }
}
