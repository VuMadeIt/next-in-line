// npm run preview                          every design, with sample people, into preview/
// npm run preview -- hired "some name" face.jpg
import fs from "node:fs";
import { openStudio, dataUrl } from "./render.js";
import { designs } from "./thumbnails.js";

const [design, name, file] = process.argv.slice(2);
const config = JSON.parse(fs.readFileSync("config.json"));
if (config.photo) config.photo = dataUrl(fs.readFileSync(config.photo));
const load = (f) => dataUrl(fs.readFileSync(f), f.endsWith(".svg") ? "image/svg+xml" : f.endsWith(".png") ? "image/png" : "image/jpeg");
const people = name ? [[name, file ?? "test/avatars/theo.svg"]] : [["big tuna", "test/avatars/big-tuna.svg"], ["maya draws", "test/avatars/maya-draws.svg"], ["Theo", "test/avatars/theo.svg"]];
const before = ["maya draws", "Theo", "gravy boat", "Priya K", "hi mom", "1 sock"].map((n) => ({ name: n }));
fs.mkdirSync("preview", { recursive: true });
const s = await openStudio();
for (const d of design ? [design] : Object.keys(designs)) for (const [i, [n, f]] of people.entries()) {
  fs.writeFileSync(`preview/${d}-${i + 1}.jpg`, await s.thumbnail(d, { name: n, avatar: load(f), number: 412, before }, config));
  console.log(`preview/${d}-${i + 1}.jpg`);
}
await s.close();
