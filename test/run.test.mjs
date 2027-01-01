import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { run, check, newState, press, videoIdFrom } from "../src/run.js";
import { cleanName, isRude, makeTitle } from "../src/names.js";
import { openStudio, dataUrl, letterAvatar } from "../src/render.js";
import { fakeGoogle } from "./fake-google.mjs";

const MIN = 60e3, NOON = Date.parse("2026-12-28T20:00:00Z");
let g, state, config, safe, log;
const fakeStudio = { thumbnail: async (d, p) => Buffer.from(`${p.number}:${p.name}:${p.avatar.slice(0, 14)}`), receipt: async (r) => Buffer.from("receipt " + r.name), looksSafe: async () => ({ ok: safe }) };
const go = (now, more = {}) => run({ env: g.env, config, state, studio: async () => fakeStudio, now, log: (m) => log.push(m), fetchPicture: async (u) => "data:image/jpeg;base64,AAAA", ...more });
const title = () => g.video.snippet.title;
beforeEach(async () => { g = await fakeGoogle(); state = newState(); safe = true; log = []; config = { videoId: "VID", title: "{name} is my latest subscriber", design: "latest", emptyTitle: "You could be my latest subscriber", blockedWords: ["poop"], perDay: 90 }; });
afterEach(() => g.stop());

