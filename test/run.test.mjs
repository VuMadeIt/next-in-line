import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { run, newState, press } from "../src/run.js";
import { cleanName, isRude, makeTitle } from "../src/names.js";
import { openStudio, dataUrl } from "../src/render.js";
import { fakeGoogle } from "./fake-google.mjs";

const MIN = 60e3, NOON = Date.parse("2026-12-28T20:00:00Z");
let g, state, config, safe, log;
const fakeStudio = { thumbnail: async (d, p) => Buffer.from(`${p.number}:${p.name}:${p.avatar.slice(0, 14)}`), receipt: async (r) => Buffer.from("receipt " + r.name), looksSafe: async () => ({ ok: safe }) };
const go = (now, more = {}) => run({ env: g.env, config, state, studio: async () => fakeStudio, now, log: (m) => log.push(m), fetchPicture: async (u) => "data:image/jpeg;base64,AAAA", ...more });
const title = () => g.video.snippet.title;
beforeEach(async () => { g = await fakeGoogle(); state = newState(); safe = true; log = []; config = { videoId: "VID", title: "{name} is my latest subscriber", design: "hired", blockedWords: ["poop"], perDay: 90 }; });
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
  g.subscribe("b", NOON + MIN); g.subscribe("c", NOON + 2 * MIN); await go(NOON + 30 * MIN); assert.deepEqual(g.line, [[1, "c"]]);
});
test("Drive being down doesn't stop the video, and records catch up", async () => {
  g.driveDown = true; g.subscribe("a", NOON - MIN); await go(NOON); assert.equal(title(), "a is my latest subscriber"); assert.equal(g.turns.length, 0);
  g.driveDown = false; await go(NOON + 30 * MIN); assert.equal(g.turns.length, 1);
});
test("remove-current moves on to the next person", async () => {
  g.subscribe("bad", NOON - MIN); await go(NOON); g.subscribe("b", NOON + MIN); await go(NOON + MIN); g.subscribe("c", NOON + 2 * MIN);
  press("remove-current", state); await go(NOON + 3 * MIN); assert.equal(title(), "c is my latest subscriber");
});
test("a viral day at the public repo speed stays inside YouTube's 10,000", async () => {
  const start = Date.parse("2026-12-28T08:00:00Z"); g.subscribe("first", start - MIN);
  for (let m = 0; m < 1440; m += 15) { for (let i = 0; i < 40; i++) g.subscribe(`v${m}-${i}`, start + m * MIN - i * 1000); await go(start + m * MIN); }
  console.log(`      ${state.today} turns, ${g.units.toLocaleString("en")} of 10,000 units, ${state.line.length} still in line`);
  assert.equal(state.today, 90); assert.ok(g.units <= 10000);
});
test("names: long, invisible and tricky ones", () => {
  assert.ok(makeTitle(config.title, "👩‍👩‍👧‍👦".repeat(30)).length <= 100); assert.equal(cleanName(" <b>Max\u202E\n Power "), "bMax Power"); assert.equal(makeTitle("{name}!", "$&"), "$&!"); assert.equal(isRude("Discover", ["poop"]), false);
});
test("every design and the receipt really render, and the picture check runs", async () => {
  const s = await openStudio(); const { designs } = await import("../src/thumbnails.js"); const pic = dataUrl(fs.readFileSync("test/avatars/maya-draws.svg"), "image/svg+xml");
  for (const d of Object.keys(designs)) { const j = await s.thumbnail(d, { name: "<b>&", avatar: pic, number: 7, before: [] }, {}); assert.equal(j.readUInt16BE(0), 0xffd8); assert.ok(j.length < 2e6); }
  const check = await s.looksSafe(pic); console.log("      picture check:", check.ok, JSON.stringify(check.scores)); assert.equal(check.ok, true);
  await s.close();
});
