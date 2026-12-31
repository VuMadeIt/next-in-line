// One pass: find new subscribers, join them to the line, give the next person their turn.
import fs from "node:fs";
import { cleanName, isRude, makeTitle } from "./names.js";
import { signIn, youtube, records } from "./google.js";

const HOUR = 3600e3;
const pacificDay = (now) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(now); // when YouTube's allowance resets
const clock = (now) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", dateStyle: "medium", timeStyle: "short" }).format(now);

export const newState = () => ({ since: null, line: [], seen: [], blocked: [], turns: 0, current: null, before: [], day: "", today: 0, sweptOn: "", waitUntil: 0, paused: false, owed: [], files: null });

// Everybody new goes to the back of the line, in the order they subscribed.
export async function joinTheLine(yt, state, config, now) {
  const seen = new Set(state.seen);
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
    if (!sweep && pages >= 2 && !fresh.length) break;
    if (state.since && people.length && people.every((p) => p.at < state.since)) break;
  } while (page && pages < 20 && state.since);

  if (!state.since) { // first run: start with the newest person, don't queue your whole history
    state.since = now;
    found.sort((a, b) => b.at - a.at).splice(1);
  }
  const start = state.turns || state.line.length || state.current ? state.since : 0;
  const joining = found.filter((p) => p.at >= start).sort((a, b) => a.at - b.at);
  for (const p of joining) {
    const name = cleanName(p.name);
    state.seen.push(p.id);
    if (name && !isRude(name, config.blockedWords)) state.line.push({ id: p.id, name, avatar: p.avatar, at: p.at });
  }
  state.sweptOn = pacificDay(now);
  return joining.length;
}

export async function run({ env, config, state, studio, now = Date.now(), log = console.log, fetchPicture = getPicture }) {
  if (state.paused) return log("Paused.");
  const yt = youtube(env, await signIn(env, env.YOUTUBE_REFRESH_TOKEN));

  const joined = await joinTheLine(yt, state, config, now);
  log(`${joined} joined. ${state.line.length} in line.`);

  const day = pacificDay(now);
  if (state.day !== day) Object.assign(state, { day, today: 0 });

  const next = state.line[0];
  if (next && now < state.waitUntil) log("YouTube asked us to slow down with thumbnails. Trying again later.");
  else if (next && state.today >= config.perDay) log("Used up today's allowance. The line carries on tomorrow.");
  else if (next) await giveTurn(next);

  await keepRecords();

  async function giveTurn(person) {
    const number = state.turns + 1;
    const s = await studio();
    const picture = await safePicture(person);
    const thumb = await s.thumbnail(config.design, { ...person, avatar: picture, number, before: state.before }, config);
    const old = await yt.video(config.videoId);
    const title = makeTitle(config.title, person.name);
    try {
      await yt.thumbnail(config.videoId, thumb);
    } catch (e) {
      if (e.status !== 429) throw e;
      state.waitUntil = now + 2 * HOUR; // they keep their place at the front
      return log("YouTube says too many thumbnails lately. Waiting two hours.");
    }
    await yt.retitle(config.videoId, old.snippet, title);

    state.line.shift();
    state.turns = number;
    state.today++;
    if (state.current) state.before = [{ name: state.current.name }, ...state.before].slice(0, 6);
    state.current = { id: person.id, name: person.name };
    if (env.SHEET_REFRESH_TOKEN && state.owed.length < 20) state.owed.push({ number, name: person.name, title, from: clock(now), views: Number(old.statistics?.viewCount ?? 0), thumb: Buffer.from(thumb).toString("base64") });
    log(`Turn ${number}: ${title}`);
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
  async function keepRecords() {
    if (!env.SHEET_REFRESH_TOKEN || (!state.owed.length && !joined)) return;
    try {
      const r = records(env, await signIn(env, env.SHEET_REFRESH_TOKEN));
      state.files ??= await r.create();
      for (const t of state.owed.slice(0, 3)) {
        t.picture ??= await r.savePicture(state.files.folder, `${String(t.number).padStart(5, "0")}.jpg`,
          await (await studio()).receipt({ ...t, thumb: `data:image/jpeg;base64,${t.thumb}`, views: t.views.toLocaleString("en-CA") }));
        await r.addTurn(state.files.sheet, t);
        state.owed.shift();
      }
      await r.showLine(state.files.sheet, state.line);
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

// Buttons you can press from the GitHub app: Actions, Next in line, Run workflow.
export function press(button, state) {
  if (button === "pause") state.paused = true;
  if (button === "resume") state.paused = false;
  if (button === "remove-current" && state.current) { // on to the next person, and they never come back
    state.blocked.push(state.current.id);
    state.current = null;
    if (!state.line.length) return "Removed, but nobody else is in line. Change the title and thumbnail by hand in YouTube Studio.";
  }
}

if (process.argv[1]?.endsWith("run.js")) {
  const config = JSON.parse(fs.readFileSync("config.json"));
  const state = { ...newState(), ...(fs.existsSync("state.json") && JSON.parse(fs.readFileSync("state.json"))) };
  if (!config.videoId) throw new Error("Put your video's id in config.json first.");
  if (config.photo) config.photo = `data:image/jpeg;base64,${fs.readFileSync(config.photo).toString("base64")}`;
  const note = press(process.env.BUTTON, state);
  if (note) console.log(note);
  let open;
  const studio = async () => (open ??= await (await import("./render.js")).openStudio());
  try { await run({ env: process.env, config, state, studio }); }
  finally {
    await open?.close();
    fs.writeFileSync("state.json", JSON.stringify(state, null, 1) + "\n");
  }
}