test("first run starts with the newest person, not your whole history", async () => {
  for (let i = 0; i < 120; i++) g.subscribe("old" + i, NOON - (200 - i) * MIN);
  await go(NOON); assert.equal(title(), "old119 is my latest subscriber"); assert.equal(state.line.length, 0);
  await go(NOON + 30 * MIN); assert.equal(state.turns, 1);
});
test("a rush of people all get a turn, in order, once each", async () => {
  g.subscribe("first", NOON - MIN); await go(NOON);
  for (let i = 0; i < 130; i++) g.subscribe("p" + i, NOON + MIN + i * 100);
  const got = [];
  for (let r = 1; state.turns < 131; r++) { const before = state.turns; await go(NOON + r * 30 * MIN); g.units = 0; if (state.turns > before) got.push(title().split(" ")[0]); assert.ok(r < 200); }
  assert.deepEqual(got, Array.from({ length: 130 }, (_, i) => "p" + i));
});
test("going public after subscribing still gets you in line", async () => {
  g.subscribe("first", NOON - MIN); await go(NOON);
  g.subscribe("shy", NOON + MIN, "UCshy", false); g.subscribe("b", NOON + 2 * MIN); await go(NOON + 30 * MIN); assert.equal(title(), "b is my latest subscriber");
  g.subs.find((s) => s.id === "UCshy").isPublic = true; await go(NOON + 60 * MIN); assert.equal(title(), "shy is my latest subscriber");
});
test("resubscribing doesn't get you a second turn", async () => {
  g.subscribe("a", NOON - MIN); await go(NOON); g.subscribe("a", NOON + MIN); await go(NOON + 30 * MIN); assert.equal(state.turns, 1);
});
test("tags, category and description survive", async () => {
  g.subscribe("a", NOON - MIN); await go(NOON); const s = g.video.snippet; assert.deepEqual([s.tags, s.categoryId, s.description, s.defaultLanguage], [["jobs"], "22", "hello", "en"]);
});
test("too many thumbnails: nobody loses their place", async () => {
  g.subscribe("a", NOON - MIN); await go(NOON); g.thumbLimit = 1; g.subscribe("b", NOON + MIN);
  await go(NOON + 30 * MIN); assert.equal(title(), "a is my latest subscriber"); assert.equal(state.line[0].name, "b");
  g.thumbLimit = 99; await go(NOON + 60 * MIN); assert.equal(title(), "a is my latest subscriber"); await go(NOON + 180 * MIN); assert.equal(title(), "b is my latest subscriber");
});
test("unsafe picture becomes an initial, rude names and adverts are skipped", async () => {
  g.subscribe("a", NOON - MIN); safe = false; await go(NOON); assert.match(g.thumbs[0].toString(), /data:image\/svg/);
  g.subscribe("P00P", NOON + MIN); g.subscribe("buy.com", NOON + MIN); await go(NOON + 30 * MIN); assert.equal(state.turns, 1); assert.equal(state.line.length, 0);
});
test("the sheet gets a row, a picture and the line, and names can't be formulas", async () => {
  g.subscribe("=1+1", NOON - MIN); await go(NOON);
  assert.equal(g.turns[0][1], "=1+1"); assert.equal(g.turns[0][3], 1234567); assert.match(g.turns[0][4], /HYPERLINK\("https:\/\/drive/); assert.deepEqual(g.shared, ["SHEET", "FOLDER"]);
  g.subscribe("b", NOON + MIN); g.subscribe("c", NOON + 2 * MIN); await go(NOON + 30 * MIN); assert.equal(g.line[0][3], "Your picture"); assert.deepEqual(g.line[1].slice(0, 2), [1, "c"]); assert.match(g.line[1][2], /^around Mon.* 3:46/); assert.match(g.line[1][3], /HYPERLINK/);
});
test("Drive being down doesn't stop the video, and records catch up", async () => {
  g.driveDown = true; g.subscribe("a", NOON - MIN); await go(NOON); assert.equal(title(), "a is my latest subscriber"); assert.equal(g.turns.length, 0);
  g.driveDown = false; await go(NOON + 30 * MIN); assert.equal(g.turns.length, 1);
});
test("remove-current takes the name and picture down, then moves on", async () => {
  g.subscribe("bad", NOON - MIN); await go(NOON); g.subscribe("c", NOON + 2 * MIN);
  press("remove-current", state); await go(NOON + 3 * MIN); assert.equal(title(), "c is my latest subscriber"); assert.ok(!state.line.some((p) => p.name === "bad"));
});
test("remove-current works with nobody waiting, while paused, and with today's turns used up", async () => {
  for (const setup of [() => {}, () => press("pause", state), () => { config.perDay = 1; }]) {
    state = newState(); g.subs = []; g.subscribe("bad", NOON - MIN); await go(NOON); assert.equal(title(), "bad is my latest subscriber");
    setup(); press("remove-current", state); await go(NOON + MIN); assert.equal(title(), "You could be my latest subscriber"); assert.equal(state.removing, false);
  }
});
test("remove-current while thumbnails are blocked: name goes now, picture goes as soon as YouTube allows", async () => {
  g.subscribe("bad", NOON - MIN); await go(NOON); g.thumbLimit = 1; press("remove-current", state); await go(NOON + MIN);
  assert.equal(title(), "You could be my latest subscriber"); assert.equal(state.removing, true);
  g.thumbLimit = 9; await go(NOON + 15 * MIN); assert.equal(state.removing, false); assert.equal(g.thumbs.length, 2);
});
test("a viral day at the public repo speed stays inside YouTube's 10,000", async () => {
  const start = Date.parse("2026-12-28T08:00:00Z"); g.subscribe("first", start - MIN);
  for (let m = 0; m < 1440; m += 15) { for (let i = 0; i < 40; i++) g.subscribe(`v${m}-${i}`, start + m * MIN - i * 1000); await go(start + m * MIN); }
  console.log(`      ${state.today} turns, ${g.units.toLocaleString("en")} of 10,000 units, ${state.line.length} still in line`);
  assert.equal(state.today, 86); assert.ok(g.units <= 10000);
});
test("first subscriber has a rude name: the next one starts, and old subscribers never flood in", async () => {
  for (let i = 0; i < 60; i++) g.subscribe("old" + i, NOON - (200 - i) * MIN); g.subscribe("poop", NOON - MIN);
  await go(NOON); assert.equal(title(), "old59 is my latest subscriber"); await go(NOON + 15 * MIN); await go(NOON + 30 * MIN); assert.equal(state.turns, 1); assert.equal(state.line.length, 0);
});
test("starting with zero public subscribers, then someone shows up late in YouTube's list", async () => {
  await go(NOON); assert.equal(title(), "old"); g.subscribe("late", NOON - 5 * MIN); await go(NOON + 15 * MIN); assert.equal(title(), "late is my latest subscriber");
});
test("one name YouTube refuses can't block everyone behind it", async () => {
  g.subscribe("a", NOON - MIN); await go(NOON); g.subscribe("cursed", NOON + MIN); g.subscribe("b", NOON + 2 * MIN);
  g.break = [{ on: "PUT /yt/videos", code: 400, reason: "invalidTitle", when: (raw) => raw.includes("cursed") }];
  await go(NOON + 15 * MIN); assert.equal(title(), "b is my latest subscriber"); assert.equal(state.turns, 2);
});
test("Google hiccups: 503s, web-page errors and dropped connections are retried", async () => {
  g.subscribe("a", NOON - MIN);
  g.break = [{ on: "GET /yt/subscriptions", code: 503, html: true, times: 1 }, { on: "PUT /yt/videos", code: 500, reason: "backendError", times: 1 }, { on: "POST /yt/thumbnails/set", drop: true, times: 1 }, { on: "POST /token", drop: true, times: 1 }];
  await go(NOON); assert.equal(title(), "a is my latest subscriber"); assert.equal(state.turns, 1);
});
test("title update fails after the thumbnail went up: they keep their place", async () => {
  g.subscribe("a", NOON - MIN); g.break = [{ on: "PUT /yt/videos", code: 403, reason: "forbidden", times: 1 }];
  await assert.rejects(go(NOON), /403/); assert.equal(state.line[0].name, "a"); assert.equal(state.turns, 0);
  await go(NOON + 15 * MIN); assert.equal(title(), "a is my latest subscriber"); assert.equal(state.turns, 1);
});
test("out of units: stops asking until the next day, nobody loses their place", async () => {
  g.subscribe("a", NOON - MIN); await go(NOON); g.subscribe("b", NOON + MIN); g.units = 9999;
  await go(NOON + 15 * MIN); assert.equal(title(), "a is my latest subscriber"); assert.equal(state.line[0].name, "b");
  const n = g.calls.length; await go(NOON + 30 * MIN); assert.equal(g.calls.length, n);
  g.units = 0; await go(NOON + 24 * 60 * MIN); assert.equal(title(), "b is my latest subscriber");
});
test("expired sign-in says what to do", async () => {
  g.break = [{ on: "POST /token", code: 400, body: { error: "invalid_grant" } }]; await assert.rejects(go(NOON), /npm run connect/);
});
test("switching from the test video to the real one starts a fresh line", async () => {
  g.subscribe("friend", NOON - MIN); await go(NOON); config.videoId = "VID2"; g.subscribe("real", NOON + MIN); await go(NOON + 15 * MIN);
  assert.equal(title(), "real is my latest subscriber"); assert.equal(state.turns, 1);
});
test("saved right after the turn, so a crash can't repeat it", async () => {
  let saved; g.subscribe("a", NOON - MIN); await go(NOON, { save: () => { saved = structuredClone(state); } }); assert.equal(saved.turns, 1); assert.equal(saved.line.length, 0);
});
test("broken or missing profile picture still gets a turn", async () => {
  g.subscribe("a", NOON - MIN); await go(NOON, { fetchPicture: async () => { throw new Error("picture 404"); } }); assert.equal(state.turns, 1); assert.match(g.thumbs[0].toString(), /svg/);
});
test("a huge day (2,000 new people an hour) degrades quietly instead of crashing", async () => {
  const start = Date.parse("2026-12-28T08:00:00Z"); g.subscribe("first", start - MIN);
  for (let m = 0; m < 1440; m += 15) { for (let i = 0; i < 500; i++) g.subs.push({ name: `h${m}-${i}`, id: `UCh${m}-${i}`, at: start + m * MIN - i * 100, isPublic: true }); await go(start + m * MIN); }
  console.log(`      ${state.today} turns, ${g.units} units, ${state.line.length} waiting`); assert.ok(state.today >= 60); assert.ok(g.units <= 10000);
});
test("check: finds every kind of problem and never changes anything", async () => {
  const pre = JSON.stringify(g.video.snippet), look = async () => { log = []; return check({ env: g.env, config, studio: async () => fakeStudio, log: (m) => log.push(m), fetchPicture: async () => "x" }); };
  assert.equal(await look(), false); assert.match(log.join("\n"), /FAIL {2}Can see subscribers/);
  g.subscribe("a", NOON); assert.equal(await look(), true);
  g.video.snippet.channelId = "SOMEONE"; assert.equal(await look(), false); assert.match(log.join("\n"), /belongs to/); g.video.snippet.channelId = "ME";
  g.channel.status.longUploadsStatus = "eligible"; assert.equal(await look(), false); assert.match(log.join("\n"), /phone verified/); g.channel.status.longUploadsStatus = "allowed";
  config.videoId = ""; assert.equal(await look(), false); assert.match(log.join("\n"), /No video in config/); assert.match(log.join("\n"), /OK {4}Can see subscribers/);
  assert.equal(JSON.stringify(g.video.snippet), pre); assert.equal(g.thumbs.length, 0); assert.ok(!g.calls.some((c) => c.startsWith("PUT")));
});
test("video links and ids both work, junk doesn't", () => {
  for (const l of ["dQw4w9WgXcQ", " https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3 ", "https://youtu.be/dQw4w9WgXcQ?si=x", "https://youtube.com/shorts/dQw4w9WgXcQ", "https://studio.youtube.com/video/dQw4w9WgXcQ/edit"]) assert.equal(videoIdFrom(l), "dQw4w9WgXcQ");
  for (const l of ["", undefined, "hello"]) assert.throws(() => videoIdFrom(l), /config.json/);
});
test("name filter: catches swears, leaves real names alone", () => {
  for (const n of ["F U C K", "sh1thead", "f\u00fcck", "t.me/x", "buy.com"]) assert.ok(isRude(cleanName(n), []), n);
  for (const n of ["Dickson Lee", "Scunthorpe FC", "Nazir", "Fukuda", "Bich Ngoc", "Phuc Nguyen", "Pakistan Cricket", "Cassie", "big tuna", "J. K. Lee"]) assert.ok(!isRude(cleanName(n), []), n);
});
test("a title without {name} is set once, and every turn still changes the thumbnail", async () => {
  config.title = "This thumbnail changes"; g.subscribe("a", NOON - MIN); await go(NOON); assert.equal(title(), "This thumbnail changes");
  for (const [i, n] of ["b", "c"].entries()) { g.subscribe(n, NOON + (i * 15 + 1) * MIN); await go(NOON + (i + 1) * 15 * MIN); }
  assert.equal(g.thumbs.length, 3); assert.equal(g.calls.filter((c) => c === "PUT /yt/videos").length, 1);
  press("remove-current", state); await go(NOON + 60 * MIN); assert.equal(title(), "This thumbnail changes"); assert.equal(g.thumbs.length, 4);
});
test("everyone waiting gets a picture right away, once, and slow days carry over to the next run", async () => {
  g.subscribe("first", NOON - MIN); await go(NOON); for (let i = 0; i < 30; i++) g.subscribe("q" + i, NOON + MIN + i);
  config.pictureSeconds = 0; await go(NOON + 15 * MIN); const some = state.line.filter((p) => p.card).length; assert.ok(some < 29); assert.equal(g.line.at(-1)[3], "being made");
  config.pictureSeconds = 60; await go(NOON + 30 * MIN); assert.ok(state.line.every((p) => p.card)); const n = g.pictures.length;
  await go(NOON + 45 * MIN); assert.equal(g.pictures.length, n + 1); // only the new turn's own picture
});
test("everyone gets their full 8 minutes, unless you press the button", async () => {
  g.subscribe("a", NOON - MIN); await go(NOON); g.subscribe("b", NOON + MIN); config.title = "fixed";
  await go(NOON + 5 * MIN); assert.equal(state.turns, 1); assert.match(log.join(), /a still has 3 minutes/);
  await go(NOON + 8 * MIN); assert.equal(state.turns, 2); g.subscribe("c", NOON + 9 * MIN); await go(NOON + 10 * MIN, { rightNow: true }); assert.equal(state.turns, 3);
});
test("a full day at 8 minutes each fits inside YouTube's 10,000", async () => {
  const start = Date.parse("2026-12-28T08:00:00Z"); config.title = "fixed"; config.perDay = 170; g.subscribe("first", start - MIN);
  for (let m = 0; m < 1440; m += 8) { for (let i = 0; i < 5; i++) { g.subscribe(`d${m}-${i}`, start + m * MIN - i * 1000); g.comments.unshift(`UCd${m}-${i}`, `UCnobody${m}-${i}`); } g.comments.length = Math.min(g.comments.length, 100); await go(start + m * MIN); }
  console.log(`      ${state.today} turns, ${g.units} units, ${state.line.length} waiting`); assert.equal(state.today, 170); assert.ok(g.units < 10000);
});
test("YouTube's list is hours behind: a comment gets you in right away", async () => {
  g.subscribe("first", NOON - MIN); await go(NOON); g.subscribe("ann", NOON + MIN); g.hidden.push("UCann"); g.comments = ["UCann", "UCstranger", "ME"];
  await go(NOON + 15 * MIN); assert.equal(title(), "@ann is my latest subscriber"); assert.equal(state.line.length, 0);
  g.hidden = []; await go(NOON + 30 * MIN); assert.equal(state.turns, 2); // the list catching up later doesn't give a second turn
});
test("commented while private, then changed the setting: asked again and let in", async () => {
  g.subscribe("first", NOON - MIN); await go(NOON); g.subscribe("shy", NOON + MIN, "UCshy", false); g.hidden.push("UCshy"); g.comments = ["UCshy"];
  await go(NOON + 15 * MIN); assert.equal(state.turns, 1); g.subs.find((s) => s.id === "UCshy").isPublic = true; await go(NOON + 30 * MIN); assert.equal(title(), "@shy is my latest subscriber");
});
test("comments turned off doesn't stop anything", async () => {
  g.break = [{ on: "GET /yt/commentThreads", code: 403, reason: "commentsDisabled" }]; g.subscribe("a", NOON - MIN); await go(NOON); g.subscribe("b", NOON + MIN); await go(NOON + 15 * MIN); assert.equal(state.turns, 2);
});
test("the saved picture is a live one from YouTube, now or next run, and never holds up the line", async () => {
  let seen = []; const studio = (live) => async () => ({ ...fakeStudio, live, receipt: async (r) => { seen.push([r.name, r.live, Buffer.from(r.thumb.split(",")[1], "base64").toString().slice(0, 4)]); return Buffer.from("r"); } });
  const yes = async () => Buffer.from("LIVE"), no = async () => null, broken = async () => { throw new Error("x"); };
  g.subscribe("a", NOON - MIN); await go(NOON, { studio: studio(yes) }); assert.deepEqual(seen.filter((s) => s[1] !== false || s[0] === "a"), [["a", true, "LIVE"]]); assert.equal(g.turns.length, 1);
  seen = []; g.subscribe("b", NOON + MIN); await go(NOON + 15 * MIN, { studio: studio(no) }); assert.equal(state.turns, 2); assert.equal(state.owed.length, 1);
  await go(NOON + 20 * MIN, { studio: studio(yes) }); assert.deepEqual(seen.filter((s) => s[1]), [["b", true, "LIVE"]]); assert.equal(g.turns.length, 2);
  seen = []; g.subscribe("c", NOON + 21 * MIN); await go(NOON + 30 * MIN, { studio: studio(broken) }); g.subscribe("d", NOON + 31 * MIN); await go(NOON + 45 * MIN, { studio: studio(no) });
  assert.equal(state.turns, 4); assert.ok(seen.some((s) => s[0] === "c" && !s[1])); assert.equal(g.turns.length, 3);
});
test("names: long, invisible and tricky ones", () => {
  assert.ok(makeTitle(config.title, "👩‍👩‍👧‍👦".repeat(30)).length <= 100); assert.equal(cleanName(" <b>Max\u202E\n Power "), "bMax Power"); assert.equal(makeTitle("{name}!", "$&"), "$&!"); assert.equal(isRude("Discover", ["poop"]), false);
});
test("every design and the receipt really render, and the picture check runs", async () => {
  const s = await openStudio(); const { designs } = await import("../src/thumbnails.js"); const pic = dataUrl(fs.readFileSync("test/avatars/maya-draws.svg"), "image/svg+xml");
  for (const d of Object.keys(designs)) { const j = await s.thumbnail(d, { name: "<b>&", avatar: pic, number: 7 }); assert.equal(j.readUInt16BE(0), 0xffd8); assert.ok(j.length < 2e6); }
  const check = await s.looksSafe(pic); console.log("      picture check:", check.ok, JSON.stringify(check.scores)); assert.equal(check.ok, true);
  await assert.rejects(s.looksSafe("data:image/png;base64,AAAA")); // a corrupt picture
  assert.ok((await s.thumbnail("latest", { name: "", avatar: letterAvatar("日本"), number: 1 })).length > 5000);
  await s.close();
});
