import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from "obscenity";

const swears = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });
const letters = new Intl.Segmenter("en", { granularity: "grapheme" });

export function cleanName(raw) {
  return String(raw ?? "").normalize("NFC")
    .replace(/[<>]/g, "") // not allowed in YouTube titles
    .replace(/[\p{Cc}\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/gu, "") // invisible and text-flipping characters
    .replace(/(\p{M}{2})\p{M}+/gu, "$1") // z̸a̸l̸g̸o̸
    .replace(/\s+/g, " ").trim();
}

// Real names and words the swear filter trips over.
const innocent = /\b(dickson|dickinson|dickens|dickerson|shiitake|fuku\p{L}*|bich)\b/giu;

// Swear words and slurs in English come from the obscenity package. Add your own to blockedWords in config.json.
export function isRude(name, words) {
  if (/https?:|www\.|\.(com|net|org|gg|ly|xyz|ru|io|co|me|shop|store|link)\b/i.test(name)) return true; // no free adverts
  const plain = name.normalize("NFKD").replace(/\p{M}/gu, "").replace(innocent, " ");
  const spaced = plain.replace(/(?<=^|[^\p{L}])(\p{L})[^\p{L}]+(?=\p{L}(?:[^\p{L}]|$))/gu, "$1"); // f u c k, f.u.c.k
  if (swears.hasMatch(plain) || swears.hasMatch(spaced)) return true;
  const swaps = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s", "!": "i" };
  const flat = plain.toLowerCase().replace(/[013457@$!]/g, (c) => swaps[c]).replace(/[^\p{L}]/gu, "");
  return words.some((w) => w.trim() && flat.includes(w.trim().toLowerCase()));
}

export function makeTitle(template, name) {
  const room = 100 - template.replace("{name}", "").length; // YouTube stops at 100
  let short = name;
  if (name.length > room) {
    short = "";
    for (const { segment } of letters.segment(name)) { if (short.length + segment.length > room - 1) break; short += segment; }
    short = short.trimEnd() + "…";
  }
  return template.replace("{name}", () => short);
}
